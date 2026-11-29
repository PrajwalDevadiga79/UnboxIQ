export type Language = 'en' | 'hi' | 'kn';

export type OrderStatus = 'dispatched' | 'return-received' | 'audited' | 'claim-filed';

export type AuditVerdict =
  | 'Verified Match'
  | 'Suspected Swap'
  | 'Missing Tag / Visible Wear'
  | 'Weight Mismatch / Empty Box';

export type SellerDecision = 'approve-claim' | 'genuine-restock' | null;

export type Marketplace = 'amazon' | 'flipkart' | 'meesho';

export type SignalStatus = 'pass' | 'fail' | 'warning';

export interface Order {
  orderId: string;
  awbId: string;
  skuName: string;
  skuCategory: string;
  itemValue: number;
  dispatchWeight: number;
  tagSealIntact: boolean;
  dispatchImageBase64: string;
  dispatchTimestamp: string;
  returnPolicy: string;
  status: OrderStatus;
}

export interface ReturnRecord {
  returnAwbId: string;
  orderId: string;
  sealedReturnWeight: number;
  returnImageBase64: string;
  keyframes: string[];
  videoDuration?: number;
  videoSize?: number;
  returnTimestamp: string;
}

export interface AuditSignal {
  signalName: string;
  status: SignalStatus;
  details: string;
}

export interface AuditResult {
  orderId: string;
  verdict: AuditVerdict;
  confidence: number;
  signals: AuditSignal[];
  visualDifferences: string[];
  sellerExplanation: string;
  recommendedAction: string;
  sellerDecision: SellerDecision;
  claimFiled: boolean;
  marketplace?: Marketplace;
  timestamp: string;
}

export interface ClaimKit {
  orderId: string;
  marketplace: Marketplace;
  claimText: string;
  reasonCode: string;
  filingDeadline: string;
  replyDeadline?: string;
  evidenceChecklist: { item: string; met: boolean }[];
}

export interface SubmittedClaimRecord {
  id: number;
  orderId: string;
  marketplace: Marketplace;
  reasonCode: string;
  claimText: string;
  evidenceChecklist: { item: string; met: boolean }[];
  createdAt: string;
}

export interface BuyerAssistantMessage {
  role: 'user' | 'assistant';
  content: string;
  tips?: string[];
  detectedLang?: Language;
  timestamp: string;
}

export interface AuditRequest {
  orderId: string;
  returnAwbId?: string;
  dispatchImageBase64: string;
  returnImageBase64: string;
  keyframes: string[];
  skuName: string;
  skuCategory: string;
  dispatchWeight: number;
  returnWeight: number;
  tagSealIntact: boolean;
  lang: Language;
  demoMode: boolean;
}

export interface BuyerOrderContext {
  skuName: string;
  skuCategory: string;
  itemValue: number;
  dispatchWeight: number;
  tagSealIntact: boolean;
  dispatchTimestamp: string;
  returnPolicy: string;
}

export interface BuyerAssistantRequest {
  orderId: string;
  question?: string;
  audioBase64?: string;
  mode?: 'chat' | 'transcribe';
  lang: Language;
  demoMode: boolean;
  orderContext?: BuyerOrderContext;
}

export interface BuyerAssistantResponse {
  answer: string;
  tips: string[];
  transcript?: string;
  detectedLang?: Language;
}

export interface BarcodeLookupResponse {
  found: boolean;
  source: 'store' | 'upcitemdb' | 'openfoodfacts' | 'openbeautyfacts' | 'gemini-vision' | 'not-found';
  barcode: string;
  skuName?: string;
  brand?: string;
  category?: string;
  estimatedWeightGrams?: number;
  estimatedPriceINR?: number;
  description?: string;
  imageBase64?: string;
}

export interface AppState {
  orders: Order[];
  returns: ReturnRecord[];
  audits: AuditResult[];
  language: Language;
  demoMode: boolean;
  activeTab: number;
  dbBackend: 'sqlite' | 'supabase' | null;
  dbHydrated: boolean;

  setLanguage: (lang: Language) => void;
  setDemoMode: (mode: boolean) => void;
  setActiveTab: (tab: number) => void;
  hydrateFromDb: () => Promise<void>;
  addOrder: (order: Order) => void;
  updateOrder: (orderId: string, updates: Partial<Order>) => void;
  addReturn: (ret: ReturnRecord) => void;
  addAudit: (audit: AuditResult) => void;
  updateAudit: (orderId: string, updates: Partial<AuditResult>) => void;
  getOrder: (orderId: string) => Order | undefined;
  getReturn: (orderId: string) => ReturnRecord | undefined;
  getAudit: (orderId: string) => AuditResult | undefined;
  resetToFresh: () => void;
  loadDemoSeed: () => void;
}
