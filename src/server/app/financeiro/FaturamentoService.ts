import { FORMAS, type FinanceiroRepository, type Forma } from "@/server/domain/financeiro";
import type { Sessao } from "@/server/domain/modelos";
import type { AuditoriaRepository, Relogio, TransacaoRepository } from "@/server/domain/repositorios";
import { ErroDeConflito, ErroDeValidacao, ErroNaoEncontrado } from "@/server/domain/erros";
import type { RBACManager } from "../auth/RBACManager";

function centavos(valor: unknown) {
  if (typeof valor !== "number" || !Number.isSafeInteger(valor) || valor < 0)
    throw new ErroDeValidacao("Informe um valor válido em centavos.");
  return valor;
}
export class FaturamentoService {
  constructor(
    private repo: FinanceiroRepository,
    private rbac: RBACManager,
    private tx: TransacaoRepository,
    private auditoria: AuditoriaRepository,
    private relogio: Relogio,
  ) {}
  private auditar(s: Sessao, acao: string) {
    this.auditoria.registrar(this.relogio.agora().instante.toISOString(), `${s.nome} (usuário ${s.usuarioId}) ${acao}`);
  }
  listar(s: Sessao) {
    this.rbac.exigir(s, "pagamentos", "ler");
    this.auditar(s, "consultou as cobranças");
    return { cobrancas: this.repo.listar(), tarifa: this.repo.tarifa() };
  }
  pendentes(s: Sessao) {
    this.rbac.exigir(s, "pagamentos", "ler");
    return this.repo.pendentes();
  }
  configurar(s: Sessao, valor: unknown) {
    this.rbac.exigir(s, "dashboard", "escrever");
    this.tx.executar(() => {
      this.repo.definirTarifa(centavos(valor));
      this.auditar(s, `configurou a tarifa de consulta em ${valor} centavos`);
    });
  }
  private existente(id: number) {
    const c = this.repo.obter(id);
    if (!c) throw new ErroNaoEncontrado("Cobrança não encontrada.");
    return c;
  }
  complementar(s: Sessao, id: number, valores: unknown) {
    this.rbac.exigir(s, "pagamentos", "escrever");
    return this.tx.executar(() => {
      const c = this.existente(id);
      if (c.pagamento) throw new ErroDeConflito("Cobrança já paga.");
      if (!Array.isArray(valores) || !valores.length) throw new ErroDeValidacao("Informe os valores ausentes.");
      for (const item of valores) {
        if (!item || !Number.isSafeInteger(item.indice) || !c.itens[item.indice]) throw new ErroDeValidacao("Item inválido.");
        if (c.itens[item.indice].valorCentavos !== null) throw new ErroDeConflito("O item já tem valor registrado.");
        c.itens[item.indice].valorCentavos = centavos(item.valor);
      }
      this.repo.complementar(id, c.itens);
      this.auditar(s, `completou valores da cobrança ${id}`);
      return this.existente(id);
    });
  }
  pagar(s: Sessao, id: number, entrada: Record<string, unknown>) {
    this.rbac.exigir(s, "pagamentos", "escrever");
    return this.tx.executar(() => {
      const c = this.existente(id);
      if (c.pagamento || c.total === null) throw new ErroDeConflito("Cobrança já paga ou com precificação pendente.");
      if (!FORMAS.includes(entrada.forma as Forma) || entrada.confirmado !== true)
        throw new ErroDeValidacao("Selecione a forma e confirme o recebimento.");
      if (centavos(entrada.valor) !== c.total) throw new ErroDeConflito("O valor confirmado difere do total da cobrança.");
      const agora = this.relogio.agora();
      this.repo.receber(id, {
        valor: c.total,
        forma: entrada.forma as Forma,
        data: agora.data,
        instante: agora.instante.toISOString(),
        usuarioId: s.usuarioId,
        responsavel: s.nome,
      });
      this.auditar(s, `registrou recebimento de ${c.total} centavos na cobrança ${id} por ${entrada.forma}`);
      return this.existente(id);
    });
  }
  recibo(s: Sessao, id: number) {
    this.rbac.exigir(s, "pagamentos", "ler");
    const c = this.existente(id);
    if (!c.pagamento) throw new ErroDeConflito("Recibo disponível após o pagamento.");
    this.auditar(s, `consultou o recibo ${id}`);
    return c;
  }
}
