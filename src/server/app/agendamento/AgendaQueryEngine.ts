// Camada de Aplicação (app.agendamento) — REQ 09: Consultar agenda.

import { dataValida, diaDaSemana, somarDias } from "@/lib/datas";
import { ErroAcessoNegado, ErroDeValidacao, ErroNaoEncontrado } from "@/server/domain/erros";
import type { ConsultaDetalhada, Profissional, Sessao } from "@/server/domain/modelos";
import type { ConsultaRepository, ProfissionalRepository, Relogio, AnimalRepository, TutorRepository } from "@/server/domain/repositorios";
import type { RBACManager } from "@/server/app/auth/RBACManager";

const MAX_DIAS_POR_CONSULTA = 31;

export interface Agenda {
  hoje: string;
  horaAtual: string;
  de: string;
  ate: string;
  profissionais: Profissional[];
  consultas: ConsultaDetalhada[];
}

export interface ResumoDoDia {
  horaAtual: string;
  hoje: string;
  consultasHoje: number;
  profissionaisEmEscala: number;
  naSalaDeEspera: number;
  tutores: number;
  animais: number;
  proximas: ConsultaDetalhada[];
  escala: { id: number; nome: string; horaInicio: string; horaFim: string; consultas: number }[];
  proximosDias: { data: string; total: number }[];
}

export class AgendaQueryEngine {
  constructor(
    private readonly consultas: ConsultaRepository,
    private readonly profissionais: ProfissionalRepository,
    private readonly tutores: TutorRepository,
    private readonly animais: AnimalRepository,
    private readonly rbac: RBACManager,
    private readonly relogio: Relogio,
  ) {}

  /**
   * Consultas de um período (dia, semana ou profissional). Para o perfil
   * Veterinário o resultado é sempre restrito à própria agenda.
   */
  consultar(sessao: Sessao, de: unknown, ate: unknown, profissionalId?: number): Agenda {
    this.rbac.exigir(sessao, "agenda", "ler");
    if (!dataValida(de) || !dataValida(ate) || ate < de) throw new ErroDeValidacao("Período inválido.");
    if (ate > somarDias(de, MAX_DIAS_POR_CONSULTA)) throw new ErroDeValidacao(`Consulte no máximo ${MAX_DIAS_POR_CONSULTA} dias por vez.`);

    const restricao = this.rbac.restricaoDeAgenda(sessao);
    if (restricao && profissionalId && profissionalId !== restricao) throw new ErroAcessoNegado("Você só pode consultar a própria agenda.");
    const filtro = restricao ?? profissionalId;

    const agora = this.relogio.agora();
    const consultas = this.consultas.listar({ de, ate, profissionalId: filtro });
    const comHistorico = new Set(consultas.map((consulta) => consulta.profissionalId));
    const todos = this.profissionais.listar(true).filter((p) => p.ativo || comHistorico.has(p.id));
    return {
      hoje: agora.data,
      horaAtual: agora.hora,
      de,
      ate,
      profissionais: restricao ? todos.filter((p) => p.id === restricao) : todos,
      consultas,
    };
  }

  consultarTodasFuturasDoProfissional(sessao: Sessao, profissionalId?: number): Agenda {
    this.rbac.exigir(sessao, "agenda", "ler");
    const restricao = this.rbac.restricaoDeAgenda(sessao);
    if (restricao && profissionalId !== undefined && profissionalId !== restricao) {
      throw new ErroAcessoNegado("Você só pode consultar a própria agenda.");
    }

    const alvo = restricao ?? profissionalId;
    if (alvo === undefined || !Number.isInteger(alvo) || alvo <= 0) {
      throw new ErroDeValidacao("Selecione um veterinário para consultar as próximas consultas.");
    }
    const profissional = this.profissionais.buscarPorId(alvo, true);
    if (!profissional) throw new ErroNaoEncontrado("Veterinário não encontrado.");

    const agora = this.relogio.agora();
    const consultas = this.consultas.listarFuturasDoProfissional(alvo, agora.data, agora.hora);
    return {
      hoje: agora.data,
      horaAtual: agora.hora,
      de: agora.data,
      ate: consultas.at(-1)?.data ?? agora.data,
      profissionais: [profissional],
      consultas,
    };
  }

  resumoDoVeterinario(sessao: Sessao) {
    const profissionalId = this.rbac.restricaoDeAgenda(sessao);
    if (!profissionalId) throw new ErroAcessoNegado();
    const { data: hoje, hora: horaAtual } = this.relogio.agora();
    const consultas = this.consultas.listar({ de: hoje, ate: hoje, profissionalId });
    const contar = (status: ConsultaDetalhada["status"]) => consultas.filter(c => c.status === status).length;
    return {
      hoje, horaAtual, consultas,
      total: consultas.length - contar("Cancelada"),
      aguardando: contar("Aguardando"),
      emAtendimento: contar("Em atendimento"),
      concluidos: contar("Concluída"),
    };
  }

  /** Painel da tela Início (recepção e administração). */
  resumoDoDia(sessao: Sessao): ResumoDoDia {
    this.rbac.exigir(sessao, "agenda", "ler");
    if (this.rbac.restricaoDeAgenda(sessao)) throw new ErroAcessoNegado();

    const { data: hoje, hora: horaAtual } = this.relogio.agora();
    const fim = somarDias(hoje, 7);
    const periodo = this.consultas.listar({ de: hoje, ate: fim }).filter((c) => c.status !== "Cancelada");
    const doDia = periodo.filter((c) => c.data === hoje);
    const emEscala = this.profissionais.listar().filter((p) => p.dias.includes(diaDaSemana(hoje)));

    // Toda chegada de hoje deve estar acessível, inclusive após o horário marcado.
    const pendentesHoje = doDia.filter(c => c.status !== "Concluída");
    const futuras = periodo.filter(c => c.data > hoje && c.status !== "Concluída");
    const proximosDias: ResumoDoDia["proximosDias"] = [];
    for (let dia = somarDias(hoje, 1); proximosDias.length < 3 && dia <= fim; dia = somarDias(dia, 1)) {
      if (diaDaSemana(dia) !== 0) proximosDias.push({ data: dia, total: periodo.filter((c) => c.data === dia).length });
    }

    return {
      hoje,
      horaAtual,
      consultasHoje: doDia.length,
      profissionaisEmEscala: emEscala.length,
      naSalaDeEspera: doDia.filter((c) => c.status === "Aguardando").length,
      tutores: this.tutores.total(),
      animais: this.animais.total(),
      proximas: [...pendentesHoje, ...futuras.slice(0, Math.max(0, 6 - pendentesHoje.length))],
      escala: emEscala.map((p) => ({
        id: p.id,
        nome: p.nome,
        horaInicio: p.horaInicio,
        horaFim: p.horaFim,
        consultas: doDia.filter((c) => c.profissionalId === p.id).length,
      })),
      proximosDias,
    };
  }
}
