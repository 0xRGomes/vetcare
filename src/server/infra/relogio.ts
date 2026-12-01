// Camada de Infraestrutura — relógio no fuso horário da clínica.

import type { Relogio } from "@/server/domain/repositorios";

export const fusoDaClinica = process.env.VETCARE_TZ || "America/Bahia";

const formatador = new Intl.DateTimeFormat("en-CA", {
  timeZone: fusoDaClinica,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function horarioDaClinica(instante: Date) {
  const p = Object.fromEntries(formatador.formatToParts(instante).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export const relogioDoSistema: Relogio = {
  agora() {
    const instante = new Date();
    const [data, hora] = horarioDaClinica(instante).split("T");
    return { data, hora, instante };
  },
};
