import { getServiceHealth } from '../../../../features/health/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { online, requestId } = await getServiceHealth();
  return Response.json(
    { online },
    {
      status: online ? 200 : 503,
      headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId }
    }
  );
}
