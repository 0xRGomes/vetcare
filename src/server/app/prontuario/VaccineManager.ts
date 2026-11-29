import { dataValida } from "@/lib/datas";
import type { ClinicaRepository } from "@/server/domain/clinica";
import { ErroAcessoNegado, ErroDeValidacao, ErroNaoEncontrado } from "@/server/domain/erros";
import type { Relogio, TransacaoRepository } from "@/server/domain/repositorios";
import { texto } from "./validacao";
import type { Sessao } from "@/server/domain/modelos";
import type { RBACManager } from "../auth/RBACManager";
import type { AuditarClinica } from "./auditoria";

export class VaccineManager {
  constructor(
    private readonly repo: ClinicaRepository,
    private readonly tx: TransacaoRepository,
    private readonly rbac: RBACManager,
    private readonly relogio: Relogio,
    private readonly auditar: AuditarClinica,
  ) {}

  vacinar(s: Sessao, id: number, e: Record<string, unknown>) {
    this.rbac.exigir(s, "clinica", "escrever");
    const profissional = this.rbac.restricaoDeAgenda(s);
    if (!profissional) throw new ErroAcessoNegado();
    this.tx.executar(() => {
      const paciente = this.repo.paciente(id);
      if (!paciente?.ativo) throw new ErroNaoEncontrado("Animal ativo não encontrado.");
      const { aplicacao, proximaDose = null } = e;
      if (!dataValida(aplicacao) || aplicacao > this.relogio.agora().data || aplicacao < paciente.nascimento)
        throw new ErroDeValidacao("Confira a data de aplicação.");
      if (proximaDose !== null && (!dataValida(proximaDose) || proximaDose <= aplicacao))
        throw new ErroDeValidacao("A próxima dose deve ser posterior à aplicação.");
      this.repo.vacinar(id, profissional, {
        nome: texto(e.nome, "vacina", true),
        lote: texto(e.lote, "lote", true),
        aplicacao,
        proximaDose,
      });
      this.auditar(s, `registrou vacinação no prontuário do animal ${id}`);
    });
  }
}
