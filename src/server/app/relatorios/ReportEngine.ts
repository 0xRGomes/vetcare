import { dataValida, dataBR, somarDias } from "@/lib/datas";
import { ErroDeValidacao, ErroNaoEncontrado } from "@/server/domain/erros";
import type { Cobranca } from "@/server/domain/financeiro";
import { ESPECIES, type Sessao } from "@/server/domain/modelos";
import {
  TIPOS_RELATORIO,
  type FiltrosRelatorio,
  type HistoricoRelatorio,
  type ResultadoRelatorio,
} from "@/server/domain/relatorios";
import type { Relogio } from "@/server/domain/repositorios";
import type { RBACManager } from "../auth/RBACManager";

export interface DadosRelatorios {
  profissionais(): { id: number; nome: string }[];
  atendimentos(f: FiltrosRelatorio): { id: number; nome: string; motivo: string; finalizado: string }[];
  consultas(f: FiltrosRelatorio, de: string, ate: string): { status: string; quantidade: number }[];
  animais(
    f: FiltrosRelatorio,
    hoje: string,
  ): { especie: string; ativo: number; cadastro: string | null; comPrevisao: number; atrasada: number }[];
  salvar(r: ResultadoRelatorio, autor: string, quando: string): number;
  obter(id: number): ResultadoRelatorio | null;
  recentes(): HistoricoRelatorio[];
  registrarExportacao(id: number, formato: "PDF" | "CSV"): void;
}

const numero = (valor: number) => valor.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const dinheiro = (valor: number) => (valor / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dias = (de: string, ate: string) => Math.round((Date.parse(ate) - Date.parse(de)) / 86400000) + 1;
const noPeriodo = (data: string, f: FiltrosRelatorio) => data >= f.de && data <= f.ate;

export class ReportEngine {
  constructor(
    private dados: DadosRelatorios,
    private rbac: RBACManager,
    private relogio: Relogio,
    private financeiro: (f: FiltrosRelatorio) => Cobranca[],
    private dataLocal: (instante: Date) => string,
  ) {}
  painel(sessao: Sessao) {
    this.rbac.exigir(sessao, "relatorios", "ler");
    return { profissionais: this.dados.profissionais(), recentes: this.dados.recentes(), hoje: this.relogio.agora().data };
  }
  gerar(sessao: Sessao, entrada: Record<string, unknown>) {
    this.rbac.exigir(sessao, "relatorios", "escrever");
    const { tipo, de, ate } = entrada;
    const especie = entrada.especie || null;
    const veterinario = tipo === "animais" ? null : entrada.veterinario || null;
    if (
      typeof tipo !== "string" ||
      !Object.hasOwn(TIPOS_RELATORIO, tipo) ||
      !dataValida(de) ||
      !dataValida(ate) ||
      de > ate ||
      de < "0002-01-01" ||
      dias(de, ate) > 3660
    )
      throw new ErroDeValidacao("Selecione um tipo e um período válido de até 3.660 dias.");
    if (especie !== null && !(ESPECIES as readonly unknown[]).includes(especie)) throw new ErroDeValidacao("Espécie inválida.");
    const profissional = veterinario === null ? null : this.dados.profissionais().find((p) => p.id === veterinario);
    if (veterinario !== null && !profissional) throw new ErroDeValidacao("Veterinário inválido.");
    const filtros = { tipo, de, ate, veterinario, especie } as FiltrosRelatorio;
    const hoje = this.relogio.agora();
    const dados =
      filtros.tipo === "atendimentos"
        ? this.atendimentos(filtros)
        : filtros.tipo === "animais"
          ? this.animais(filtros, hoje.data)
          : filtros.tipo === "consultas"
            ? this.consultas(filtros)
            : this.receitas(filtros);
    const resultado = { filtros, profissional: profissional?.nome ?? null, ...dados };
    return { id: this.dados.salvar(resultado, sessao.nome, hoje.instante.toISOString()), resultado };
  }
  obter(sessao: Sessao, id: unknown) {
    this.rbac.exigir(sessao, "relatorios", "ler");
    const relatorio = typeof id === "number" && Number.isSafeInteger(id) ? this.dados.obter(id) : null;
    if (!relatorio) throw new ErroNaoEncontrado("Relatório não encontrado.");
    return relatorio;
  }
  exportado(sessao: Sessao, id: number, formato: "PDF" | "CSV") {
    this.rbac.exigir(sessao, "relatorios", "escrever");
    this.dados.registrarExportacao(id, formato);
  }
  private atendimentos(f: FiltrosRelatorio) {
    const grupos = new Map<number, { nome: string; quantidade: number; retornos: number }>();
    for (const item of this.dados.atendimentos(f)) {
      if (!noPeriodo(this.dataLocal(new Date(item.finalizado)), f)) continue;
      const g = grupos.get(item.id) ?? { nome: item.nome, quantidade: 0, retornos: 0 };
      g.nome = item.nome;
      g.quantidade++;
      g.retornos += Number(item.motivo === "Retorno");
      grupos.set(item.id, g);
    }
    const linhas = [...grupos.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    const total = linhas.reduce((t, l) => ({ quantidade: t.quantidade + l.quantidade, retornos: t.retornos + l.retornos }), {
      quantidade: 0,
      retornos: 0,
    });
    const valores = (g: typeof total) => [numero(g.quantidade), numero(g.retornos), numero(g.quantidade / dias(f.de, f.ate))];
    return {
      colunas: ["Veterinário", "Finalizados", "Retornos", "Média por dia"],
      linhas: linhas.map((l) => [l.nome, ...valores(l)]),
      total: ["Total", ...valores(total)],
      notas: [
        "Período pela data de finalização no fuso da clínica. Média por dia corrido. Retorno é o motivo registrado na consulta.",
      ],
    };
  }
  private animais(f: FiltrosRelatorio, hoje: string) {
    const animais = this.dados.animais(f, hoje);
    const valores = (lista: typeof animais) => {
      const ativos = lista.filter((a) => a.ativo);
      return [
        lista.filter((a) => a.cadastro && noPeriodo(a.cadastro, f)).length,
        ativos.length,
        ativos.filter((a) => a.atrasada).length,
        ativos.filter((a) => a.comPrevisao && !a.atrasada).length,
        ativos.filter((a) => !a.comPrevisao).length,
        lista.filter((a) => !a.cadastro).length,
      ].map(numero);
    };
    return {
      colunas: [
        "Espécie",
        "Novos",
        "Ativos",
        "Dose vencida",
        "Sem dose vencida registrada",
        "Sem previsão registrada",
        "Sem data de cadastro",
      ],
      linhas: [...new Set(animais.map((a) => a.especie))].map((e) => [e, ...valores(animais.filter((a) => a.especie === e))]),
      total: ["Total", ...valores(animais)],
      notas: [
        `Ativos e previsões em ${dataBR(hoje)}. A avaliação considera a última aplicação de cada vacina e suas datas previstas. Cadastros legados sem data ficam fora de Novos.`,
      ],
    };
  }
  private consultas(f: FiltrosRelatorio) {
    const fimAnterior = somarDias(f.de, -1),
      inicioAnterior = somarDias(f.de, -dias(f.de, f.ate));
    const atual = this.dados.consultas(f, f.de, f.ate),
      anterior = this.dados.consultas(f, inicioAnterior, fimAnterior);
    const total = atual.reduce((s, r) => s + r.quantidade, 0),
      totalAnterior = anterior.reduce((s, r) => s + r.quantidade, 0);
    const variacao = (a: number, b: number) => (b ? numero((100 * (a - b)) / b) + "%" : "—");
    const linhas = [...new Set([...atual, ...anterior].map((r) => r.status))]
      .sort((a, b) => a.localeCompare(b, "pt-BR"))
      .map((status) => {
        const a = atual.find((r) => r.status === status)?.quantidade ?? 0,
          b = anterior.find((r) => r.status === status)?.quantidade ?? 0;
        return [status, numero(a), numero(total ? (100 * a) / total : 0) + "%", numero(b), variacao(a, b)];
      });
    return {
      colunas: ["Situação", "Quantidade", "Percentual", "Período anterior", "Variação"],
      linhas,
      total: [
        "Total de agendamentos",
        numero(total),
        total ? "100%" : "0%",
        numero(totalAnterior),
        variacao(total, totalAnterior),
      ],
      notas: [
        `Data programada da consulta. Comparação com ${dataBR(inicioAnterior)} a ${dataBR(fimAnterior)}. Variação percentual sobre a contagem anterior.`,
      ],
    };
  }
  private receitas(f: FiltrosRelatorio) {
    const grupos = new Map<string, { nome: string; quantidade: number; valor: number }>();
    const cobrancas = this.financeiro(f);
    function somar(chave: string, nome: string, valor: number) {
      const grupo = grupos.get(chave) ?? { nome, quantidade: 0, valor: 0 };
      grupo.valor += valor;
      grupo.quantidade++;
      grupos.set(chave, grupo);
    }
    let recebido = 0;
    for (const c of cobrancas) {
      recebido += c.pagamento!.valor;
      somar("consulta", "Consultas", c.tarifa!);
      for (const i of c.itens)
        if (i.valorCentavos !== null)
          somar("procedimento:" + i.descricao.trim().toLocaleLowerCase("pt-BR"), i.descricao, i.valorCentavos);
    }
    if (!Number.isSafeInteger(recebido)) throw new ErroDeValidacao("Total do período excede o limite em centavos.");
    const itens = [...grupos.values()];
    return {
      colunas: ["Serviço", "Itens cobrados", "Receita", "Ticket médio"],
      linhas: itens.map((l) => [l.nome, numero(l.quantidade), dinheiro(l.valor), dinheiro(Math.round(l.valor / l.quantidade))]),
      total: [
        "Total",
        numero(itens.reduce((n, l) => n + l.quantidade, 0)),
        dinheiro(recebido),
        cobrancas.length ? dinheiro(Math.round(recebido / cobrancas.length)) : "—",
      ],
      notas: [
        "Data do recebimento. Por serviço, ticket é receita por item. No total, é receita por pagamento. Procedimentos usam os nomes registrados na cobrança.",
      ],
    };
  }
}
