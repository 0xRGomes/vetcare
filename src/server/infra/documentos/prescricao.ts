import PDFDocument from "pdfkit";
import { join } from "node:path";
import type { Atendimento } from "@/server/domain/clinica";

export async function pdfPrescricao(a: Atendimento): Promise<Uint8Array<ArrayBuffer>> {
  const fonte = join(process.cwd(), "public", "fonts", "Barlow-400.ttf");
  const pdf = new PDFDocument({ size: "A4", margin: 50, font: fonte, info: { Title: "Prescrição veterinária" } });
  const partes: Buffer[] = [];
  const resultado = new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
    pdf.on("data", (parte) => partes.push(parte));
    pdf.on("error", reject);
    pdf.on("end", () => resolve(new Uint8Array(Buffer.concat(partes))));
  });
  pdf.fillColor("#0B3A8F").fontSize(23).text("VetCare · Prescrição veterinária");
  pdf
    .moveDown()
    .fillColor("#1E2B4A")
    .fontSize(13)
    .text(`Paciente: ${a.paciente}   ·   Tutor: ${a.tutor}`)
    .text(`Veterinário: ${a.veterinario}   ·   CRMV: ${a.crmv}`)
    .text(
      `Atendimento ${a.consultaId}   ·   Emissão: ${new Date(a.finalizadoEm!).toLocaleDateString("pt-BR", { timeZone: process.env.VETCARE_TZ || "America/Bahia" })}`,
    );
  for (const [i, m] of a.registro.medicamentos.entries()) {
    pdf
      .moveDown()
      .fontSize(15)
      .text(`${i + 1}. ${m.nome}`)
      .fontSize(12)
      .text(`Dosagem: ${m.dose}`)
      .text(`Frequência: ${m.frequencia}`)
      .text(`Duração: ${m.duracao}`);
  }
  pdf.end();
  return resultado;
}
