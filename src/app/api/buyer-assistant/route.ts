import { NextRequest, NextResponse } from 'next/server';
import type { BuyerAssistantRequest, Language } from '@/types';
import { getDemoBuyerResponse } from '@/lib/demo-fallback';
import { getGeminiClient, PRIMARY_MODEL, FALLBACK_MODEL } from '@/lib/gemini';
import { listWorkspaceData } from '@/lib/db';

function cleanJsonText(raw: string): string {
  return raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function detectTextLanguage(text: string, fallback: Language): Language {
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';

  const lower = text.toLowerCase();
  if (
    /\b(yestu|eshtu|hegide|hege|beku|bekagide|madi|maadi|aagide|bandide|nanu|naanu|nanna|namma|hinge|illa|houdu|yaake|yake|hindirugi|kodu|kodi|idannu|idanna|yaava|yava|barutte|ideya|helu|heli|kodabahuda|maadbahuda|madbahuda|gottilla|aaytu|vaapas)\b/.test(
      lower
    )
  ) {
    return 'kn';
  }
  if (
    /\b(kitne|kitna|kitni|kya|kaise|kaisa|mera|meri|mere|wapas|vapas|karna|karenge|karo|karke|hain|hai|nahi|nahin|batao|bataiye|bheja|nikal|sakta|sakte|sakti|chahiye|milega|aaya|aaye|hoga|hogi|kab|kyun|kyon|iska|iske|bina|samjhao|dikhao|paisa|rupaye)\b/.test(
      lower
    )
  ) {
    return 'hi';
  }
  return fallback;
}

function extractAudioMimeAndData(dataUri: string): { mimeType: string; data: string } | null {
  const match = dataUri.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  // Normalize codecs suffix like "audio/webm;codecs=opus" -> "audio/webm"
  const mimeType = match[1].split(';')[0].trim();
  return { mimeType, data: match[2] };
}

type GeminiPart = { text: string } | { inlineData: { mimeType: string; data: string } };

/** Run Gemini JSON generation across FALLBACK_MODEL -> PRIMARY_MODEL with timeout. */
async function callGeminiJson(
  client: NonNullable<ReturnType<typeof getGeminiClient>>,
  parts: GeminiPart[],
  temperature: number,
  timeoutMs: number,
  maxOutputTokens?: number
): Promise<{ text: string; errors: string[] }> {
  let responseText = '';
  const errors: string[] = [];

  // Prefer gemini-3.5-flash-lite first (faster, higher audio quota) then gemini-3.5-flash
  for (const model of [FALLBACK_MODEL, PRIMARY_MODEL]) {
    try {
      const response = await Promise.race([
        client.models.generateContent({
          model,
          contents: [{ role: 'user', parts }],
          config: {
            responseMimeType: 'application/json',
            temperature,
            ...(maxOutputTokens ? { maxOutputTokens } : {}),
          },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error(`${model} timed out after ${timeoutMs / 1000}s`)), timeoutMs)
        ),
      ]);
      responseText = response.text || '';
      if (responseText) break;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`Buyer assistant model ${model} failed:`, msg);
      errors.push(`${model}: ${msg}`);
    }
  }

  return { text: responseText, errors };
}

export async function POST(request: NextRequest) {
  try {
    const body: BuyerAssistantRequest = await request.json();
    const rawQuestion = (body.question || '').trim();
    const hasAudio = Boolean(body.audioBase64);
    const mode = body.mode === 'transcribe' ? 'transcribe' : 'chat';

    if ((!body.orderId && mode !== 'transcribe') || (!rawQuestion && !hasAudio)) {
      return NextResponse.json(
        { error: 'Missing required fields: orderId and either question or audioBase64' },
        { status: 400 }
      );
    }

    const client = getGeminiClient();

    if (mode === 'transcribe') {
      if (body.demoMode || !hasAudio) {
        const detected = detectTextLanguage(rawQuestion, body.lang || 'en');
        return NextResponse.json({
          transcript: rawQuestion,
          detectedLang: detected,
          answer: '',
          tips: [],
        });
      }

      if (!client) {
        return NextResponse.json(
          { error: 'GEMINI_API_KEY is not configured in .env.local. Add it or switch to Demo Mode.' },
          { status: 500 }
        );
      }

      const audioInfo = body.audioBase64 ? extractAudioMimeAndData(body.audioBase64) : null;
      if (!audioInfo) {
        return NextResponse.json({ error: 'Invalid audio payload' }, { status: 400 });
      }

      const transcribePrompt = `Verbatim multilingual ASR only. Detect spoken language: "kn" (Kannada ಕನ್ನಡ), "hi" (Hindi हिन्दी), or "en" (English). Never translate.
Write Kannada in ಕನ್ನಡ script, Hindi in हिन्दी Devanagari script, English in Latin. For code-mixed Indian sentences with words like order/return/tag/501, pick "kn" or "hi" from grammar. Empty/silent audio -> "".
JSON only: {"transcript":"","detectedLang":"kn"|"hi"|"en"}`;

      const { text: transcribeRaw, errors } = await callGeminiJson(
        client,
        [
          { text: transcribePrompt },
          { inlineData: { mimeType: audioInfo.mimeType, data: audioInfo.data } },
        ],
        0,
        12000,
        140
      );

      if (!transcribeRaw) {
        return NextResponse.json(
          { error: `Voice transcription failed (${errors.join(' | ')})` },
          { status: 500 }
        );
      }

      const parsedTranscribe = JSON.parse(cleanJsonText(transcribeRaw));
      const transcriptText =
        typeof parsedTranscribe.transcript === 'string' ? parsedTranscribe.transcript.trim() : '';
      const rawModelLang: Language =
        parsedTranscribe.detectedLang === 'kn' ||
        parsedTranscribe.detectedLang === 'hi' ||
        parsedTranscribe.detectedLang === 'en'
          ? parsedTranscribe.detectedLang
          : 'en';
      const detectedLang = detectTextLanguage(transcriptText, rawModelLang);

      console.info('[buyer-assistant:transcribe]', {
        mimeType: audioInfo.mimeType,
        bytes: Math.round((audioInfo.data.length * 3) / 4),
        rawModelLang,
        detectedLang,
        transcriptPreview: transcriptText.slice(0, 60),
      });

      return NextResponse.json({
        transcript: transcriptText,
        detectedLang,
        answer: '',
        tips: [],
      });
    }

    if (body.demoMode) {
      await new Promise((resolve) => setTimeout(resolve, 600));
      const detected = detectTextLanguage(rawQuestion, body.lang || 'en');
      const demo = getDemoBuyerResponse(body.orderId, rawQuestion, detected);
      return NextResponse.json({
        ...demo,
        detectedLang: detected,
        transcript: rawQuestion || undefined,
      });
    }

    if (!client) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY is not configured in .env.local. Add it or switch to Demo Mode.' },
        { status: 500 }
      );
    }

    const workspace = await listWorkspaceData().catch(() => ({
      orders: [],
      returns: [],
      audits: [],
      backend: 'sqlite' as const,
    }));

    const selectedOrderDb = workspace.orders.find((o) => o.orderId === body.orderId);
    const selectedReturnDb = workspace.returns.find((r) => r.orderId === body.orderId);
    const selectedAuditDb = workspace.audits.find((a) => a.orderId === body.orderId);

    const ctx = selectedOrderDb
      ? {
          skuName: selectedOrderDb.skuName,
          skuCategory: selectedOrderDb.skuCategory,
          itemValue: selectedOrderDb.itemValue,
          dispatchWeight: selectedOrderDb.dispatchWeight,
          tagSealIntact: selectedOrderDb.tagSealIntact,
          dispatchTimestamp: selectedOrderDb.dispatchTimestamp,
          returnPolicy: selectedOrderDb.returnPolicy,
        }
      : body.orderContext;

    const totalOrders = workspace.orders.length;
    const returnedOrderIds = new Set([
      ...workspace.returns.map((r) => r.orderId),
      ...workspace.audits.map((a) => a.orderId),
    ]);
    const totalReturned = returnedOrderIds.size;

    const genuineAudits = workspace.audits.filter(
      (a) => a.verdict === 'Verified Match' || a.sellerDecision === 'genuine-restock'
    );
    const fakeOrFlaggedAudits = workspace.audits.filter(
      (a) => a.verdict !== 'Verified Match' && a.sellerDecision !== 'genuine-restock'
    );
    const pendingReviewAudits = fakeOrFlaggedAudits.filter((a) => !a.sellerDecision);
    const approvedClaimAudits = fakeOrFlaggedAudits.filter(
      (a) => a.sellerDecision === 'approve-claim'
    );
    const recoverableAmount = fakeOrFlaggedAudits.reduce((sum, a) => {
      const o = workspace.orders.find((ord) => ord.orderId === a.orderId);
      return sum + (o?.itemValue || 0);
    }, 0);

    const perOrderSummary = workspace.orders
      .map((o) => {
        const ret = workspace.returns.find((r) => r.orderId === o.orderId);
        const aud = workspace.audits.find((a) => a.orderId === o.orderId);
        const isReturned = Boolean(ret || aud);
        const classification = !aud
          ? isReturned
            ? 'Returned (awaiting AI audit)'
            : 'Dispatched (not returned)'
          : aud.verdict === 'Verified Match' || aud.sellerDecision === 'genuine-restock'
          ? `GENUINE RETURN (${aud.verdict})`
          : `FAKE / FLAGGED RETURN (${aud.verdict}, ${aud.confidence}% conf, sellerDecision=${aud.sellerDecision || 'pending'})`;
        return `  * ${o.orderId} | ${o.skuName} | ₹${o.itemValue} | Disp:${o.dispatchWeight}g${
          ret ? ` | Ret:${ret.sealedReturnWeight}g` : ''
        } | Status: ${classification}`;
      })
      .join('\n');

    const daysSinceDispatch = ctx?.dispatchTimestamp
      ? Math.max(
          0,
          Math.floor((Date.now() - new Date(ctx.dispatchTimestamp).getTime()) / (1000 * 60 * 60 * 24))
        )
      : null;

    const orderGroundings = ctx
      ? `**Selected Order (${body.orderId}) Details:**
- SKU: ${ctx.skuName} (${ctx.skuCategory})
- Item Value: ₹${ctx.itemValue}
- Dispatched Weight Logged: ${ctx.dispatchWeight}g
- Brand Tag & Security Seal at Dispatch: ${ctx.tagSealIntact ? 'Verified & Photographed Intact at Dispatch' : 'Logged at Dispatch'}
- Days Since Dispatch: ${daysSinceDispatch !== null ? `${daysSinceDispatch} days` : 'Unknown'}
- Store SKU Return & Exchange Policy: "${ctx.returnPolicy}"
- Return Status: ${selectedReturnDb ? `Returned (Sealed Weight: ${selectedReturnDb.sealedReturnWeight}g)` : 'Not returned yet'}
- AI Audit Result: ${selectedAuditDb ? `${selectedAuditDb.verdict} (${selectedAuditDb.confidence}% confidence) — ${selectedAuditDb.sellerExplanation}` : 'Not audited yet'}`
      : 'No specific SKU metadata provided.';

    const storeSummary = `**Live Store-Wide Database Snapshot (${workspace.backend.toUpperCase()}):**
- Total Orders Dispatched in System: ${totalOrders}
- Total Orders Returned: ${totalReturned} (Returned IDs: ${Array.from(returnedOrderIds).join(', ') || 'None'})
- Audited Returns Breakdown:
  - **Genuine / Verified Returns:** ${genuineAudits.length} (${genuineAudits.map((a) => a.orderId).join(', ') || 'None'})
  - **Fake / Fraudulent / Flagged Returns:** ${fakeOrFlaggedAudits.length} (${fakeOrFlaggedAudits.map((a) => `${a.orderId}: ${a.verdict}`).join('; ') || 'None'})
  - **Awaiting Human Seller Review:** ${pendingReviewAudits.length}
  - **Claims Approved:** ${approvedClaimAudits.length}
  - **Total Recoverable Dispute Value:** ₹${recoverableAmount.toLocaleString('en-IN')}
- Per-Order Ledger:
${perOrderSummary || '  (No orders in database)'}`;

    const audioInfo = hasAudio && body.audioBase64 ? extractAudioMimeAndData(body.audioBase64) : null;

    const prompt = `You are the UnboxIQ (ReturnKavach) multilingual AI Assistant.
You handle BOTH:
(A) Buyer return/exchange policy questions grounded in the selected order's SKU policy and Dispatch Digital Twin, AND
(B) Store-wide return inspection, fake vs. genuine return counts, and order status questions grounded in the Live Store-Wide Database Snapshot below.

${orderGroundings}

${storeSummary}

${
  audioInfo
    ? '**User Input:** The user spoke a voice message in the attached audio clip. Listen carefully and transcribe what they asked in the exact language they spoke (Kannada, Hindi, or English).'
    : `**User Input Text:** "${rawQuestion}"`
}

**CRITICAL LANGUAGE AUTO-DETECTION RULES:**
1. Detect which of the 3 languages the user spoke or wrote in (including Romanized Hindi/Hinglish or Romanized Kannada/Kanglish):
   - **"kn"** for Kannada (ಕನ್ನಡ)
   - **"hi"** for Hindi / Hinglish (हिन्दी)
   - **"en"** for English
2. Write **"answer"** and **"tips"** strictly in that **SAME detected language**!
   - If detectedLang is **"kn"**: reply in natural **Kannada script (ಕನ್ನಡ)**.
   - If detectedLang is **"hi"**: reply in natural **Hindi Devanagari script (हिन्दी)**.
   - If detectedLang is **"en"**: reply in clear **English**.
3. If the user asks about return counts, fake vs. genuine returns, flagged disputes, or recoverable ₹ amounts, answer DIRECTLY using the exact numbers and Order IDs from the Live Store-Wide Database Snapshot.
4. Keep the answer concise, helpful, and natural (2–4 sentences) so it reads and speaks aloud smoothly.

Respond with ONLY valid JSON:
{
  "transcript": "<exact transcription of what user spoke or asked>",
  "detectedLang": "kn" | "hi" | "en",
  "answer": "<direct answer strictly in detectedLang>",
  "tips": ["<short tip 1 in detectedLang>", "<short tip 2 in detectedLang>"]
}`;

    const parts: GeminiPart[] = [{ text: prompt }];
    if (audioInfo) {
      parts.push({ inlineData: { mimeType: audioInfo.mimeType, data: audioInfo.data } });
    }

    const { text: responseText, errors } = await callGeminiJson(client, parts, 0.2, 20000);

    if (!responseText) {
      return NextResponse.json(
        { error: `Live AI request failed (${errors.join(' | ')})` },
        { status: 500 }
      );
    }

    const parsed = JSON.parse(cleanJsonText(responseText));
    const transcriptOut = parsed.transcript || rawQuestion || '';
    const rawChatLang: Language =
      parsed.detectedLang === 'kn' || parsed.detectedLang === 'hi' || parsed.detectedLang === 'en'
        ? parsed.detectedLang
        : 'en';
    const detectedLang = detectTextLanguage(transcriptOut, rawChatLang);

    return NextResponse.json({
      transcript: transcriptOut,
      detectedLang,
      answer: parsed.answer || '',
      tips: Array.isArray(parsed.tips) ? parsed.tips : [],
    });
  } catch (error) {
    console.error('Buyer assistant API error:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
