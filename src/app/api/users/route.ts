import { NextResponse } from 'next/server';
import { connectToDatabase, isDatabaseConnected } from '@/lib/mongodb';
import { UserModel } from '@/models/User';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const role = searchParams.get('role');
    const group = searchParams.get('group');

    const isConnected = await isDatabaseConnected();
    if (!isConnected) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });

    await connectToDatabase();
    const query: Record<string, unknown> = {};
    if (role) query.role = role;
    if (group) query.shiftGroup = { $regex: group, $options: 'i' };

    const users = await UserModel.find(query).lean();

    return NextResponse.json(users);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch users' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    await connectToDatabase();

    const newUser = await UserModel.create({
      id: body.id || `u-${crypto.randomUUID()}`,
      agentId: body.agentId,
      name: body.name,
      email: body.email,
      role: body.role || 'AGENT',
      department: body.department || 'Tier 2 Technical Support',
      shiftGroup: body.shiftGroup || 'CO_1',
      avatarUrl: body.avatarUrl,
      isActive: true,
      currentShiftStatus: body.currentShiftStatus || 'OFF_SHIFT',
    });

    return NextResponse.json(newUser, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to create user' },
      { status: 500 }
    );
  }
}
