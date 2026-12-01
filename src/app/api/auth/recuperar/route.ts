import { after, type NextRequest } from "next/server";
import { servicos } from "@/server/app/container";
import { conferirOrigem, corpoJson, respostaDeErro } from "@/server/http/api";

export async function POST(req: NextRequest) {
  try {
    conferirOrigem(req);
    const dados = await corpoJson(req);
    after(() => servicos().recuperacao.solicitar(dados.email));
    return Response.json({ ok: true });
  } catch (e) {
    return respostaDeErro(e);
  }
}
