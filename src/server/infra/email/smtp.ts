import nodemailer from "nodemailer";
import type { Email } from "@/server/app/auth/Email";

export const smtp: Email = {
  async enviar(destino, assunto, texto) {
    const host = process.env.SMTP_HOST || "127.0.0.1";
    if (!["127.0.0.1", "::1"].includes(host)) throw new Error("SMTP deve usar loopback.");
    const transporte = nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT || 1025),
      secure: false,
      ignoreTLS: true,
      connectionTimeout: 3000,
      socketTimeout: 5000,
    });
    await transporte.sendMail({
      from: process.env.SMTP_FROM || "vetcare@localhost.test",
      to: { name: "", address: destino },
      subject: assunto,
      text: texto,
    });
  },
};
