import { getGeminiClient, PRIMARY_MODEL, FALLBACK_MODEL } from './gemini';
import { resolveMediaToInlineData } from './media-storage';
import type { AuditRequest, AuditResult, AuditVerdict, AuditSignal } from '@/types';

function buildAuditPrompt(req: AuditRequest): string {
  const weightDelta = req.returnWeight - req.dispatchWeight;
  const weightDeltaPercent =
    req.dispatchWeight > 0
      ? ((Math.abs(weightDelta) / req.dispatchWeight) * 100).toFixed(1)
      : '0.0';
  const weightFlag =
    req.dispatchWeight > 0 && Math.abs(weightDelta / req.dispatchWeight) > 0.08;

  const langMap: Record<string, string> = { en: 'English', hi: 'Hindi', kn: 'Kannada' };
  const lang = langMap[req.lang] || 'English';

  return `You are an AI return-inspection auditor for Indian e-commerce sellers. Analyze the DISPATCH item image vs. the RETURN item image(s) to detect return abuse, swaps, missing tags, wear, or empty boxes.

**Order Details:**
- Order ID: ${req.orderId}
- Expected Return AWB ID: ${req.returnAwbId || 'Not specified'}
- SKU Dispatched: ${req.skuName}
- Category: ${req.skuCategory}
- Dispatch Weight: ${req.dispatchWeight}g
- Sealed Return Weight: ${req.returnWeight}g
- Weight Delta: ${weightDelta > 0 ? `+${weightDelta}` : weightDelta}g (${weightDeltaPercent}%)${weightFlag ? ' ⚠ FLAGGED >8% DEVIATION' : ''}
- Brand Tag & Seal at Dispatch: ${req.tagSealIntact ? 'Verified Intact' : 'Not confirmed'}

**Evaluate these 4 independent signals strictly from the provided images and numbers:**

1. **Item Identity Audit (Swap Detection):** Compare product category, color, print/pattern, silhouette, and brand markings between the DISPATCH image and RETURN image(s). Are these clearly the same SKU?
2. **Condition & Tag Audit:** Check for missing/cut brand tags, broken security seals, stains, tears, or visible wear. IMPORTANT: Ignore outer shipping cardboard carton dents — evaluate PRODUCT condition only.
3. **Label & Evidence Completeness (OCR):** Check whether any shipping/return label, barcode, or AWB/Order ID is visible/legible in the return images/keyframes, and note if it matches ${req.orderId}${req.returnAwbId ? ` / ${req.returnAwbId}` : ''}.
4. **Weight-Delta Signal:** Combine the physical weight variance (${weightDelta}g / ${weightDeltaPercent}%) with what is visually present in the return images.

**Choose exact verdict from:**
- "Verified Match" (same SKU, good condition, tags intact, normal weight)
- "Suspected Swap" (different item/color/model returned)
- "Missing Tag / Visible Wear" (same item but tag removed/cut, stained, or worn)
- "Weight Mismatch / Empty Box" (empty box, missing parts, or severe >8% weight loss with missing contents)

**Output sellerExplanation in ${lang}. Keep signal details and recommendedAction concise and factual.**

Respond with ONLY valid JSON matching this schema:
{
  "verdict": "Verified Match" | "Suspected Swap" | "Missing Tag / Visible Wear" | "Weight Mismatch / Empty Box",
  "confidence": <number 0-100>,
  "signals": [
    { "signalName": "Item Identity", "status": "pass" | "fail" | "warning", "details": "<string>" },
    { "signalName": "Condition & Tag", "status": "pass" | "fail" | "warning", "details": "<string>" },
    { "signalName": "Label & Evidence", "status": "pass" | "fail" | "warning", "details": "<string>" },
    { "signalName": "Weight Delta", "status": "pass" | "fail" | "warning", "details": "<string>" }
  ],
  "visualDifferences": ["<string>"],
  "sellerExplanation": "<string in ${lang}>",
  "recommendedAction": "<string>"
}`;
}

function cleanJsonText(raw: string): string {
  return raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

export async function runGeminiAudit(req: AuditRequest): Promise<AuditResult> {
  const client = getGeminiClient();
  if (!client) {
    throw new Error('GEMINI_API_KEY is not configured in .env.local');
  }

  const dispatchImg = await resolveMediaToInlineData(req.dispatchImageBase64);
  const returnImg = await resolveMediaToInlineData(req.returnImageBase64);

  const unsupported = [dispatchImg.mime, returnImg.mime].find(
    (m) => !['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'].includes(m)
  );
  if (unsupported) {
    throw new Error(
      `Unsupported image format (${unsupported}) for Live AI. Please upload or convert to JPEG/PNG.`
    );
  }

  const prompt = buildAuditPrompt(req);

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
    { text: prompt },
    { text: '\n\n**DISPATCH IMAGE (Baseline sent to buyer):**' },
    { inlineData: { mimeType: dispatchImg.mime, data: dispatchImg.data } },
    { text: '\n\n**RETURN IMAGE (Primary item received back):**' },
    { inlineData: { mimeType: returnImg.mime, data: returnImg.data } },
  ];

  const seenData = new Set<string>([returnImg.data]);
  for (let i = 0; i < req.keyframes.length && i < 4; i++) {
    const kf = await resolveMediaToInlineData(req.keyframes[i]);
    if (seenData.has(kf.data)) continue;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(kf.mime)) continue;
    seenData.add(kf.data);
    parts.push({ text: `\n\n**UNBOXING KEYFRAME ${i + 1}:**` });
    parts.push({ inlineData: { mimeType: kf.mime, data: kf.data } });
  }

  let responseText = '';
  const errors: string[] = [];

  for (const model of [PRIMARY_MODEL, FALLBACK_MODEL]) {
    try {
      const response = await Promise.race([
        client.models.generateContent({
          model,
          contents: [{ role: 'user', parts }],
          config: {
            responseMimeType: 'application/json',
            temperature: 0.2,
          },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error(`${model} timed out after 25s`)), 25000)
        ),
      ]);
      responseText = response.text || '';
      if (responseText) break;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`Model ${model} failed:`, msg);
      errors.push(`${model}: ${msg}`);
    }
  }

  if (!responseText) {
    throw new Error(`All Gemini models failed (${errors.join(' | ')})`);
  }

  const parsed = JSON.parse(cleanJsonText(responseText));

  return {
    orderId: req.orderId,
    verdict: parsed.verdict as AuditVerdict,
    confidence: Math.min(100, Math.max(0, Number(parsed.confidence) || 0)),
    signals: (parsed.signals || []) as AuditSignal[],
    visualDifferences: Array.isArray(parsed.visualDifferences) ? parsed.visualDifferences : [],
    sellerExplanation: parsed.sellerExplanation || '',
    recommendedAction: parsed.recommendedAction || '',
    sellerDecision: null,
    claimFiled: false,
    timestamp: new Date().toISOString(),
  };
}
