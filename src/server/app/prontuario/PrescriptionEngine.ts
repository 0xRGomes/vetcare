import type { Atendimento, ClinicaRepository } from "@/server/domain/clinica";
import { ErroNaoEncontrado } from "@/server/domain/erros";
import type { Sessao } from "@/server/domain/modelos";
import type { RBACManager } from "../auth/RBACManager";
import type { AuditarClinica } from "./auditoria";

export class PrescriptionEngine {
  constructor(
    private readonly repo: ClinicaRepository,
    private readonly rbac: RBACManager,
    private readonly auditar: AuditarClinica,
    private readonly gerarDocumento: (ficha: Atendimento) => Promise<Uint8Array<ArrayBuffer>>,
  ) {}

  prescricao(s: Sessao, id: number) {
    this.rbac.exigir(s, "clinica", "ler");
    const a = this.repo.atendimento(id);
    if (!a?.finalizadoEm || !a.registro.medicamentos.length) throw new ErroNaoEncontrado("Prescrição não emitida.");
    this.auditar(s, `consultou a prescrição da consulta ${id}`);
    return a;
  }

  emitirPdf(sessao: Sessao, consultaId: number) {
    return this.gerarDocumento(this.prescricao(sessao, consultaId));
  }
}
