import type { DatabaseSync } from "node:sqlite";
import type { Atendimento, ClinicaRepository, Paciente, RegistroClinico, Vacina } from "@/server/domain/clinica";
import type { ConsultaDetalhada } from "@/server/domain/modelos";
import { ErroDeConflito } from "@/server/domain/erros";

const CAMPOS = `a.consulta_id AS consultaId, a.versao, c.data AS dataConsulta, a.iniciado_em AS iniciadoEm,
  a.finalizado_em AS finalizadoEm, a.paciente, a.tutor, a.veterinario, a.crmv, a.registro`;

function atendimento(linha: Record<string, unknown>): Atendimento {
  return { ...linha, registro: JSON.parse(String(linha.registro)) } as Atendimento;
}

export class ClinicaSqlite implements ClinicaRepository {
  constructor(private db: DatabaseSync) {}

  paciente(id: number) {
    const linha = this.db
      .prepare(
        `SELECT a.id, a.nome, a.especie, a.raca, a.nascimento, t.nome AS tutor,
      a.ativo AND t.ativo AS ativo FROM animais a JOIN tutores t ON t.id=a.tutor_id WHERE a.id=?`,
      )
      .get(id);
    return linha ? ({ ...linha, ativo: Boolean(linha.ativo) } as Paciente) : null;
  }

  atendimento(id: number) {
    const linha = this.db
      .prepare(`SELECT ${CAMPOS} FROM atendimentos a JOIN consultas c ON c.id=a.consulta_id WHERE a.consulta_id=?`)
      .get(id);
    return linha ? atendimento(linha) : null;
  }

  historico(animalId: number) {
    return this.db
      .prepare(
        `SELECT ${CAMPOS} FROM atendimentos a JOIN consultas c ON c.id=a.consulta_id
      WHERE c.animal_id=? AND a.finalizado_em IS NOT NULL ORDER BY a.finalizado_em DESC, c.id DESC`,
      )
      .all(animalId)
      .map(atendimento);
  }

  vacinas(animalId: number) {
    return this.db
      .prepare(
        `SELECT id, nome, aplicacao, lote, proxima_dose AS proximaDose, veterinario
      FROM vacinacoes WHERE animal_id=? ORDER BY aplicacao DESC, id DESC`,
      )
      .all(animalId) as unknown as (Vacina & { id: number; veterinario: string })[];
  }

  iniciar(c: ConsultaDetalhada, registro: RegistroClinico, instante: string) {
    this.db
      .prepare(
        `INSERT INTO atendimentos(consulta_id,iniciado_em,paciente,tutor,veterinario,crmv,registro)
      SELECT ?,?,?,?,?,crmv,? FROM profissionais WHERE id=?`,
      )
      .run(c.id, instante, c.animal.nome, c.tutor.nome, c.profissional.nome, JSON.stringify(registro), c.profissionalId);
  }

  salvar(id: number, registro: RegistroClinico, finalizadoEm: string | null) {
    this.db
      .prepare("UPDATE atendimentos SET registro=?, finalizado_em=?, versao=versao+1 WHERE consulta_id=?")
      .run(JSON.stringify(registro), finalizadoEm, id);
  }

  vacinar(animalId: number, profissionalId: number, v: Vacina) {
    const resultado = this.db
      .prepare(
        `INSERT INTO vacinacoes(animal_id,profissional_id,veterinario,nome,aplicacao,lote,proxima_dose)
      SELECT ?,id,nome,?,?,?,? FROM profissionais WHERE id=? AND ativo=1 ON CONFLICT DO NOTHING`,
      )
      .run(animalId, v.nome, v.aplicacao, v.lote, v.proximaDose, profissionalId);
    if (!resultado.changes) throw new ErroDeConflito("Confira se a aplicação já foi registrada e se o profissional está ativo.");
  }
}
