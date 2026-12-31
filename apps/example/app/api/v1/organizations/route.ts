import type { NextRequest } from 'next/server';
import { forward } from '../../../../features/workflows/server';

export function POST(request: NextRequest) {
  return forward(request, 'organizations');
}

export function GET(request: NextRequest) {
  return forward(request, 'organizations');
}
