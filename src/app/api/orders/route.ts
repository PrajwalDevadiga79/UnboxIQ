import { NextRequest, NextResponse } from 'next/server';
import { listWorkspaceData, upsertOrderInDb } from '@/lib/db';
import type { Order } from '@/types';

export async function GET() {
  try {
    const data = await listWorkspaceData();
    return NextResponse.json(data);
  } catch (error) {
    console.error('GET /api/orders error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load orders from database' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const order: Order = await request.json();
    if (!order.orderId || !order.skuName) {
      return NextResponse.json(
        { error: 'Missing required fields: orderId, skuName' },
        { status: 400 }
      );
    }

    const saved = await upsertOrderInDb(order);
    return NextResponse.json({ order: saved });
  } catch (error) {
    console.error('POST /api/orders error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to save order to database' },
      { status: 500 }
    );
  }
}
