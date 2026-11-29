import { NextRequest, NextResponse } from 'next/server';
import { updateAuditDecisionInDb } from '@/lib/db';
import type { Marketplace, SellerDecision } from '@/types';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  try {
    const { orderId } = await context.params;
    const body: {
      sellerDecision?: SellerDecision;
      claimFiled?: boolean;
      marketplace?: Marketplace;
    } = await request.json();

    const updated = await updateAuditDecisionInDb(orderId, body);
    if (!updated) {
      return NextResponse.json({ error: `Audit not found for ${orderId}` }, { status: 404 });
    }

    return NextResponse.json({ audit: updated });
  } catch (error) {
    console.error('PATCH /api/audits error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update audit' },
      { status: 500 }
    );
  }
}
