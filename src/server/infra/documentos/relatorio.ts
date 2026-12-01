import PDFDocument from "pdfkit";
import { join } from "node:path";
import { dataBR } from "@/lib/datas";
import { TIPOS_RELATORIO, type ResultadoRelatorio } from "@/server/domain/relatorios";

function cabecalho(r: ResultadoRelatorio) {
  const { tipo, de, ate, especie } = r.filtros;
  return [
    TIPOS_RELATORIO[tipo],
    `Período: ${dataBR(de)} a ${dataBR(ate)}`,
    `Espécie: ${especie ?? "Todas"}`,
    ...(tipo === "animais" ? [] : [`Veterinário: ${r.profissional ?? "Todos"}`]),
  ];
}

export function csvRelatorio(r: ResultadoRelatorio) {
  function campo(valor: string) {
    // Impede que nomes cadastrados sejam interpretados como fórmulas em planilhas.
    const seguro = /^[\s\uFEFF]*[=+@-]/.test(valor) && !/^-\d[\d.,]*%$/.test(valor) ? "'" + valor : valor;
    return '"' + seguro.replaceAll('"', '""') + '"';
  }
  const linhas = [...cabecalho(r).map((s) => [s]), [], r.colunas, ...r.linhas, r.total, [], ...r.notas.map((n) => [n])];
  return "\uFEFF" + linhas.map((l) => l.map(campo).join(";")).join("\r\n") + "\r\n";
}
export async function pdfRelatorio(r: ResultadoRelatorio) {
  const doc = new PDFDocument({
    size: "A4",
    layout: r.colunas.length > 5 ? "landscape" : "portrait",
    margin: 42,
    font: join(process.cwd(), "public", "fonts", "Barlow-400.ttf"),
  });
  const partes: Buffer[] = [];
  return new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
    doc.on("data", (parte) => partes.push(parte));
    doc.on("error", reject);
    doc.on("end", () => resolve(new Uint8Array(Buffer.concat(partes))));
    const [titulo, ...filtros] = cabecalho(r);
    doc
      .fillColor("#0B3A8F")
      .fontSize(22)
      .text("VetCare · " + titulo)
      .moveDown(0.5);
    doc.fillColor("#1E2B4A").fontSize(12).text(filtros.join("\n")).moveDown();
    if (!r.linhas.length) doc.text("Nenhum registro para os filtros selecionados.").moveDown();
    doc.table({ data: [r.colunas, ...r.linhas, r.total] });
    doc.moveDown().fontSize(10).text(r.notas.join("\n"));
    doc.end();
  });
}
