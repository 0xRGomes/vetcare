import type { NextRequest } from "next/server";
import { rotaAutenticada, corpoJson } from "@/server/http/api";

export async function PUT(req: NextRequest) {
  return rotaAutenticada(req, async ({ sessao, s }) => s.faturamento.configurar(sessao, (await corpoJson(req)).valor));
}
