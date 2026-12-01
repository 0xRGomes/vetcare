import type { NextRequest } from "next/server";
import { corpoJson, rotaAutenticada } from "@/server/http/api";
import { ErroDeValidacao } from "@/server/domain/erros";
import { csvRelatorio, pdfRelatorio } from "@/server/infra/documentos/relatorio";

export function POST(req: NextRequest) {
  return rotaAutenticada(req, async ({ s, sessao }) => {
    s.rbac.exigir(sessao, "relatorios", "escrever");
    const { id, formato } = await corpoJson(req);
    if (formato !== "PDF" && formato !== "CSV") throw new ErroDeValidacao("Formato de exportação inválido.");
    const r = s.relatorios.obter(sessao, id);
    const arquivo = formato === "PDF" ? await pdfRelatorio(r) : csvRelatorio(r);
    s.relatorios.exportado(sessao, id as number, formato);
    return new Response(arquivo, {
      headers: {
        "Content-Type": formato === "PDF" ? "application/pdf" : "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="vetcare-${r.filtros.tipo}-${r.filtros.de}-${r.filtros.ate}.${formato.toLowerCase()}"`,
        "Cache-Control": "no-store",
      },
    });
  });
}
