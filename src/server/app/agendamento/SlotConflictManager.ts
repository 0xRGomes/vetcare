// Camada de Aplicação (app.agendamento) — horários de atendimento e conflitos (REQ 07).

import { diaDaSemana } from "@/lib/datas";
import { consultasSobrepostas, horariosDaJornada } from "@/lib/horarios";
import type { Profissional } from "@/server/domain/modelos";
import type { ConsultaRepository, Relogio } from "@/server/domain/repositorios";

export interface Horario {
  hora: string;
  /** O intervalo coincide com uma consulta do profissional ou do animal informado. */
  ocupado: boolean;
  /** O horário já passou (só ocorre na data de hoje). */
  passado: boolean;
}

export class SlotConflictManager {
  constructor(
    private readonly consultas: ConsultaRepository,
    private readonly relogio: Relogio,
  ) {}

  atendeNoDia(profissional: Profissional, data: string): boolean {
    return profissional.dias.includes(diaDaSemana(data));
  }

  horarios(profissional: Profissional, data: string, animalId?: number): Horario[] {
    if (!this.atendeNoDia(profissional, data)) return [];
    const ocupados = this.consultas.horariosOcupados(profissional.id, data);
    if (animalId !== undefined) ocupados.push(...this.consultas.horariosOcupadosDoAnimal(animalId, data));
    const agora = this.relogio.agora();
    return horariosDaJornada(profissional, data).map((hora) => ({
      hora,
      ocupado: ocupados.some((inicio) => consultasSobrepostas(hora, inicio)),
      passado: data < agora.data || (data === agora.data && hora <= agora.hora),
    }));
  }

  /** Motivo pelo qual o horário não pode ser usado, ou null se está livre. */
  impedimento(profissional: Profissional, data: string, hora: string, animalId: number): string | null {
    if (!this.atendeNoDia(profissional, data)) return `${profissional.nome} não atende nesta data.`;
    const horario = this.horarios(profissional, data, animalId).find((h) => h.hora === hora);
    if (!horario) return `${profissional.nome} atende das ${profissional.horaInicio} às ${profissional.horaFim}.`;
    if (horario.passado) return "Não é possível agendar em um horário que já passou.";
    if (horario.ocupado) return "Horário indisponível. Já existe uma consulta nesse intervalo para o veterinário ou o animal.";
    return null;
  }
}
