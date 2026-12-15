import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json({ error: 'Public database seeding is disabled' }, { status: 403 });
}

export async function GET() {
  return NextResponse.json({ error: 'Method not allowed' }, { status: 405 });
}
