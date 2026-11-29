import { NextRequest, NextResponse } from 'next/server';
import type { AuditRequest } from '@/types';
import { runGeminiAudit } from '@/lib/audit-engine';
import { getDemoAuditResult } from '@/lib/demo-fallback';
import { upsertReturnInDb, upsertAuditInDb } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    const body: AuditRequest & { videoDuration?: number; videoSize?: number } =
      await request.json();

    if (!body.orderId || !body.dispatchImageBase64 || !body.returnImageBase64) {
      return NextResponse.json(
        { error: 'Missing required fields: orderId, dispatchImageBase64, returnImageBase64' },
        { status: 400 }
      );
    }

    if (body.demoMode) {
      const demoResult = getDemoAuditResult(body.orderId, body.lang || 'en');
      if (demoResult) {
        await new Promise((resolve) => setTimeout(resolve, 700));
        return NextResponse.json(demoResult);
      }
      return NextResponse.json(
        {
          error: `No pre-computed demo data for ${body.orderId}. Switch to Live AI mode to analyze custom inputs.`,
        },
        { status: 400 }
      );
    }

    const result = await runGeminiAudit(body);

    const { record: savedReturn, evidenceHash } = await upsertReturnInDb({
      orderId: body.orderId,
      returnAwbId: body.returnAwbId || `RET-${body.orderId}`,
      sealedReturnWeight: Number(body.returnWeight),
      returnImageBase64: body.returnImageBase64,
      keyframes: body.keyframes || [body.returnImageBase64],
      videoDuration: body.videoDuration,
      videoSize: body.videoSize,
      returnTimestamp: new Date().toISOString(),
    });
    const savedAudit = await upsertAuditInDb(result, evidenceHash);

    return NextResponse.json({
      ...savedAudit,
      _savedReturn: savedReturn,
    });
  } catch (error) {
    console.error('Audit API error:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
