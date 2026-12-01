import type { NextRequest } from "next/server";
import { corpoJson, rotaAutenticada } from "@/server/http/api";

export function GET(req: NextRequest) {
  return rotaAutenticada(req, ({ s, sessao }) => s.notificacoes.painel(sessao));
}
export function PATCH(req: NextRequest) {
  return rotaAutenticada(req, async ({ s, sessao }) => {
    const { tipo, ativa } = await corpoJson(req);
    s.notificacoes.configurar(sessao, tipo, ativa);
  });
}
export function POST(req: NextRequest) {
  return rotaAutenticada(req, async ({ s, sessao }) => {
    const { id } = await corpoJson(req);
    s.notificacoes.reenviar(sessao, id);
  });
}
