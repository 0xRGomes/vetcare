export const FORMAS = ["Pix", "Cartão de crédito", "Cartão de débito", "Dinheiro"] as const;
export type Forma = (typeof FORMAS)[number];
export type Periodo = "Hoje" | "Semana" | "Mês";

export interface ItemFinanceiro {
  descricao: string;
  valorCentavos: number | null;
}
export interface Pagamento {
  valor: number;
  forma: Forma;
  data: string;
  instante: string;
  responsavel: string;
  usuarioId: number;
}
export interface Cobranca {
  id: number;
  animal: string;
  tutor: string;
  data: string;
  tarifa: number | null;
  itens: ItemFinanceiro[];
  total: number | null;
  pagamento: Pagamento | null;
}
export interface FinanceiroRepository {
  gerar(id: number): void;
  tarifa(): number | null;
  definirTarifa(valor: number): void;
  listar(): Cobranca[];
  obter(id: number): Cobranca | null;
  complementar(id: number, itens: ItemFinanceiro[]): void;
  receber(id: number, pagamento: Pagamento): void;
  pendentes(): number;
}
