import type { NextRequest } from "next/server";
import { rotaAutenticada } from "@/server/http/api";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/prontuarios/[id]">) {
  const id = Number((await ctx.params).id);
  return rotaAutenticada(req, ({ sessao, s }) => s.clinica.prontuario(sessao, id));
}
