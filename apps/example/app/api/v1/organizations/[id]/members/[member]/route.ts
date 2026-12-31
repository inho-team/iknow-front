import type { NextRequest } from 'next/server';
import { forward } from '../../../../../../../features/workflows/server';

export async function PUT(request: NextRequest, context: { params: Promise<{ id: string; member: string }> }) {
  const { id, member } = await context.params;
  return forward(request, 'organizations', id, { member });
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string; member: string }> }) {
  const { id, member } = await context.params;
  return forward(request, 'organizations', id, { member });
}
