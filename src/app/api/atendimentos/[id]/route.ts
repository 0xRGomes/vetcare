import type { NextRequest } from "next/server";
import { rotaAutenticada, corpoJson } from "@/server/http/api";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/atendimentos/[id]">) {
  const id = Number((await ctx.params).id);
  return rotaAutenticada(req, ({ sessao, s }) => s.clinica.ficha(sessao, id));
}

export async function POST(req: NextRequest, ctx: RouteContext<"/api/atendimentos/[id]">) {
  const id = Number((await ctx.params).id);
  return rotaAutenticada(req, ({ sessao, s }) => s.clinica.iniciar(sessao, id), { status: 201 });
}

export async function PUT(req: NextRequest, ctx: RouteContext<"/api/atendimentos/[id]">) {
  const id = Number((await ctx.params).id);
  return rotaAutenticada(req, async ({ sessao, s }) => s.clinica.salvar(sessao, id, await corpoJson(req)));
}
