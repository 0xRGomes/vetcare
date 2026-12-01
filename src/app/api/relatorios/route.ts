import type { NextRequest } from "next/server";
import { corpoJson, rotaAutenticada } from "@/server/http/api";

export function GET(req: NextRequest) {
  return rotaAutenticada(req, ({ s, sessao }) => s.relatorios.painel(sessao));
}
export function POST(req: NextRequest) {
  return rotaAutenticada(req, async ({ s, sessao }) => s.relatorios.gerar(sessao, await corpoJson(req)), { status: 201 });
}
