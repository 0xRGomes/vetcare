import type { NextRequest } from "next/server";
import { servicos } from "@/server/app/container";
import { conferirOrigem, corpoJson, respostaDeErro } from "@/server/http/api";

export async function POST(req: NextRequest) {
  try {
    conferirOrigem(req);
    const { token, confirmar } = await corpoJson(req);
    const s = servicos().notificacoes;
    return Response.json(confirmar === true ? s.confirmar(token) : s.consultar(token), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return respostaDeErro(e);
  }
}
