import { NextResponse } from 'next/server';
import { connectToDatabase, isDatabaseConnected } from '@/lib/mongodb';
import { AuditLogModel } from '@/models/AuditLog';

export async function GET() {
  try {
    const isConnected = await isDatabaseConnected();
    if (!isConnected) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });

    await connectToDatabase();
    const logs = await AuditLogModel.find({}).sort({ createdAt: -1 }).lean();

    return NextResponse.json(logs);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch audit logs' },
      { status: 500 }
    );
  }
}
