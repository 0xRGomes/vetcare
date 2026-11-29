import type { NextRequest } from "next/server";
import { rotaAutenticada } from "@/server/http/api";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/consultas/[id]/check-in">) {
  const { id } = await ctx.params;
  return rotaAutenticada(req, ({ sessao, s }) => s.agendamento.fazerCheckIn(sessao, Number(id)));
}
