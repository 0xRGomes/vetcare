import type { NextRequest } from "next/server";
import { rotaAutenticada } from "@/server/http/api";

export async function GET(req: NextRequest) {
  return rotaAutenticada(req, async ({ sessao, s }) => s.faturamento.listar(sessao));
}
