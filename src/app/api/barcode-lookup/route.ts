import { NextRequest, NextResponse } from 'next/server';
import { getGeminiClient, FALLBACK_MODEL, PRIMARY_MODEL } from '@/lib/gemini';
import { getCachedBarcodeFromDb, cacheBarcodeInDb } from '@/lib/db';
import type { BarcodeLookupResponse } from '@/types';

const ALLOWED_CATEGORIES = [
  'Clothing',
  'Electronics',
  'Footwear',
  'Jewelry',
  'Beauty',
  'Home',
  'Grocery',
];

function mapCategory(raw?: string): string {
  if (!raw) return 'Home';
  const lower = raw.toLowerCase();
  if (/(shirt|kurta|dress|apparel|cloth|fashion|saree|lehenga|garment|wear|pant|jeans|top)/.test(lower)) {
    return 'Clothing';
  }
  if (/(shoe|sneaker|sandal|boot|footwear|slipper|chappal)/.test(lower)) {
    return 'Footwear';
  }
  if (/(phone|laptop|earbud|audio|headphone|electronic|cable|charger|watch|camera|usb|speaker|mobile|tablet)/.test(lower)) {
    return 'Electronics';
  }
  if (/(jewelry|jewellery|ring|necklace|earring|bracelet|bangle)/.test(lower)) {
    return 'Jewelry';
  }
  if (/(beauty|cosmetic|skin|hair|cream|lotion|shampoo|soap|perfume|makeup|face)/.test(lower)) {
    return 'Beauty';
  }
  if (/(food|snack|drink|beverage|chips|biscuit|tea|coffee|chocolate|grocery|masala|spice|oil|milk)/.test(lower)) {
    return 'Grocery';
  }
  return 'Home';
}

function parseWeightToGrams(raw?: string | number | null): number | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw === 'number' && raw > 0) return Math.round(raw);
  const str = String(raw).toLowerCase().trim();
  const match = str.match(/([\d.]+)\s*(kg|kilogram|g|gm|gram|grams|ml|l|oz|lb|pound)/i);
  if (!match) {
    const num = parseFloat(str);
    return !isNaN(num) && num > 0 && num < 50000 ? Math.round(num) : undefined;
  }
  const val = parseFloat(match[1]);
  const unit = match[2].toLowerCase();
  if (isNaN(val) || val <= 0) return undefined;
  if (unit.startsWith('kg')) return Math.round(val * 1000);
  if (unit === 'l') return Math.round(val * 1000);
  if (unit === 'oz') return Math.round(val * 28.3495);
  if (unit.startsWith('lb') || unit === 'pound') return Math.round(val * 453.592);
  return Math.round(val);
}

async function fetchImageAsBase64(url?: string): Promise<string | undefined> {
  if (!url || !url.startsWith('http')) return undefined;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
    if (!res.ok) return undefined;
    const contentType = res.headers.get('content-type') || 'image/jpeg';
    if (!contentType.startsWith('image/')) return undefined;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > 2 * 1024 * 1024) return undefined;
    return `data:${contentType};base64,${buf.toString('base64')}`;
  } catch {
    return undefined;
  }
}

async function lookupUpcItemDb(barcode: string): Promise<BarcodeLookupResponse | null> {
  try {
    const res = await fetch(
      `https://api.upcitemdb.com/prod/trial/lookup?upc=${encodeURIComponent(barcode)}`,
      { signal: AbortSignal.timeout(4000) }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const item = data?.items?.[0];
    if (!item?.title) return null;

    const imageBase64 = await fetchImageAsBase64(item.images?.[0]);
    const weight = parseWeightToGrams(item.weight);
    const usdPrice = Number(item.lowest_recorded_price) || Number(item.highest_recorded_price) || 0;
    const estimatedPriceINR = usdPrice > 0 ? Math.round(usdPrice * 84) : undefined;

    return {
      found: true,
      source: 'upcitemdb',
      barcode,
      skuName: item.brand && !item.title.toLowerCase().includes(item.brand.toLowerCase())
        ? `${item.brand} ${item.title}`
        : item.title,
      brand: item.brand || undefined,
      category: mapCategory(item.category || item.title),
      estimatedWeightGrams: weight,
      estimatedPriceINR,
      description: item.description ? String(item.description).slice(0, 180) : undefined,
      imageBase64,
    };
  } catch {
    return null;
  }
}

async function lookupOpenFacts(
  barcode: string,
  host: 'world.openfoodfacts.org' | 'world.openbeautyfacts.org',
  sourceName: 'openfoodfacts' | 'openbeautyfacts'
): Promise<BarcodeLookupResponse | null> {
  try {
    const res = await fetch(
      `https://${host}/api/v2/product/${encodeURIComponent(barcode)}.json`,
      { signal: AbortSignal.timeout(4000) }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const prod = data?.product;
    if (!prod || (!prod.product_name && !prod.generic_name)) return null;

    const name = prod.product_name || prod.generic_name;
    const brand = prod.brands ? String(prod.brands).split(',')[0].trim() : undefined;
    const weight = parseWeightToGrams(prod.quantity || prod.product_quantity);
    const imageBase64 = await fetchImageAsBase64(prod.image_front_small_url || prod.image_front_url);

    return {
      found: true,
      source: sourceName,
      barcode,
      skuName: brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${name}` : name,
      brand,
      category: sourceName === 'openbeautyfacts' ? 'Beauty' : mapCategory(prod.categories || name),
      estimatedWeightGrams: weight,
      description: prod.categories ? String(prod.categories).slice(0, 140) : undefined,
      imageBase64,
    };
  } catch {
    return null;
  }
}

async function analyzeWithGeminiVision(
  barcode: string,
  imageBase64?: string
): Promise<BarcodeLookupResponse | null> {
  const client = getGeminiClient();
  if (!client || !imageBase64) return null;

  const match = imageBase64.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  const mimeType = match[1];
  const data = match[2];
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) return null;

  const prompt = `Look closely at this product/package/barcode photo.
1. Extract any visible barcode digits, EAN/UPC number, AWB tracking number, or SKU code.
2. Identify the product name, brand, category (must be one of: ${ALLOWED_CATEGORIES.join(', ')}), net weight in grams if visible, and MRP price in INR if printed.

Respond with ONLY valid JSON:
{
  "barcode": "<digits/code read from image, or '${barcode}'>",
  "skuName": "<product name or null>",
  "brand": "<brand name or null>",
  "category": "<one of ${ALLOWED_CATEGORIES.join('|')}>",
  "estimatedWeightGrams": <number or null>,
  "estimatedPriceINR": <number or null>,
  "description": "<short 1-line summary of item/label>"
}`;

  for (const model of [FALLBACK_MODEL, PRIMARY_MODEL]) {
    try {
      const response = await Promise.race([
        client.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [{ text: prompt }, { inlineData: { mimeType, data } }],
            },
          ],
          config: { responseMimeType: 'application/json', temperature: 0.1 },
        }),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error('Vision timeout')), 12000)),
      ]);
      const raw = (response.text || '').trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(raw);
      const detectedCode = parsed.barcode && parsed.barcode !== 'null' ? String(parsed.barcode).trim() : barcode;
      const skuName = parsed.skuName && parsed.skuName !== 'null' ? String(parsed.skuName).trim() : undefined;
      if (!skuName && !detectedCode) continue;

      return {
        found: Boolean(skuName || detectedCode),
        source: 'gemini-vision',
        barcode: detectedCode,
        skuName,
        brand: parsed.brand && parsed.brand !== 'null' ? String(parsed.brand) : undefined,
        category: ALLOWED_CATEGORIES.includes(parsed.category) ? parsed.category : mapCategory(skuName),
        estimatedWeightGrams: typeof parsed.estimatedWeightGrams === 'number' ? Math.round(parsed.estimatedWeightGrams) : undefined,
        estimatedPriceINR: typeof parsed.estimatedPriceINR === 'number' ? Math.round(parsed.estimatedPriceINR) : undefined,
        description: parsed.description || undefined,
      };
    } catch {
      // try fallback
    }
  }
  return null;
}

export async function POST(request: NextRequest) {
  try {
    const body: { barcode?: string; imageBase64?: string } = await request.json();
    let barcode = (body.barcode || '').trim();
    const imageBase64 = body.imageBase64;

    if (!barcode && !imageBase64) {
      return NextResponse.json(
        { error: 'Please scan/enter a barcode or capture a barcode photo.' },
        { status: 400 }
      );
    }

    let visionResult: BarcodeLookupResponse | null = null;

    if (imageBase64 && !barcode) {
      visionResult = await analyzeWithGeminiVision('', imageBase64);
      if (visionResult?.barcode) {
        barcode = visionResult.barcode;
      }
    }

    const numericBarcode = barcode.replace(/\s+/g, '');
    if (/^\d{8,14}$/.test(numericBarcode)) {
      const cached = await getCachedBarcodeFromDb(numericBarcode);
      if (cached) {
        return NextResponse.json(cached);
      }

      const [off, upc, obf] = await Promise.all([
        lookupOpenFacts(numericBarcode, 'world.openfoodfacts.org', 'openfoodfacts'),
        lookupUpcItemDb(numericBarcode),
        lookupOpenFacts(numericBarcode, 'world.openbeautyfacts.org', 'openbeautyfacts'),
      ]);

      const match = off || upc || obf;
      if (match) {
        await cacheBarcodeInDb(match);
        return NextResponse.json(match);
      }
    }

    if (visionResult && visionResult.found) {
      await cacheBarcodeInDb(visionResult);
      return NextResponse.json(visionResult);
    }

    if (imageBase64) {
      const enriched = await analyzeWithGeminiVision(barcode, imageBase64);
      if (enriched && enriched.found) {
        await cacheBarcodeInDb(enriched);
        return NextResponse.json(enriched);
      }
    }

    return NextResponse.json({
      found: false,
      source: 'not-found',
      barcode,
    } satisfies BarcodeLookupResponse);
  } catch (error) {
    console.error('Barcode lookup error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Barcode lookup failed' },
      { status: 500 }
    );
  }
}
