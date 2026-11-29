import { diaDaSemana, horaDeMinutos, minutos } from "@/lib/datas";
import { DURACAO_CONSULTA_MIN, type Profissional } from "@/server/domain/modelos";

export function horariosDaJornada(profissional: Profissional, data: string): string[] {
  if (!profissional.ativo || !profissional.dias.includes(diaDaSemana(data))) return [];
  const horarios: string[] = [];
  for (let inicio = minutos(profissional.horaInicio); inicio + DURACAO_CONSULTA_MIN <= minutos(profissional.horaFim); inicio += DURACAO_CONSULTA_MIN) {
    horarios.push(horaDeMinutos(inicio));
  }
  return horarios;
}

export function consultasSobrepostas(primeira: string, segunda: string): boolean {
  return Math.abs(minutos(primeira) - minutos(segunda)) < DURACAO_CONSULTA_MIN;
}
