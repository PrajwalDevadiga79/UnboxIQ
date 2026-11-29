import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin, SUPABASE_BUCKET } from '@/lib/media-storage';

const UPLOADS_ROOT = path.join(process.cwd(), 'data', 'uploads');

function getContentType(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.svg') return 'image/svg+xml';
  return 'image/jpeg';
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
) {
  const { slug } = await context.params;
  if (!slug || slug.length < 2) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  if (slug[0] === 'sb' && slug.length === 3) {
    const orderDir = slug[1].replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = path.basename(slug[2]);
    const objectPath = `${orderDir}/${filename}`;

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
    }

    const { data, error } = await supabase.storage
      .from(SUPABASE_BUCKET)
      .download(objectPath);

    if (error || !data) {
      return NextResponse.json({ error: 'Media not found in bucket' }, { status: 404 });
    }

    const buffer = Buffer.from(await data.arrayBuffer());
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': getContentType(filename),
        'Cache-Control': 'private, max-age=3600',
      },
    });
  }

  if (slug.length === 2) {
    const orderDir = slug[0].replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = path.basename(slug[1]);
    const filePath = path.join(UPLOADS_ROOT, orderDir, filename);

    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'Media not found' }, { status: 404 });
    }

    const buffer = fs.readFileSync(filePath);
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': getContentType(filename),
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  }

  return NextResponse.json({ error: 'Not found' }, { status: 404 });
}
