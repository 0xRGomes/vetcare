import type { ConsultaDetalhada } from "./modelos";

export interface Medicamento {
  nome: string;
  dose: string;
  frequencia: string;
  duracao: string;
}

export interface Procedimento {
  descricao: string;
  valorCentavos: number | null;
}

export interface RegistroClinico {
  queixa: string;
  peso: number | null;
  temperatura: number | null;
  frequenciaCardiaca: number | null;
  observacoes: string;
  diagnostico: string;
  procedimentos: Procedimento[];
  medicamentos: Medicamento[];
}

export interface Atendimento {
  consultaId: number;
  versao: number;
  dataConsulta: string;
  iniciadoEm: string;
  finalizadoEm: string | null;
  paciente: string;
  tutor: string;
  veterinario: string;
  crmv: string;
  registro: RegistroClinico;
}

export interface Paciente {
  id: number;
  nome: string;
  especie: string;
  raca: string;
  nascimento: string;
  tutor: string;
  ativo: boolean;
}

export interface Vacina {
  nome: string;
  aplicacao: string;
  lote: string;
  proximaDose: string | null;
}

export interface Prontuario {
  paciente: Paciente;
  atendimentos: Atendimento[];
  vacinas: (Vacina & { id: number; veterinario: string })[];
  hoje: string;
}

export interface ClinicaRepository {
  paciente(id: number): Paciente | null;
  atendimento(id: number): Atendimento | null;
  historico(animalId: number): Atendimento[];
  vacinas(animalId: number): Prontuario["vacinas"];
  iniciar(consulta: ConsultaDetalhada, registro: RegistroClinico, instante: string): void;
  salvar(id: number, registro: RegistroClinico, finalizadoEm: string | null): void;
  vacinar(animalId: number, profissionalId: number, vacina: Vacina): void;
}
