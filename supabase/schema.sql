-- ============================================================
-- UnboxIQ (ReturnKavach) — Supabase PostgreSQL Schema
-- Run this in Supabase SQL Editor to configure tables & permissions.
-- ============================================================

-- 1. Orders (Dispatch Digital Twins)
CREATE TABLE IF NOT EXISTS public.orders (
  order_id TEXT PRIMARY KEY,
  awb_id TEXT NOT NULL,
  sku_name TEXT NOT NULL,
  sku_category TEXT NOT NULL,
  item_value INTEGER NOT NULL DEFAULT 0,
  dispatch_weight INTEGER NOT NULL DEFAULT 0,
  tag_seal_intact BOOLEAN NOT NULL DEFAULT true,
  dispatch_image_url TEXT NOT NULL,
  dispatch_timestamp TIMESTAMPTZ NOT NULL DEFAULT now(),
  return_policy TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'dispatched',
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Return Unboxing Records
CREATE TABLE IF NOT EXISTS public.returns (
  order_id TEXT PRIMARY KEY REFERENCES public.orders(order_id) ON DELETE CASCADE,
  return_awb_id TEXT NOT NULL,
  sealed_return_weight INTEGER NOT NULL DEFAULT 0,
  return_image_url TEXT NOT NULL,
  keyframes JSONB NOT NULL DEFAULT '[]'::jsonb,
  video_duration INTEGER,
  video_size NUMERIC,
  return_timestamp TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Multi-Signal AI Audits & Seller Decisions
CREATE TABLE IF NOT EXISTS public.audits (
  order_id TEXT PRIMARY KEY REFERENCES public.orders(order_id) ON DELETE CASCADE,
  verdict TEXT NOT NULL,
  confidence INTEGER NOT NULL,
  signals JSONB NOT NULL DEFAULT '[]'::jsonb,
  visual_differences JSONB NOT NULL DEFAULT '[]'::jsonb,
  seller_explanation TEXT NOT NULL,
  recommended_action TEXT NOT NULL,
  seller_decision TEXT,
  claim_filed BOOLEAN NOT NULL DEFAULT false,
  marketplace TEXT,
  evidence_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Generated Marketplace Claim Kits
CREATE TABLE IF NOT EXISTS public.claims (
  id BIGSERIAL PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES public.orders(order_id) ON DELETE CASCADE,
  marketplace TEXT NOT NULL,
  reason_code TEXT NOT NULL,
  claim_text TEXT NOT NULL,
  evidence_checklist JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Barcode Product Lookup Cache
CREATE TABLE IF NOT EXISTS public.barcode_cache (
  barcode TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  sku_name TEXT,
  brand TEXT,
  category TEXT,
  estimated_weight_grams INTEGER,
  estimated_price_inr INTEGER,
  description TEXT,
  image_url TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Grant table & sequence permissions to Supabase service_role (required for sb_secret_ keys)
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
