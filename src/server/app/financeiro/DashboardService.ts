import { inicioDaSemana, somarDias } from "@/lib/datas";
import { FORMAS, type FinanceiroRepository } from "@/server/domain/financeiro";
import { ErroDeValidacao } from "@/server/domain/erros";
import type { Sessao } from "@/server/domain/modelos";
import type { Relogio } from "@/server/domain/repositorios";
import type { RBACManager } from "../auth/RBACManager";

export class DashboardService {
  constructor(
    private repo: FinanceiroRepository,
    private rbac: RBACManager,
    private relogio: Relogio,
  ) {}
  consultar(s: Sessao, periodo: string) {
    this.rbac.exigir(s, "dashboard", "ler");
    if (!["Hoje", "Semana", "Mês"].includes(periodo)) throw new ErroDeValidacao("Período inválido.");
    const hoje = this.relogio.agora().data;
    const inicio = periodo === "Semana" ? inicioDaSemana(hoje) : periodo === "Mês" ? hoje.slice(0, 8) + "01" : hoje;
    const dias = new Map<string, number>();
    for (let d = inicio; d <= hoje; d = somarDias(d, 1)) dias.set(d, 0);
    const formas = FORMAS.map((forma) => ({ forma, valor: 0 }));
    let recebido = 0,
      aReceber = 0,
      atendimentos = 0,
      semPreco = 0,
      pagamentos = 0;
    const cobrancas = this.repo.listar().filter((c) => {
      const atendido = dias.has(c.data);
      if (atendido) {
        atendimentos++;
        if (!c.pagamento && c.total === null) semPreco++;
        else if (!c.pagamento) aReceber += c.total!;
      }
      const p = c.pagamento;
      if (p && dias.has(p.data)) {
        recebido += p.valor;
        pagamentos++;
        dias.set(p.data, dias.get(p.data)! + p.valor);
        formas.find((f) => f.forma === p.forma)!.valor += p.valor;
        return true;
      }
      return atendido;
    });
    if (!Number.isSafeInteger(recebido) || !Number.isSafeInteger(aReceber))
      throw new ErroDeValidacao("Total do período excede o limite em centavos.");
    return {
      inicio,
      hoje,
      recebido,
      aReceber,
      atendimentos,
      semPreco,
      ticket: pagamentos ? Math.round(recebido / pagamentos) : null,
      receita: Array.from(dias, ([data, valor]) => ({ data, valor })),
      formas,
      cobrancas,
    };
  }
}
