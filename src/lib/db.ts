import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  Order,
  ReturnRecord,
  AuditResult,
  BarcodeLookupResponse,
  SubmittedClaimRecord,
  Marketplace,
  SellerDecision,
} from '@/types';
import { seedOrders, seedReturns, seedAudits } from '@/store/seed-data';
import {
  isSupabaseConfigured,
  getSupabaseAdmin,
  persistMediaAsset,
} from './media-storage';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'unboxiq.db');

let sqliteDb: DatabaseSync | null = null;
let seededChecked = false;

function getSqlite(): DatabaseSync {
  if (sqliteDb) return sqliteDb;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  sqliteDb = new DatabaseSync(DB_PATH);
  sqliteDb.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS orders (
      order_id TEXT PRIMARY KEY,
      awb_id TEXT NOT NULL,
      sku_name TEXT NOT NULL,
      sku_category TEXT NOT NULL,
      item_value INTEGER NOT NULL DEFAULT 0,
      dispatch_weight INTEGER NOT NULL DEFAULT 0,
      tag_seal_intact INTEGER NOT NULL DEFAULT 1,
      dispatch_image_url TEXT NOT NULL,
      dispatch_timestamp TEXT NOT NULL,
      return_policy TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'dispatched',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS returns (
      order_id TEXT PRIMARY KEY REFERENCES orders(order_id) ON DELETE CASCADE,
      return_awb_id TEXT NOT NULL,
      sealed_return_weight INTEGER NOT NULL DEFAULT 0,
      return_image_url TEXT NOT NULL,
      keyframes TEXT NOT NULL DEFAULT '[]',
      video_duration INTEGER,
      video_size REAL,
      return_timestamp TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audits (
      order_id TEXT PRIMARY KEY REFERENCES orders(order_id) ON DELETE CASCADE,
      verdict TEXT NOT NULL,
      confidence INTEGER NOT NULL,
      signals TEXT NOT NULL DEFAULT '[]',
      visual_differences TEXT NOT NULL DEFAULT '[]',
      seller_explanation TEXT NOT NULL,
      recommended_action TEXT NOT NULL,
      seller_decision TEXT,
      claim_filed INTEGER NOT NULL DEFAULT 0,
      marketplace TEXT,
      evidence_hash TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS claims (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id TEXT NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
      marketplace TEXT NOT NULL,
      reason_code TEXT NOT NULL,
      claim_text TEXT NOT NULL,
      evidence_checklist TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS barcode_cache (
      barcode TEXT PRIMARY KEY,
      source TEXT NOT NULL,
      sku_name TEXT,
      brand TEXT,
      category TEXT,
      estimated_weight_grams INTEGER,
      estimated_price_inr INTEGER,
      description TEXT,
      image_url TEXT,
      updated_at TEXT NOT NULL
    );
  `);
  return sqliteDb;
}

export function getDbBackend(): 'supabase' | 'sqlite' {
  return isSupabaseConfigured() ? 'supabase' : 'sqlite';
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapOrderRow(row: any): Order {
  return {
    orderId: row.order_id,
    awbId: row.awb_id,
    skuName: row.sku_name,
    skuCategory: row.sku_category,
    itemValue: Number(row.item_value),
    dispatchWeight: Number(row.dispatch_weight),
    tagSealIntact: Boolean(row.tag_seal_intact),
    dispatchImageBase64: row.dispatch_image_url,
    dispatchTimestamp: row.dispatch_timestamp,
    returnPolicy: row.return_policy,
    status: row.status,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapReturnRow(row: any): ReturnRecord {
  return {
    orderId: row.order_id,
    returnAwbId: row.return_awb_id,
    sealedReturnWeight: Number(row.sealed_return_weight),
    returnImageBase64: row.return_image_url,
    keyframes:
      typeof row.keyframes === 'string'
        ? JSON.parse(row.keyframes)
        : row.keyframes || [],
    videoDuration: row.video_duration ?? undefined,
    videoSize: row.video_size ?? undefined,
    returnTimestamp: row.return_timestamp,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapAuditRow(row: any): AuditResult {
  return {
    orderId: row.order_id,
    verdict: row.verdict,
    confidence: Number(row.confidence),
    signals:
      typeof row.signals === 'string' ? JSON.parse(row.signals) : row.signals || [],
    visualDifferences:
      typeof row.visual_differences === 'string'
        ? JSON.parse(row.visual_differences)
        : row.visual_differences || [],
    sellerExplanation: row.seller_explanation,
    recommendedAction: row.recommended_action,
    sellerDecision: (row.seller_decision || null) as SellerDecision,
    claimFiled: Boolean(row.claim_filed),
    marketplace: (row.marketplace || undefined) as Marketplace | undefined,
    timestamp: row.created_at,
  };
}

export async function ensureDatabaseSeeded(): Promise<void> {
  if (seededChecked) return;

  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { count, error: countErr } = await supabase
      .from('orders')
      .select('order_id', { count: 'exact' })
      .limit(1);
    if (countErr) {
      throw new Error(`Supabase DB error (${countErr.code}): ${countErr.message}${countErr.hint ? ` — ${countErr.hint}` : ''}`);
    }
    if ((count ?? 0) === 0) {
      for (const o of seedOrders) {
        const { error } = await supabase.from('orders').upsert({
          order_id: o.orderId,
          awb_id: o.awbId,
          sku_name: o.skuName,
          sku_category: o.skuCategory,
          item_value: o.itemValue,
          dispatch_weight: o.dispatchWeight,
          tag_seal_intact: o.tagSealIntact,
          dispatch_image_url: o.dispatchImageBase64,
          dispatch_timestamp: o.dispatchTimestamp,
          return_policy: o.returnPolicy,
          status: o.status,
          is_demo: true,
        });
        if (error) throw new Error(`Seed order failed: ${error.message}`);
      }
      for (const r of seedReturns) {
        await supabase.from('returns').upsert({
          order_id: r.orderId,
          return_awb_id: r.returnAwbId,
          sealed_return_weight: r.sealedReturnWeight,
          return_image_url: r.returnImageBase64,
          keyframes: r.keyframes,
          return_timestamp: r.returnTimestamp,
        });
      }
      for (const a of seedAudits) {
        await supabase.from('audits').upsert({
          order_id: a.orderId,
          verdict: a.verdict,
          confidence: a.confidence,
          signals: a.signals,
          visual_differences: a.visualDifferences,
          seller_explanation: a.sellerExplanation,
          recommended_action: a.recommendedAction,
          seller_decision: a.sellerDecision,
          claim_filed: a.claimFiled,
          marketplace: a.marketplace ?? null,
          created_at: a.timestamp,
        });
      }
    }
    seededChecked = true;
    return;
  }

  const db = getSqlite();
  const row = db.prepare('SELECT COUNT(*) as cnt FROM orders').get() as { cnt: number };
  if (row.cnt === 0) {
    const insOrder = db.prepare(`
      INSERT OR IGNORE INTO orders (
        order_id, awb_id, sku_name, sku_category, item_value,
        dispatch_weight, tag_seal_intact, dispatch_image_url,
        dispatch_timestamp, return_policy, status, is_demo, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    const insReturn = db.prepare(`
      INSERT OR IGNORE INTO returns (
        order_id, return_awb_id, sealed_return_weight,
        return_image_url, keyframes, return_timestamp
      ) VALUES (?, ?, ?, ?, ?, ?)
    `);
    const insAudit = db.prepare(`
      INSERT OR IGNORE INTO audits (
        order_id, verdict, confidence, signals, visual_differences,
        seller_explanation, recommended_action, seller_decision,
        claim_filed, marketplace, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const o of seedOrders) {
      insOrder.run(
        o.orderId,
        o.awbId,
        o.skuName,
        o.skuCategory,
        o.itemValue,
        o.dispatchWeight,
        o.tagSealIntact ? 1 : 0,
        o.dispatchImageBase64,
        o.dispatchTimestamp,
        o.returnPolicy,
        o.status,
        o.dispatchTimestamp
      );
    }
    for (const r of seedReturns) {
      insReturn.run(
        r.orderId,
        r.returnAwbId,
        r.sealedReturnWeight,
        r.returnImageBase64,
        JSON.stringify(r.keyframes || []),
        r.returnTimestamp
      );
    }
    for (const a of seedAudits) {
      insAudit.run(
        a.orderId,
        a.verdict,
        a.confidence,
        JSON.stringify(a.signals || []),
        JSON.stringify(a.visualDifferences || []),
        a.sellerExplanation,
        a.recommendedAction,
        a.sellerDecision,
        a.claimFiled ? 1 : 0,
        a.marketplace ?? null,
        a.timestamp
      );
    }
  }
  seededChecked = true;
}

export async function listWorkspaceData(): Promise<{
  orders: Order[];
  returns: ReturnRecord[];
  audits: AuditResult[];
  backend: 'supabase' | 'sqlite';
}> {
  await ensureDatabaseSeeded();

  const supabase = getSupabaseAdmin();
  if (supabase) {
    const [oRes, rRes, aRes] = await Promise.all([
      supabase.from('orders').select('*').order('is_demo', { ascending: true }).order('created_at', { ascending: false }),
      supabase.from('returns').select('*').order('return_timestamp', { ascending: false }),
      supabase.from('audits').select('*').order('created_at', { ascending: false }),
    ]);
    if (oRes.error) {
      throw new Error(`Supabase orders read failed: ${oRes.error.message}`);
    }

    return {
      orders: (oRes.data || []).map(mapOrderRow),
      returns: (rRes.data || []).map(mapReturnRow),
      audits: (aRes.data || []).map(mapAuditRow),
      backend: 'supabase',
    };
  }

  const db = getSqlite();
  const orderRows = db
    .prepare('SELECT * FROM orders ORDER BY is_demo ASC, created_at DESC')
    .all();
  const returnRows = db
    .prepare('SELECT * FROM returns ORDER BY return_timestamp DESC')
    .all();
  const auditRows = db
    .prepare('SELECT * FROM audits ORDER BY created_at DESC')
    .all();

  return {
    orders: orderRows.map(mapOrderRow),
    returns: returnRows.map(mapReturnRow),
    audits: auditRows.map(mapAuditRow),
    backend: 'sqlite',
  };
}

export async function getOrderDetails(orderId: string): Promise<{
  order: Order | null;
  returnRecord: ReturnRecord | null;
  audit: AuditResult | null;
}> {
  await ensureDatabaseSeeded();

  const supabase = getSupabaseAdmin();
  if (supabase) {
    const [oRes, rRes, aRes] = await Promise.all([
      supabase.from('orders').select('*').eq('order_id', orderId).maybeSingle(),
      supabase.from('returns').select('*').eq('order_id', orderId).maybeSingle(),
      supabase.from('audits').select('*').eq('order_id', orderId).maybeSingle(),
    ]);
    return {
      order: oRes.data ? mapOrderRow(oRes.data) : null,
      returnRecord: rRes.data ? mapReturnRow(rRes.data) : null,
      audit: aRes.data ? mapAuditRow(aRes.data) : null,
    };
  }

  const db = getSqlite();
  const oRow = db.prepare('SELECT * FROM orders WHERE order_id = ?').get(orderId);
  const rRow = db.prepare('SELECT * FROM returns WHERE order_id = ?').get(orderId);
  const aRow = db.prepare('SELECT * FROM audits WHERE order_id = ?').get(orderId);

  return {
    order: oRow ? mapOrderRow(oRow) : null,
    returnRecord: rRow ? mapReturnRow(rRow) : null,
    audit: aRow ? mapAuditRow(aRow) : null,
  };
}

export async function upsertOrderInDb(order: Order): Promise<Order> {
  await ensureDatabaseSeeded();
  const media = await persistMediaAsset(order.orderId, 'dispatch', order.dispatchImageBase64);
  const storedOrder: Order = {
    ...order,
    dispatchImageBase64: media.url || order.dispatchImageBase64,
  };
  const now = new Date().toISOString();

  const supabase = getSupabaseAdmin();
  if (supabase) {
    await supabase.from('orders').upsert({
      order_id: storedOrder.orderId,
      awb_id: storedOrder.awbId,
      sku_name: storedOrder.skuName,
      sku_category: storedOrder.skuCategory,
      item_value: storedOrder.itemValue,
      dispatch_weight: storedOrder.dispatchWeight,
      tag_seal_intact: storedOrder.tagSealIntact,
      dispatch_image_url: storedOrder.dispatchImageBase64,
      dispatch_timestamp: storedOrder.dispatchTimestamp || now,
      return_policy: storedOrder.returnPolicy,
      status: storedOrder.status,
      is_demo: false,
      created_at: now,
    });
    return storedOrder;
  }

  const db = getSqlite();
  db.prepare(`
    INSERT INTO orders (
      order_id, awb_id, sku_name, sku_category, item_value,
      dispatch_weight, tag_seal_intact, dispatch_image_url,
      dispatch_timestamp, return_policy, status, is_demo, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    ON CONFLICT(order_id) DO UPDATE SET
      awb_id = excluded.awb_id,
      sku_name = excluded.sku_name,
      sku_category = excluded.sku_category,
      item_value = excluded.item_value,
      dispatch_weight = excluded.dispatch_weight,
      tag_seal_intact = excluded.tag_seal_intact,
      dispatch_image_url = excluded.dispatch_image_url,
      dispatch_timestamp = excluded.dispatch_timestamp,
      return_policy = excluded.return_policy,
      status = excluded.status
  `).run(
    storedOrder.orderId,
    storedOrder.awbId,
    storedOrder.skuName,
    storedOrder.skuCategory,
    storedOrder.itemValue,
    storedOrder.dispatchWeight,
    storedOrder.tagSealIntact ? 1 : 0,
    storedOrder.dispatchImageBase64,
    storedOrder.dispatchTimestamp || now,
    storedOrder.returnPolicy,
    storedOrder.status,
    now
  );

  return storedOrder;
}

export async function upsertReturnInDb(ret: ReturnRecord): Promise<{
  record: ReturnRecord;
  evidenceHash: string;
}> {
  await ensureDatabaseSeeded();
  const mainMedia = await persistMediaAsset(ret.orderId, 'return', ret.returnImageBase64);
  const storedKeyframes: string[] = [];
  for (let i = 0; i < (ret.keyframes || []).length; i++) {
    const kf = ret.keyframes[i];
    if (kf === ret.returnImageBase64 && mainMedia.url) {
      storedKeyframes.push(mainMedia.url);
    } else {
      const kfMedia = await persistMediaAsset(ret.orderId, `keyframe-${i + 1}`, kf);
      storedKeyframes.push(kfMedia.url || kf);
    }
  }

  const storedReturn: ReturnRecord = {
    ...ret,
    returnImageBase64: mainMedia.url || ret.returnImageBase64,
    keyframes: storedKeyframes.length > 0 ? storedKeyframes : [mainMedia.url],
  };

  const supabase = getSupabaseAdmin();
  if (supabase) {
    await supabase.from('returns').upsert({
      order_id: storedReturn.orderId,
      return_awb_id: storedReturn.returnAwbId,
      sealed_return_weight: storedReturn.sealedReturnWeight,
      return_image_url: storedReturn.returnImageBase64,
      keyframes: storedReturn.keyframes,
      video_duration: storedReturn.videoDuration ?? null,
      video_size: storedReturn.videoSize ?? null,
      return_timestamp: storedReturn.returnTimestamp,
    });
    await supabase
      .from('orders')
      .update({ status: 'return-received' })
      .eq('order_id', storedReturn.orderId);

    return { record: storedReturn, evidenceHash: mainMedia.sha256 };
  }

  const db = getSqlite();
  const existingOrder = db
    .prepare('SELECT order_id FROM orders WHERE order_id = ?')
    .get(storedReturn.orderId);
  if (existingOrder) {
    db.prepare(`
      INSERT INTO returns (
        order_id, return_awb_id, sealed_return_weight,
        return_image_url, keyframes, video_duration, video_size, return_timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(order_id) DO UPDATE SET
        return_awb_id = excluded.return_awb_id,
        sealed_return_weight = excluded.sealed_return_weight,
        return_image_url = excluded.return_image_url,
        keyframes = excluded.keyframes,
        video_duration = excluded.video_duration,
        video_size = excluded.video_size,
        return_timestamp = excluded.return_timestamp
    `).run(
      storedReturn.orderId,
      storedReturn.returnAwbId,
      storedReturn.sealedReturnWeight,
      storedReturn.returnImageBase64,
      JSON.stringify(storedReturn.keyframes),
      storedReturn.videoDuration ?? null,
      storedReturn.videoSize ?? null,
      storedReturn.returnTimestamp
    );

    db.prepare("UPDATE orders SET status = 'return-received' WHERE order_id = ?").run(
      storedReturn.orderId
    );
  }

  return { record: storedReturn, evidenceHash: mainMedia.sha256 };
}

export async function upsertAuditInDb(
  audit: AuditResult,
  evidenceHash?: string
): Promise<AuditResult> {
  await ensureDatabaseSeeded();
  const now = audit.timestamp || new Date().toISOString();

  const supabase = getSupabaseAdmin();
  if (supabase) {
    await supabase.from('audits').upsert({
      order_id: audit.orderId,
      verdict: audit.verdict,
      confidence: audit.confidence,
      signals: audit.signals,
      visual_differences: audit.visualDifferences,
      seller_explanation: audit.sellerExplanation,
      recommended_action: audit.recommendedAction,
      seller_decision: audit.sellerDecision,
      claim_filed: audit.claimFiled,
      marketplace: audit.marketplace ?? null,
      evidence_hash: evidenceHash ?? null,
      created_at: now,
    });
    await supabase
      .from('orders')
      .update({ status: 'audited' })
      .eq('order_id', audit.orderId);
    return audit;
  }

  const db = getSqlite();
  const existingOrder = db
    .prepare('SELECT order_id FROM orders WHERE order_id = ?')
    .get(audit.orderId);
  if (existingOrder) {
    db.prepare(`
      INSERT INTO audits (
        order_id, verdict, confidence, signals, visual_differences,
        seller_explanation, recommended_action, seller_decision,
        claim_filed, marketplace, evidence_hash, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(order_id) DO UPDATE SET
        verdict = excluded.verdict,
        confidence = excluded.confidence,
        signals = excluded.signals,
        visual_differences = excluded.visual_differences,
        seller_explanation = excluded.seller_explanation,
        recommended_action = excluded.recommended_action,
        seller_decision = excluded.seller_decision,
        claim_filed = excluded.claim_filed,
        marketplace = excluded.marketplace,
        evidence_hash = COALESCE(excluded.evidence_hash, audits.evidence_hash),
        created_at = excluded.created_at
    `).run(
      audit.orderId,
      audit.verdict,
      audit.confidence,
      JSON.stringify(audit.signals || []),
      JSON.stringify(audit.visualDifferences || []),
      audit.sellerExplanation,
      audit.recommendedAction,
      audit.sellerDecision,
      audit.claimFiled ? 1 : 0,
      audit.marketplace ?? null,
      evidenceHash ?? null,
      now
    );
    db.prepare("UPDATE orders SET status = 'audited' WHERE order_id = ?").run(audit.orderId);
  }

  return audit;
}

export async function updateAuditDecisionInDb(
  orderId: string,
  updates: Partial<Pick<AuditResult, 'sellerDecision' | 'claimFiled' | 'marketplace'>>
): Promise<AuditResult | null> {
  await ensureDatabaseSeeded();

  const supabase = getSupabaseAdmin();
  if (supabase) {
    const patch: Record<string, unknown> = {};
    if (updates.sellerDecision !== undefined) patch.seller_decision = updates.sellerDecision;
    if (updates.claimFiled !== undefined) patch.claim_filed = updates.claimFiled;
    if (updates.marketplace !== undefined) patch.marketplace = updates.marketplace;

    const { data } = await supabase
      .from('audits')
      .update(patch)
      .eq('order_id', orderId)
      .select()
      .maybeSingle();

    if (updates.claimFiled) {
      await supabase
        .from('orders')
        .update({ status: 'claim-filed' })
        .eq('order_id', orderId);
    }

    return data ? mapAuditRow(data) : null;
  }

  const db = getSqlite();
  const current = db.prepare('SELECT * FROM audits WHERE order_id = ?').get(orderId);
  if (!current) return null;

  const existing = mapAuditRow(current);
  const nextDecision =
    updates.sellerDecision !== undefined ? updates.sellerDecision : existing.sellerDecision;
  const nextFiled =
    updates.claimFiled !== undefined ? updates.claimFiled : existing.claimFiled;
  const nextMarket =
    updates.marketplace !== undefined ? updates.marketplace : existing.marketplace;

  db.prepare(`
    UPDATE audits
    SET seller_decision = ?, claim_filed = ?, marketplace = ?
    WHERE order_id = ?
  `).run(nextDecision, nextFiled ? 1 : 0, nextMarket ?? null, orderId);

  if (nextFiled) {
    db.prepare("UPDATE orders SET status = 'claim-filed' WHERE order_id = ?").run(orderId);
  }

  const updated = db.prepare('SELECT * FROM audits WHERE order_id = ?').get(orderId);
  return updated ? mapAuditRow(updated) : null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapClaimRow(row: any): SubmittedClaimRecord {
  return {
    id: Number(row.id),
    orderId: row.order_id,
    marketplace: row.marketplace as Marketplace,
    reasonCode: row.reason_code,
    claimText: row.claim_text,
    evidenceChecklist:
      typeof row.evidence_checklist === 'string'
        ? JSON.parse(row.evidence_checklist)
        : row.evidence_checklist || [],
    createdAt: row.created_at,
  };
}

export async function listClaimsFromDb(): Promise<SubmittedClaimRecord[]> {
  await ensureDatabaseSeeded();
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from('claims')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) {
      throw new Error(`Supabase claims read failed: ${error.message}`);
    }
    return (data || []).map(mapClaimRow);
  }

  const db = getSqlite();
  const rows = db.prepare('SELECT * FROM claims ORDER BY created_at DESC').all();
  return rows.map(mapClaimRow);
}

export async function saveClaimInDb(params: {
  orderId: string;
  marketplace: Marketplace;
  reasonCode: string;
  claimText: string;
  evidenceChecklist: { item: string; met: boolean }[];
}): Promise<SubmittedClaimRecord> {
  await ensureDatabaseSeeded();
  const now = new Date().toISOString();

  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from('claims')
      .insert({
        order_id: params.orderId,
        marketplace: params.marketplace,
        reason_code: params.reasonCode,
        claim_text: params.claimText,
        evidence_checklist: params.evidenceChecklist,
        created_at: now,
      })
      .select()
      .single();
    if (error) {
      throw new Error(`Supabase claim insert failed: ${error.message}`);
    }
    return mapClaimRow(data);
  }

  const db = getSqlite();
  const exists = db.prepare('SELECT order_id FROM orders WHERE order_id = ?').get(params.orderId);
  if (!exists) {
    throw new Error(`Order ${params.orderId} not found in database`);
  }
  const result = db
    .prepare(`
      INSERT INTO claims (order_id, marketplace, reason_code, claim_text, evidence_checklist, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(
      params.orderId,
      params.marketplace,
      params.reasonCode,
      params.claimText,
      JSON.stringify(params.evidenceChecklist),
      now
    );

  return {
    id: Number(result.lastInsertRowid),
    orderId: params.orderId,
    marketplace: params.marketplace,
    reasonCode: params.reasonCode,
    claimText: params.claimText,
    evidenceChecklist: params.evidenceChecklist,
    createdAt: now,
  };
}

export async function getCachedBarcodeFromDb(
  barcode: string
): Promise<BarcodeLookupResponse | null> {
  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const { data } = await supabase
        .from('barcode_cache')
        .select('*')
        .eq('barcode', barcode)
        .maybeSingle();
      if (!data) return null;
      return {
        found: true,
        source: data.source,
        barcode: data.barcode,
        skuName: data.sku_name ?? undefined,
        brand: data.brand ?? undefined,
        category: data.category ?? undefined,
        estimatedWeightGrams: data.estimated_weight_grams ?? undefined,
        estimatedPriceINR: data.estimated_price_inr ?? undefined,
        description: data.description ?? undefined,
        imageBase64: data.image_url ?? undefined,
      };
    }

    const db = getSqlite();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const row = db.prepare('SELECT * FROM barcode_cache WHERE barcode = ?').get(barcode) as any;
    if (!row) return null;
    return {
      found: true,
      source: row.source,
      barcode: row.barcode,
      skuName: row.sku_name ?? undefined,
      brand: row.brand ?? undefined,
      category: row.category ?? undefined,
      estimatedWeightGrams: row.estimated_weight_grams ?? undefined,
      estimatedPriceINR: row.estimated_price_inr ?? undefined,
      description: row.description ?? undefined,
      imageBase64: row.image_url ?? undefined,
    };
  } catch {
    return null;
  }
}

export async function cacheBarcodeInDb(entry: BarcodeLookupResponse): Promise<void> {
  if (!entry.found || !entry.barcode) return;
  try {
    const now = new Date().toISOString();
    const imgStored = entry.imageBase64
      ? (await persistMediaAsset('barcode-cache', entry.barcode, entry.imageBase64)).url
      : null;

    const supabase = getSupabaseAdmin();
    if (supabase) {
      await supabase.from('barcode_cache').upsert({
        barcode: entry.barcode,
        source: entry.source,
        sku_name: entry.skuName ?? null,
        brand: entry.brand ?? null,
        category: entry.category ?? null,
        estimated_weight_grams: entry.estimatedWeightGrams ?? null,
        estimated_price_inr: entry.estimatedPriceINR ?? null,
        description: entry.description ?? null,
        image_url: imgStored,
        updated_at: now,
      });
      return;
    }

    const db = getSqlite();
    db.prepare(`
      INSERT INTO barcode_cache (
        barcode, source, sku_name, brand, category,
        estimated_weight_grams, estimated_price_inr, description, image_url, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(barcode) DO UPDATE SET
        source = excluded.source,
        sku_name = excluded.sku_name,
        brand = excluded.brand,
        category = excluded.category,
        estimated_weight_grams = excluded.estimated_weight_grams,
        estimated_price_inr = excluded.estimated_price_inr,
        description = excluded.description,
        image_url = COALESCE(excluded.image_url, barcode_cache.image_url),
        updated_at = excluded.updated_at
    `).run(
      entry.barcode,
      entry.source,
      entry.skuName ?? null,
      entry.brand ?? null,
      entry.category ?? null,
      entry.estimatedWeightGrams ?? null,
      entry.estimatedPriceINR ?? null,
      entry.description ?? null,
      imgStored,
      now
    );
  } catch {
    // Non-fatal cache failure
  }
}
