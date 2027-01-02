import { NextResponse } from 'next/server';
import {
  resolveRequestAppUrl,
  verifyAndProcessPaystackPayment,
} from '@/lib/paystack-verify';

export async function POST(req: Request) {
  try {
    const { reference } = await req.json();
    const appUrl = resolveRequestAppUrl(req);
    const result = await verifyAndProcessPaystackPayment(reference, appUrl);
    return NextResponse.json(result.body, { status: result.httpStatus });
  } catch (error: any) {
    console.error('Payment verification error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
