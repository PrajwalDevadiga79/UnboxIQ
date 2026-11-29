import { NextResponse } from 'next/server';
import { isGeminiConfigured, PRIMARY_MODEL, FALLBACK_MODEL } from '@/lib/gemini';
import { getDbBackend, ensureDatabaseSeeded } from '@/lib/db';
import { getSupabaseAdmin, SUPABASE_BUCKET } from '@/lib/media-storage';

export async function GET() {
  let dbConnected = false;
  let dbError: string | null = null;
  let storageReady = true;
  let storageError: string | null = null;

  try {
    await ensureDatabaseSeeded();
    dbConnected = true;
  } catch (err) {
    dbConnected = false;
    dbError = err instanceof Error ? err.message : 'Database connection error';
  }

  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { error } = await supabase.storage.from(SUPABASE_BUCKET).list('', { limit: 1 });
    if (error) {
      storageReady = false;
      storageError = error.message;
    }
  }

  return NextResponse.json({
    geminiConfigured: isGeminiConfigured(),
    primaryModel: PRIMARY_MODEL,
    fallbackModel: FALLBACK_MODEL,
    dbBackend: getDbBackend(),
    dbConnected,
    dbError,
    storageReady,
    storageError,
  });
}
