import type { NextRequest } from "next/server";
import { rotaAutenticada } from "@/server/http/api";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/atendimentos/[id]/prescricao">) {
  const id = Number((await ctx.params).id);
  return rotaAutenticada(
    req,
    async ({ sessao, s }) =>
      new Response(await s.prescricoes.emitirPdf(sessao, id), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="prescricao-${id}.pdf"`,
          "Cache-Control": "private, no-store",
        },
      }),
  );
}
