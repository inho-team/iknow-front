import type { NextRequest } from 'next/server';
import { forward } from '../../../../../../features/workflows/server';

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return forward(request, 'report-jobs', id, 'result');
}
