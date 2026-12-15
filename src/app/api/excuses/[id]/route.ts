import { NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/mongodb';
import { ExcuseLogModel } from '@/models/ExcuseLog';
import { AuditLogModel } from '@/models/AuditLog';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const { status, feedback, approverId, approverName, actorRole } = body;

    await connectToDatabase();

    const excuse = await ExcuseLogModel.findOne({ id });
    if (!excuse) {
      return NextResponse.json({ error: 'Exception log not found' }, { status: 404 });
    }

    if (excuse.status !== 'PENDING' || !['APPROVED', 'REJECTED'].includes(status)) {
      return NextResponse.json({ error: 'Invalid exception status transition' }, { status: 409 });
    }

    const updatedExcuse = await ExcuseLogModel.findOneAndUpdate(
      { id, status: 'PENDING' },
      {
        $set: {
          status,
          tlFeedback: feedback || excuse.tlFeedback,
          tlApproverId: approverId,
          tlApproverName: approverName,
          reviewedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      },
      { new: true, runValidators: true }
    );

    if (!updatedExcuse) return NextResponse.json({ error: 'Exception was already reviewed' }, { status: 409 });

    // Append Audit Trail
    await AuditLogModel.create({
      id: `aud-${crypto.randomUUID()}`,
      actorId: approverId || 'TL-1002',
      actorName: approverName || 'David Kim (Team Leader)',
      actorRole: actorRole || 'TEAM_LEADER',
      action: `EXCUSE_${status}`,
      entity: 'ExcuseLog',
      entityId: id,
      details: { status, feedback },
      ipAddress: '127.0.0.1',
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json(updatedExcuse);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update excuse status' },
      { status: 500 }
    );
  }
}
