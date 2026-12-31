import { proxy } from '../../../../../features/approvals/server';
async function handle(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  return proxy((await ctx.params).path.join('/'), new URL(req.url).searchParams, req);
}
export { handle as GET, handle as POST, handle as PATCH };
