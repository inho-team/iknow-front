import type { NextRequest } from 'next/server';
import { forward } from '../../../../features/workflows/server';

export function POST(request: NextRequest) {
  return forward(request, 'report-jobs');
}
