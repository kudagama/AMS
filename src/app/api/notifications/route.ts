import { NextResponse } from 'next/server';
import { connectToDatabase, isDatabaseConnected } from '@/lib/mongodb';
import { AppNotificationModel } from '@/models/AppNotification';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');

    const isConnected = await isDatabaseConnected();
    if (!isConnected) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });

    await connectToDatabase();
    const query: Record<string, unknown> = {};
    if (userId) query.userId = userId;

    const notifications = await AppNotificationModel.find(query).sort({ createdAt: -1 }).lean();

    return NextResponse.json(notifications);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch notifications' },
      { status: 500 }
    );
  }
}

export async function PATCH() {
  return NextResponse.json({ error: 'Notification updates require authenticated user scope' }, { status: 403 });
}
