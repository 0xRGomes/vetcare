import type { NextRequest } from "next/server";
import { rotaAutenticada, corpoJson } from "@/server/http/api";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/prontuarios/[id]/vacinas">) {
  const id = Number((await ctx.params).id);
  return rotaAutenticada(req, async ({ sessao, s }) => s.vacinas.vacinar(sessao, id, await corpoJson(req)), { status: 201 });
}
