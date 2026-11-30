import type { NextRequest } from "next/server";
import { rotaAutenticada, corpoJson } from "@/server/http/api";

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/financeiro/cobrancas/[id]">) {
  const id = Number((await ctx.params).id);
  return rotaAutenticada(req, async ({ sessao, s }) => s.faturamento.complementar(sessao, id, (await corpoJson(req)).itens));
}

export async function POST(req: NextRequest, ctx: RouteContext<"/api/financeiro/cobrancas/[id]">) {
  const id = Number((await ctx.params).id);
  return rotaAutenticada(req, async ({ sessao, s }) => s.faturamento.pagar(sessao, id, await corpoJson(req)));
}
