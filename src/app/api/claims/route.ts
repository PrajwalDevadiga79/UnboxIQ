import { NextRequest, NextResponse } from 'next/server';
import { listClaimsFromDb, saveClaimInDb, updateAuditDecisionInDb } from '@/lib/db';
import type { Marketplace } from '@/types';

export async function GET() {
  try {
    const claims = await listClaimsFromDb();
    return NextResponse.json({ claims });
  } catch (error) {
    console.error('GET /api/claims error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load submitted claims' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body: {
      orderId: string;
      marketplace: Marketplace;
      reasonCode: string;
      portalTicketId?: string;
      claimText: string;
      evidenceChecklist: { item: string; met: boolean }[];
    } = await request.json();

    if (!body.orderId || !body.marketplace || !body.claimText?.trim()) {
      return NextResponse.json(
        { error: 'Missing required fields: orderId, marketplace, claimText' },
        { status: 400 }
      );
    }

    const ticket = body.portalTicketId?.trim();
    const reasonWithRef = ticket
      ? `${body.reasonCode} [Portal Ref: ${ticket}]`
      : body.reasonCode;

    const claim = await saveClaimInDb({
      orderId: body.orderId,
      marketplace: body.marketplace,
      reasonCode: reasonWithRef,
      claimText: body.claimText.trim(),
      evidenceChecklist: Array.isArray(body.evidenceChecklist) ? body.evidenceChecklist : [],
    });

    await updateAuditDecisionInDb(body.orderId, {
      sellerDecision: 'approve-claim',
      claimFiled: true,
      marketplace: body.marketplace,
    });

    return NextResponse.json({ saved: true, claim });
  } catch (error) {
    console.error('POST /api/claims error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to save claim kit' },
      { status: 500 }
    );
  }
}
