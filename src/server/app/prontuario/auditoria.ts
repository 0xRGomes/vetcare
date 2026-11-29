import type { Sessao } from "@/server/domain/modelos";
import type { AuditoriaRepository, Relogio } from "@/server/domain/repositorios";

export type AuditarClinica = (sessao: Sessao, acao: string) => void;

export function auditoriaClinica(repo: AuditoriaRepository, relogio: Relogio): AuditarClinica {
  return (sessao, acao) =>
    repo.registrar(relogio.agora().instante.toISOString(), `${sessao.nome} (usuário ${sessao.usuarioId}) · ${acao}`);
}
