import type { Order, ReturnRecord, AuditResult } from '@/types';

function createSVGDataURI(svg: string): string {
  return `data:image/svg+xml;base64,${typeof btoa !== 'undefined' ? btoa(unescape(encodeURIComponent(svg))) : Buffer.from(svg).toString('base64')}`;
}

const svgDispatchKurta = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
  <rect width="400" height="400" fill="#f0f4ff"/>
  <rect x="120" y="60" width="160" height="260" rx="12" fill="#1e3a5f"/>
  <path d="M120 100 Q200 140 280 100" fill="none" stroke="#c9a84c" stroke-width="3"/>
  <path d="M160 60 L140 120 L120 100" fill="#152d4a"/>
  <path d="M240 60 L260 120 L280 100" fill="#152d4a"/>
  <circle cx="200" cy="90" r="6" fill="#c9a84c"/>
  <line x1="200" y1="96" x2="200" y2="200" stroke="#c9a84c" stroke-width="1.5"/>
  <path d="M155 150 Q175 155 195 150 Q215 155 235 150" fill="none" stroke="#c9a84c" stroke-width="1" opacity="0.6"/>
  <path d="M155 170 Q175 175 195 170 Q215 175 235 170" fill="none" stroke="#c9a84c" stroke-width="1" opacity="0.6"/>
  <path d="M155 190 Q175 195 195 190 Q215 195 235 190" fill="none" stroke="#c9a84c" stroke-width="1" opacity="0.6"/>
  <rect x="165" y="55" width="70" height="12" rx="2" fill="#c9a84c" opacity="0.8"/>
  <text x="200" y="64" text-anchor="middle" font-size="8" fill="#1e3a5f" font-weight="bold">BRAND TAG ✓</text>
  <text x="200" y="350" text-anchor="middle" font-size="14" fill="#333" font-weight="bold">Navy Embroidered Kurta</text>
  <text x="200" y="370" text-anchor="middle" font-size="12" fill="#666">SKU: KRT-NVY-M | 410g | ₹1,299</text>
</svg>`;

const svgReturnTshirt = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
  <rect width="400" height="400" fill="#fff0f0"/>
  <rect x="140" y="100" width="120" height="180" rx="8" fill="#888"/>
  <path d="M140 130 L100 110 L100 170 L140 160" fill="#777"/>
  <path d="M260 130 L300 110 L300 170 L260 160" fill="#777"/>
  <path d="M165 100 Q200 120 235 100" fill="none" stroke="#666" stroke-width="2"/>
  <text x="200" y="350" text-anchor="middle" font-size="14" fill="#c00" font-weight="bold">⚠ Plain Grey T-Shirt (WRONG ITEM)</text>
  <text x="200" y="370" text-anchor="middle" font-size="12" fill="#666">No brand tag | 285g | Different SKU</text>
  <text x="200" y="210" text-anchor="middle" font-size="10" fill="#aaa">NO EMBROIDERY</text>
  <text x="200" y="230" text-anchor="middle" font-size="10" fill="#aaa">NO BRAND TAG</text>
</svg>`;

const svgDispatchLehenga = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
  <rect width="400" height="400" fill="#fff5f5"/>
  <rect x="160" y="60" width="80" height="80" rx="6" fill="#8b1a1a"/>
  <path d="M140 140 Q200 120 260 140 L280 320 Q200 340 120 320 Z" fill="#c41e3a"/>
  <path d="M155 180 Q200 170 245 180" fill="none" stroke="#ffd700" stroke-width="1.5"/>
  <path d="M150 210 Q200 200 250 210" fill="none" stroke="#ffd700" stroke-width="1.5"/>
  <path d="M145 240 Q200 230 255 240" fill="none" stroke="#ffd700" stroke-width="1.5"/>
  <path d="M142 270 Q200 260 258 270" fill="none" stroke="#ffd700" stroke-width="1.5"/>
  <circle cx="200" cy="150" r="4" fill="#ffd700"/>
  <circle cx="185" cy="160" r="2" fill="#ffd700" opacity="0.7"/>
  <circle cx="215" cy="160" r="2" fill="#ffd700" opacity="0.7"/>
  <rect x="175" y="55" width="50" height="10" rx="2" fill="#ffd700"/>
  <text x="200" y="63" text-anchor="middle" font-size="7" fill="#8b1a1a" font-weight="bold">BRAND ✓</text>
  <text x="200" y="355" text-anchor="middle" font-size="14" fill="#333" font-weight="bold">Crimson Festive Lehenga Set</text>
  <text x="200" y="375" text-anchor="middle" font-size="12" fill="#666">SKU: LHG-CRM-S | 650g | ₹2,499</text>
</svg>`;

const svgReturnLehenga = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
  <rect width="400" height="400" fill="#fff5f5"/>
  <rect x="160" y="60" width="80" height="80" rx="6" fill="#8b1a1a"/>
  <path d="M140 140 Q200 120 260 140 L280 320 Q200 340 120 320 Z" fill="#c41e3a"/>
  <line x1="175" y1="55" x2="225" y2="65" stroke="#ff0000" stroke-width="3"/>
  <text x="200" y="62" text-anchor="middle" font-size="8" fill="#ff0000" font-weight="bold">TAG CUT ✗</text>
  <ellipse cx="220" cy="100" rx="15" ry="10" fill="#8B7355" opacity="0.6"/>
  <text x="220" y="104" text-anchor="middle" font-size="6" fill="#fff">STAIN</text>
  <text x="200" y="355" text-anchor="middle" font-size="14" fill="#c00" font-weight="bold">⚠ Tag Cut + Collar Stain</text>
  <text x="200" y="375" text-anchor="middle" font-size="12" fill="#666">Same SKU but worn | 642g</text>
</svg>`;

const svgDispatchEarbuds = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
  <rect width="400" height="400" fill="#f0fff4"/>
  <rect x="130" y="80" width="140" height="90" rx="12" fill="#1a1a2e"/>
  <rect x="135" y="85" width="130" height="80" rx="10" fill="#16213e"/>
  <text x="200" y="115" text-anchor="middle" font-size="10" fill="#0f3460" font-weight="bold">SoundMax</text>
  <text x="200" y="130" text-anchor="middle" font-size="8" fill="#666">ANC PRO</text>
  <ellipse cx="175" cy="230" rx="25" ry="30" fill="#1a1a2e"/>
  <ellipse cx="225" cy="230" rx="25" ry="30" fill="#1a1a2e"/>
  <circle cx="175" cy="225" r="8" fill="#0f3460"/>
  <circle cx="225" cy="225" r="8" fill="#0f3460"/>
  <path d="M175 200 Q175 180 190 175" fill="none" stroke="#1a1a2e" stroke-width="4"/>
  <path d="M225 200 Q225 180 210 175" fill="none" stroke="#1a1a2e" stroke-width="4"/>
  <rect x="145" y="75" width="60" height="10" rx="2" fill="#4ecca3"/>
  <text x="175" y="83" text-anchor="middle" font-size="7" fill="#1a1a2e" font-weight="bold">SEALED ✓</text>
  <text x="200" y="355" text-anchor="middle" font-size="14" fill="#333" font-weight="bold">ANC Wireless Earbuds</text>
  <text x="200" y="375" text-anchor="middle" font-size="12" fill="#666">SKU: EBD-ANC-BLK | 240g | ₹1,899</text>
</svg>`;

const svgReturnEmptyBox = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
  <rect width="400" height="400" fill="#fff8f0"/>
  <path d="M120 150 L200 110 L280 150 L280 300 L200 340 L120 300 Z" fill="#d4a574" stroke="#8B6914" stroke-width="2"/>
  <path d="M120 150 L200 190 L280 150" fill="none" stroke="#8B6914" stroke-width="2"/>
  <path d="M200 190 L200 340" stroke="#8B6914" stroke-width="2"/>
  <path d="M120 150 L200 190 L200 340 L120 300 Z" fill="#c49a6c"/>
  <text x="200" y="260" text-anchor="middle" font-size="20" fill="#8B6914" font-weight="bold">EMPTY</text>
  <text x="200" y="285" text-anchor="middle" font-size="12" fill="#8B6914">92g (box only)</text>
  <text x="200" y="355" text-anchor="middle" font-size="14" fill="#c00" font-weight="bold">⚠ Empty Retail Box</text>
  <text x="200" y="375" text-anchor="middle" font-size="12" fill="#666">No earbuds inside | 92g vs 240g dispatched</text>
</svg>`;

const svgDispatchShoes = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
  <rect width="400" height="400" fill="#f5f0ff"/>
  <path d="M100 250 Q100 200 150 190 L280 190 Q320 200 320 230 L320 260 Q320 280 280 280 L120 280 Q100 280 100 260 Z" fill="#2d2d7f"/>
  <path d="M100 260 L320 260 L320 280 Q320 290 280 290 L120 290 Q100 290 100 280 Z" fill="#e8e8e8"/>
  <path d="M150 190 Q150 170 180 160 L240 160 Q270 170 280 190" fill="#3d3d9f"/>
  <ellipse cx="230" cy="210" rx="4" ry="4" fill="#fff"/>
  <ellipse cx="230" cy="225" rx="4" ry="4" fill="#fff"/>
  <ellipse cx="230" cy="240" rx="4" ry="4" fill="#fff"/>
  <rect x="155" y="155" width="50" height="10" rx="2" fill="#ff6b35"/>
  <text x="180" y="163" text-anchor="middle" font-size="7" fill="#fff" font-weight="bold">TAG ✓ UK-9</text>
  <text x="200" y="340" text-anchor="middle" font-size="14" fill="#333" font-weight="bold">Running Shoes UK-9</text>
  <text x="200" y="360" text-anchor="middle" font-size="12" fill="#666">SKU: SHO-RUN-UK9 | 860g | ₹1,599</text>
</svg>`;

const svgReturnShoes = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
  <rect width="400" height="400" fill="#f0fff0"/>
  <path d="M100 250 Q100 200 150 190 L280 190 Q320 200 320 230 L320 260 Q320 280 280 280 L120 280 Q100 280 100 260 Z" fill="#2d2d7f"/>
  <path d="M100 260 L320 260 L320 280 Q320 290 280 290 L120 290 Q100 290 100 280 Z" fill="#e8e8e8"/>
  <path d="M150 190 Q150 170 180 160 L240 160 Q270 170 280 190" fill="#3d3d9f"/>
  <ellipse cx="230" cy="210" rx="4" ry="4" fill="#fff"/>
  <ellipse cx="230" cy="225" rx="4" ry="4" fill="#fff"/>
  <ellipse cx="230" cy="240" rx="4" ry="4" fill="#fff"/>
  <rect x="155" y="155" width="50" height="10" rx="2" fill="#ff6b35"/>
  <text x="180" y="163" text-anchor="middle" font-size="7" fill="#fff" font-weight="bold">TAG ✓ UK-9</text>
  <circle cx="300" cy="170" r="20" fill="#22c55e" opacity="0.9"/>
  <text x="300" y="175" text-anchor="middle" font-size="10" fill="#fff" font-weight="bold">✓</text>
  <text x="200" y="340" text-anchor="middle" font-size="14" fill="#16a34a" font-weight="bold">✓ Unworn — Tag Intact</text>
  <text x="200" y="360" text-anchor="middle" font-size="12" fill="#666">Same SKU | 855g | Genuine Return</text>
</svg>`;

export const seedOrders: Order[] = [
  {
    orderId: 'ORD-402',
    awbId: 'AWB-IN-78432156',
    skuName: 'Navy Embroidered Kurta (M)',
    skuCategory: 'Clothing',
    itemValue: 1299,
    dispatchWeight: 410,
    tagSealIntact: true,
    dispatchImageBase64: createSVGDataURI(svgDispatchKurta),
    dispatchTimestamp: '2026-11-15T10:30:00+05:30',
    returnPolicy: 'Return within 15 days. Item must have original brand tag attached. No returns on innerwear. Exchange available for size issues within 7 days.',
    status: 'return-received',
  },
  {
    orderId: 'ORD-405',
    awbId: 'AWB-IN-78432289',
    skuName: 'Crimson Festive Lehenga Set (S)',
    skuCategory: 'Clothing',
    itemValue: 2499,
    dispatchWeight: 650,
    tagSealIntact: true,
    dispatchImageBase64: createSVGDataURI(svgDispatchLehenga),
    dispatchTimestamp: '2026-11-14T14:15:00+05:30',
    returnPolicy: 'Return within 10 days for festive wear. Brand tag must be intact. No returns if worn or washed. Exchange for size within 5 days.',
    status: 'return-received',
  },
  {
    orderId: 'ORD-408',
    awbId: 'AWB-IN-78432501',
    skuName: 'ANC Wireless Earbuds (Black)',
    skuCategory: 'Electronics',
    itemValue: 1899,
    dispatchWeight: 240,
    tagSealIntact: true,
    dispatchImageBase64: createSVGDataURI(svgDispatchEarbuds),
    dispatchTimestamp: '2026-11-16T09:00:00+05:30',
    returnPolicy: 'Return within 7 days for electronics. Item must be in original sealed packaging. Missing accessories deducted from refund. No returns after activation.',
    status: 'return-received',
  },
  {
    orderId: 'ORD-411',
    awbId: 'AWB-IN-78432699',
    skuName: 'Running Shoes UK-9',
    skuCategory: 'Footwear',
    itemValue: 1599,
    dispatchWeight: 860,
    tagSealIntact: true,
    dispatchImageBase64: createSVGDataURI(svgDispatchShoes),
    dispatchTimestamp: '2026-11-17T11:45:00+05:30',
    returnPolicy: 'Return within 15 days. Shoes must be unworn with intact tags and original box. Exchange for size within 10 days. No returns on used footwear.',
    status: 'return-received',
  },
];

export const seedReturns: ReturnRecord[] = [
  {
    returnAwbId: 'RET-IN-99001',
    orderId: 'ORD-402',
    sealedReturnWeight: 285,
    returnImageBase64: createSVGDataURI(svgReturnTshirt),
    keyframes: [
      createSVGDataURI(svgReturnTshirt),
      createSVGDataURI(svgReturnTshirt),
      createSVGDataURI(svgReturnTshirt),
      createSVGDataURI(svgReturnTshirt),
    ],
    returnTimestamp: '2026-11-25T16:00:00+05:30',
  },
  {
    returnAwbId: 'RET-IN-99002',
    orderId: 'ORD-405',
    sealedReturnWeight: 642,
    returnImageBase64: createSVGDataURI(svgReturnLehenga),
    keyframes: [
      createSVGDataURI(svgReturnLehenga),
      createSVGDataURI(svgReturnLehenga),
      createSVGDataURI(svgReturnLehenga),
      createSVGDataURI(svgReturnLehenga),
    ],
    returnTimestamp: '2026-11-24T14:30:00+05:30',
  },
  {
    returnAwbId: 'RET-IN-99003',
    orderId: 'ORD-408',
    sealedReturnWeight: 92,
    returnImageBase64: createSVGDataURI(svgReturnEmptyBox),
    keyframes: [
      createSVGDataURI(svgReturnEmptyBox),
      createSVGDataURI(svgReturnEmptyBox),
      createSVGDataURI(svgReturnEmptyBox),
      createSVGDataURI(svgReturnEmptyBox),
    ],
    returnTimestamp: '2026-11-26T10:15:00+05:30',
  },
  {
    returnAwbId: 'RET-IN-99004',
    orderId: 'ORD-411',
    sealedReturnWeight: 855,
    returnImageBase64: createSVGDataURI(svgReturnShoes),
    keyframes: [
      createSVGDataURI(svgReturnShoes),
      createSVGDataURI(svgReturnShoes),
      createSVGDataURI(svgReturnShoes),
      createSVGDataURI(svgReturnShoes),
    ],
    returnTimestamp: '2026-11-27T09:00:00+05:30',
  },
];

export const seedAudits: AuditResult[] = [
  {
    orderId: 'ORD-402',
    verdict: 'Suspected Swap',
    confidence: 94,
    signals: [
      { signalName: 'Item Identity', status: 'fail', details: 'Dispatched Navy Embroidered Kurta but received Plain Grey T-Shirt. Completely different garment type, color, and category.' },
      { signalName: 'Condition & Tag', status: 'fail', details: 'No brand tag found on returned item. Original dispatch had verified brand tag.' },
      { signalName: 'Label & Evidence', status: 'pass', details: 'Return AWB label matches order ID ORD-402. Label is legible.' },
      { signalName: 'Weight Delta', status: 'fail', details: 'Weight drop of 125g (30.5%). Dispatched: 410g, Returned: 285g. Significant mismatch indicates different item.' },
    ],
    visualDifferences: [
      'Color mismatch: Navy blue (dispatch) vs. Grey (return)',
      'Garment type changed: Embroidered Kurta vs. Plain T-Shirt',
      'No embroidery or decorative elements on returned item',
      'Brand tag missing on returned item',
      'Weight difference of 125g (30.5% lighter)',
    ],
    sellerExplanation: 'The returned item is a completely different product. A Navy Embroidered Kurta was dispatched but a Plain Grey T-Shirt was returned — a clear wrong-item swap. File a SAFE-T claim immediately.',
    recommendedAction: 'File marketplace claim for wrong-item swap. Include side-by-side dispatch vs. return photos and weight evidence.',
    sellerDecision: null,
    claimFiled: false,
    timestamp: '2026-11-25T16:05:00+05:30',
  },
  {
    orderId: 'ORD-405',
    verdict: 'Missing Tag / Visible Wear',
    confidence: 88,
    signals: [
      { signalName: 'Item Identity', status: 'pass', details: 'SKU matches — same Crimson Festive Lehenga Set. Color, pattern, and silhouette are consistent.' },
      { signalName: 'Condition & Tag', status: 'fail', details: 'Brand tag has been cut/removed. Visible stain found near collar area. Item appears worn.' },
      { signalName: 'Label & Evidence', status: 'pass', details: 'Return AWB label matches order ID ORD-405. All labels legible.' },
      { signalName: 'Weight Delta', status: 'warning', details: 'Minor weight difference of 8g (1.2%). Within normal range but tag removal accounts for slight difference.' },
    ],
    visualDifferences: [
      'Brand tag has been cut — visible cut mark where tag was attached',
      'Brown/beige stain visible near collar area',
      'Fabric shows light wrinkle patterns consistent with wear',
      'Security seal is broken',
    ],
    sellerExplanation: 'The same Lehenga Set was returned, but the brand tag has been deliberately cut and there is a visible stain near the collar. This indicates the item was worn and is not in original condition.',
    recommendedAction: 'File claim for item returned in used condition. Document tag removal and stain with close-up photos.',
    sellerDecision: null,
    claimFiled: false,
    timestamp: '2026-11-24T14:35:00+05:30',
  },
  {
    orderId: 'ORD-408',
    verdict: 'Weight Mismatch / Empty Box',
    confidence: 97,
    signals: [
      { signalName: 'Item Identity', status: 'fail', details: 'No product visible inside the return package. Only empty retail box received.' },
      { signalName: 'Condition & Tag', status: 'fail', details: 'Product entirely missing from packaging. Cannot assess condition or tags.' },
      { signalName: 'Label & Evidence', status: 'pass', details: 'Return AWB and Order ID are legible and match ORD-408.' },
      { signalName: 'Weight Delta', status: 'fail', details: 'Extreme weight drop of 148g (61.7%). Dispatched: 240g, Returned: 92g. Only packaging weight — product missing.' },
    ],
    visualDifferences: [
      'Product entirely missing — empty retail box only',
      'Weight dropped from 240g to 92g (61.7% reduction)',
      'Box packaging intact but no earbuds or accessories inside',
      'Charging cable and ear tips also missing',
    ],
    sellerExplanation: 'An empty box was returned. The ANC Wireless Earbuds and all accessories are completely missing. The 148g weight difference (61.7%) confirms only the packaging was returned. This is a critical empty-box fraud case.',
    recommendedAction: 'File urgent marketplace claim for empty-box return. Include weighing-scale evidence and unboxing video showing empty packaging.',
    sellerDecision: null,
    claimFiled: false,
    timestamp: '2026-11-26T10:20:00+05:30',
  },
  {
    orderId: 'ORD-411',
    verdict: 'Verified Match',
    confidence: 96,
    signals: [
      { signalName: 'Item Identity', status: 'pass', details: 'Running Shoes UK-9 match dispatch record. Same model, color, and size.' },
      { signalName: 'Condition & Tag', status: 'pass', details: 'Brand tag intact. No visible wear on soles or upper. Shoes appear unworn.' },
      { signalName: 'Label & Evidence', status: 'pass', details: 'Return AWB and Order ID match ORD-411. All labels legible.' },
      { signalName: 'Weight Delta', status: 'pass', details: 'Minimal weight difference of 5g (0.6%). Within normal packaging variance.' },
    ],
    visualDifferences: [],
    sellerExplanation: 'This is a genuine return. The Running Shoes UK-9 are in original condition with intact tags, no visible wear, and matching weight. Auto-cleared for fast restock.',
    recommendedAction: 'Auto-cleared for restock. No claim needed — this is a genuine buyer return.',
    sellerDecision: null,
    claimFiled: false,
    timestamp: '2026-11-27T09:05:00+05:30',
  },
];
