import type { NextRequest } from "next/server";
import { rotaAutenticada } from "@/server/http/api";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/financeiro/cobrancas/[id]/recibo">) {
  const id = Number((await ctx.params).id);
  return rotaAutenticada(
    req,
    async ({ sessao, s }) =>
      new Response(await s.recibo(sessao, id), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="recibo-${id}.pdf"`,
          "Cache-Control": "private, no-store",
        },
      }),
  );
}
