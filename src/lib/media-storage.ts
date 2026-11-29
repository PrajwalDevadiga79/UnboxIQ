import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const UPLOADS_ROOT = path.join(process.cwd(), 'data', 'uploads');
export const SUPABASE_BUCKET = 'unboxiq-evidence';

export function getNormalizedSupabaseUrl(): string {
  const raw = (process.env.SUPABASE_URL || '').trim().replace(/^["']|["']$/g, '');
  return raw.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    getNormalizedSupabaseUrl() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

export function getSupabaseAdmin() {
  const url = getNormalizedSupabaseUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim().replace(/^["']|["']$/g, '');
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

function sanitizeSegment(str: string): string {
  return str.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function mimeToExt(mime: string): string {
  if (mime.includes('png')) return 'png';
  if (mime.includes('webp')) return 'webp';
  if (mime.includes('svg')) return 'svg';
  return 'jpg';
}

export async function persistMediaAsset(
  orderId: string,
  label: string,
  input: string
): Promise<{ url: string; sha256: string }> {
  if (!input) return { url: '', sha256: '' };

  if (
    input.startsWith('/api/media/') ||
    input.startsWith('http://') ||
    input.startsWith('https://')
  ) {
    return { url: input, sha256: '' };
  }

  if (input.startsWith('data:image/svg+xml')) {
    const sha256 = createHash('sha256').update(input).digest('hex');
    return { url: input, sha256 };
  }

  const match = input.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    return { url: input, sha256: '' };
  }

  const mime = match[1];
  const buffer = Buffer.from(match[2], 'base64');
  const sha256 = createHash('sha256').update(buffer).digest('hex');
  const shortHash = sha256.slice(0, 10);
  const safeOrder = sanitizeSegment(orderId);
  const safeLabel = sanitizeSegment(label);
  const filename = `${safeLabel}-${shortHash}.${mimeToExt(mime)}`;

  const supabase = getSupabaseAdmin();
  if (supabase) {
    const objectPath = `${safeOrder}/${filename}`;
    const { error } = await supabase.storage
      .from(SUPABASE_BUCKET)
      .upload(objectPath, buffer, { contentType: mime, upsert: true });

    if (!error) {
      return {
        url: `/api/media/sb/${objectPath}`,
        sha256,
      };
    } else {
      console.warn('Supabase storage upload failed, falling back to local disk:', error.message);
    }
  }

  const orderDir = path.join(UPLOADS_ROOT, safeOrder);
  fs.mkdirSync(orderDir, { recursive: true });
  const filePath = path.join(orderDir, filename);
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, buffer);
  }

  return {
    url: `/api/media/${safeOrder}/${filename}`,
    sha256,
  };
}

export async function resolveMediaToInlineData(
  src: string
): Promise<{ mime: string; data: string }> {
  if (src.startsWith('data:')) {
    const match = src.match(/^data:([^;]+);base64,(.+)$/);
    if (match) return { mime: match[1], data: match[2] };
  }

  // Private Supabase bucket proxy path: /api/media/sb/<orderId>/<filename>
  if (src.startsWith('/api/media/sb/')) {
    const objectPath = src.replace(/^\/api\/media\/sb\//, '');
    const ext = path.extname(objectPath).toLowerCase();
    const mime =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';

    const supabase = getSupabaseAdmin();
    if (supabase) {
      const { data, error } = await supabase.storage
        .from(SUPABASE_BUCKET)
        .download(objectPath);
      if (!error && data) {
        const buf = Buffer.from(await data.arrayBuffer());
        return { mime, data: buf.toString('base64') };
      }
    }
  }

  // Local disk path: /api/media/<orderId>/<filename>
  if (src.startsWith('/api/media/')) {
    const rel = src.replace(/^\/api\/media\//, '');
    const parts = rel.split('/').map(sanitizeSegment);
    if (parts.length === 2) {
      const ext = path.extname(rel).toLowerCase();
      const mime =
        ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      const diskPath = path.join(UPLOADS_ROOT, parts[0], path.basename(rel));
      if (fs.existsSync(diskPath)) {
        const buf = fs.readFileSync(diskPath);
        return { mime, data: buf.toString('base64') };
      }
    }
  }

  if (src.startsWith('http://') || src.startsWith('https://')) {
    const res = await fetch(src, { signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      const mime = res.headers.get('content-type') || 'image/jpeg';
      const buf = Buffer.from(await res.arrayBuffer());
      return { mime, data: buf.toString('base64') };
    }
  }

  return { mime: 'image/jpeg', data: src };
}
