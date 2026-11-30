import PDFDocument from "pdfkit";
import { join } from "node:path";
import { dataBR } from "@/lib/datas";
import type { Cobranca } from "@/server/domain/financeiro";

export async function pdfRecibo(c: Cobranca) {
  const p = c.pagamento!;
  const reais = (n: number) => (n / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const doc = new PDFDocument({ size: "A4", margin: 50, font: join(process.cwd(), "public", "fonts", "Barlow-400.ttf") });
  const chunks: Buffer[] = [];
  const arquivo = new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("error", reject);
    doc.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
  });
  doc
    .fillColor("#0B3A8F")
    .fontSize(22)
    .text("VetCare · Recibo de pagamento")
    .moveDown()
    .fontSize(13)
    .text(`Recibo / atendimento nº ${c.id} · ${dataBR(c.data)}`)
    .text(`Animal: ${c.animal} · Tutor: ${c.tutor}`)
    .moveDown()
    .text(`Consulta: ${reais(c.tarifa!)}`);
  for (const i of c.itens) doc.text(`${i.descricao}: ${reais(i.valorCentavos!)}`);
  doc
    .moveDown()
    .text(`Total recebido: ${reais(p.valor)} · ${p.forma}`)
    .text(`Data do recebimento: ${dataBR(p.data)}`)
    .text(`Registrado por: ${p.responsavel}`);
  doc.end();
  return arquivo;
}
