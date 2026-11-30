import { texto } from "./validacao";
import type { AuditarClinica } from "./auditoria";
import type { ClinicaRepository, Medicamento, Prontuario, RegistroClinico } from "@/server/domain/clinica";
import { ErroAcessoNegado, ErroDeConflito, ErroDeValidacao, ErroNaoEncontrado } from "@/server/domain/erros";
import type { Sessao } from "@/server/domain/modelos";
import type { ConsultaRepository, Relogio, TransacaoRepository } from "@/server/domain/repositorios";
import type { RBACManager } from "../auth/RBACManager";

function numero(valor: unknown, campo: string, inteiro = false) {
  if (valor === null) return null;
  if (typeof valor !== "number" || !Number.isFinite(valor) || valor <= 0 || (inteiro && !Number.isSafeInteger(valor)))
    throw new ErroDeValidacao(`Confira o valor de ${campo}.`);
  return valor;
}

function linhas(valor: unknown): Record<string, unknown>[] {
  if (!Array.isArray(valor) || valor.length > 100 || valor.some((item) => !item || typeof item !== "object" || Array.isArray(item)))
    throw new ErroDeValidacao("Confira os itens do registro clínico.");
  return valor;
}

function validarRegistro(e: Record<string, unknown>, finalizar: boolean): RegistroClinico {
  const medicamentos: Medicamento[] = linhas(e.medicamentos).map((m) => ({
    nome: texto(m.nome, "medicamento", true),
    dose: texto(m.dose, "dose", true),
    frequencia: texto(m.frequencia, "frequência", true),
    duracao: texto(m.duracao, "duração", true),
  }));
  return {
    queixa: texto(e.queixa, "queixa principal", finalizar),
    diagnostico: texto(e.diagnostico, "diagnóstico", finalizar),
    observacoes: texto(e.observacoes, "observações"),
    peso: numero(e.peso, "peso"),
    temperatura: numero(e.temperatura, "temperatura"),
    frequenciaCardiaca: numero(e.frequenciaCardiaca, "frequência cardíaca", true),
    medicamentos,
    procedimentos: linhas(e.procedimentos).map((p) => {
      const valor = p.valorCentavos;
      if (valor !== null && (typeof valor !== "number" || !Number.isSafeInteger(valor) || valor < 0))
        throw new ErroDeValidacao("Informe o valor do procedimento em centavos ou deixe em branco.");
      return { descricao: texto(p.descricao, "procedimento", true), valorCentavos: valor };
    }),
  };
}

export class ClinicalRecordService {
  constructor(
    private repo: ClinicaRepository,
    private consultas: ConsultaRepository,
    private auditar: AuditarClinica,
    private tx: TransacaoRepository,
    private rbac: RBACManager,
    private relogio: Relogio,
    private gerarCobranca: (consultaId: number) => void,
  ) {}

  private consulta(s: Sessao, id: number) {
    const c = this.consultas.buscarPorId(id);
    if (!c) throw new ErroNaoEncontrado("Consulta não encontrada.");
    if (s.perfil === "VETERINARIO" && c.profissionalId !== this.rbac.restricaoDeAgenda(s)) throw new ErroAcessoNegado();
    return c;
  }

  ficha(s: Sessao, id: number) {
    this.rbac.exigir(s, "clinica", "ler");
    return this.tx.executar(() => {
      const consulta = this.consulta(s, id);
      const atendimento = this.repo.atendimento(id);
      this.auditar(s, `consultou a ficha da consulta ${id}`);
      return { consulta, atendimento, hoje: this.relogio.agora().data };
    });
  }

  iniciar(s: Sessao, id: number) {
    this.rbac.exigir(s, "clinica", "escrever");
    return this.tx.executar(() => {
      const c = this.consulta(s, id);
      const agora = this.relogio.agora();
      if (
        this.repo.atendimento(id) ||
        c.data !== agora.data ||
        !["Agendada", "Confirmada", "Aguardando", "Em atendimento"].includes(c.status) ||
        !this.repo.paciente(c.animalId)?.ativo
      )
        throw new ErroDeConflito("O atendimento só pode ser aberto uma vez, para uma consulta ativa do dia.");
      this.repo.iniciar(
        c,
        {
          queixa: "",
          diagnostico: "",
          observacoes: "",
          peso: null,
          temperatura: null,
          frequenciaCardiaca: null,
          procedimentos: [],
          medicamentos: [],
        },
        agora.instante.toISOString(),
      );
      this.consultas.atualizarStatusClinico(id, "Em atendimento");
      this.auditar(s, `iniciou o atendimento da consulta ${id}`);
      return this.repo.atendimento(id)!;
    });
  }

  salvar(s: Sessao, id: number, entrada: Record<string, unknown>) {
    this.rbac.exigir(s, "clinica", "escrever");
    return this.tx.executar(() => {
      const c = this.consulta(s, id);
      const atual = this.repo.atendimento(id);
      if (!atual || atual.finalizadoEm || atual.versao !== entrada.versao || c.status !== "Em atendimento")
        throw new ErroDeConflito("O atendimento mudou ou já foi encerrado. Reabra a ficha antes de salvar.");
      if (typeof entrada.finalizar !== "boolean") throw new ErroDeValidacao("Informe se deseja finalizar.");
      const registro = validarRegistro(entrada, entrada.finalizar);
      this.repo.salvar(id, registro, entrada.finalizar ? this.relogio.agora().instante.toISOString() : null);
      if (entrada.finalizar) {
        this.consultas.atualizarStatusClinico(id, "Concluída");
        this.gerarCobranca(id);
      }
      this.auditar(s, `${entrada.finalizar ? "finalizou" : "atualizou"} o atendimento da consulta ${id}`);
      return this.repo.atendimento(id)!;
    });
  }

  prontuario(s: Sessao, id: number): Prontuario {
    this.rbac.exigir(s, "clinica", "ler");
    return this.tx.executar(() => {
      const paciente = this.repo.paciente(id);
      if (!paciente) throw new ErroNaoEncontrado("Animal não encontrado.");
      this.auditar(s, `consultou o prontuário do animal ${id}`);
      return { paciente, atendimentos: this.repo.historico(id), vacinas: this.repo.vacinas(id), hoje: this.relogio.agora().data };
    });
  }
}
