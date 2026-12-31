import type { NextRequest } from 'next/server';
import { forward } from '../../../../../features/workflows/server';

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return forward(request, 'report-jobs', (await context.params).id);
}
