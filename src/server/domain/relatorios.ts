export const TIPOS_RELATORIO = {
  atendimentos: "Atendimentos",
  animais: "Animais cadastrados",
  consultas: "Consultas",
  financeiro: "Financeiro",
};
export type TipoRelatorio = keyof typeof TIPOS_RELATORIO;
export type FiltrosRelatorio = {
  tipo: TipoRelatorio;
  de: string;
  ate: string;
  veterinario: number | null;
  especie: string | null;
};
export type ResultadoRelatorio = {
  filtros: FiltrosRelatorio;
  profissional: string | null;
  colunas: string[];
  linhas: string[][];
  total: string[];
  notas: string[];
};
export type HistoricoRelatorio = { id: number; quando: string; autor: string; filtros: FiltrosRelatorio; formato: string | null };
