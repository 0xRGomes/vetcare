import { consultasSobrepostas, horariosDaJornada } from "@/lib/horarios";
import type { Consulta, Profissional } from "../tipos";

export function gradeDiaria(profissionais: Profissional[], consultas: Consulta[], data: string) {
  const horas = new Set<string>();
  const colunas = profissionais.map((profissional) => {
    const doProfissional = consultas.filter((consulta) => consulta.profissionalId === profissional.id && consulta.data === data);
    const consultasPorHora = new Map<string, Consulta[]>();
    for (const consulta of doProfissional) {
      const noHorario = consultasPorHora.get(consulta.hora) ?? [];
      noHorario.push(consulta);
      consultasPorHora.set(consulta.hora, noHorario);
      horas.add(consulta.hora);
    }
    const ativos = doProfissional.filter((consulta) => consulta.status !== "Cancelada");
    const horarios = new Map(horariosDaJornada(profissional, data).map((hora) => {
      horas.add(hora);
      return [hora, ativos.some((consulta) => consultasSobrepostas(consulta.hora, hora)) ? "ocupado" : "livre"] as const;
    }));
    return { profissional, consultasPorHora, horarios };
  });
  return { horas: [...horas].sort(), colunas };
}
