import type { DatabaseSync } from "node:sqlite";
import type { Confirmacao, Destino, Envio, Fila, Tipo } from "@/server/app/notificacoes/NotificationService";
import { emTransacao } from "./conexao";

const vinculos = `FROM notificacoes n
 JOIN regras_notificacao r ON r.tipo=n.tipo
 LEFT JOIN consultas c ON c.id=n.consulta_id
 LEFT JOIN vacinacoes v ON v.id=n.vacina_id
 JOIN animais a ON a.id=COALESCE(c.animal_id,v.animal_id)
 JOIN tutores t ON t.id=a.tutor_id`;

export class NotificacoesSqlite implements Fila {
  constructor(private db: DatabaseSync) {}
  listar() {
    return this.db
      .prepare(
        `SELECT n.id,n.tipo,n.estado,n.tentativas,n.criada_em AS criadaEm,a.nome AS animal,t.nome AS tutor
      ${vinculos} ORDER BY n.id DESC LIMIT 100`,
      )
      .all() as unknown as Envio[];
  }
  regras() {
    return this.db.prepare("SELECT tipo,ativa FROM regras_notificacao ORDER BY rowid").all() as { tipo: Tipo; ativa: number }[];
  }
  configurar(tipo: Tipo, ativa: boolean) {
    this.db.prepare("UPDATE regras_notificacao SET ativa=? WHERE tipo=?").run(Number(ativa), tipo);
  }
  reagendar(id: number) {
    return (
      this.db
        .prepare("UPDATE notificacoes SET estado='Na fila',disponivel_em=0,tentativas=0 WHERE id=? AND estado='Falhou'")
        .run(id).changes === 1
    );
  }
  gerar(inicio: string, limite: string, hoje: string, vacina: string) {
    this.db
      .prepare(
        `INSERT OR IGNORE INTO notificacoes(tipo,consulta_id)
      SELECT 'consulta',c.id FROM consultas c JOIN animais a ON a.id=c.animal_id JOIN tutores t ON t.id=a.tutor_id
      WHERE c.status IN ('Agendada','Confirmada') AND c.data BETWEEN ? AND ?
        AND c.data||'T'||c.hora>? AND c.data||'T'||c.hora<=?
        AND t.ativo=1 AND t.canal_email=1 AND trim(t.email)<>''
        AND (SELECT ativa FROM regras_notificacao WHERE tipo='consulta')=1`,
      )
      .run(hoje, limite.slice(0, 10), inicio, limite);
    this.db
      .prepare(
        `INSERT OR IGNORE INTO notificacoes(tipo,vacina_id)
      SELECT 'vacina',v.id FROM vacinacoes v JOIN animais a ON a.id=v.animal_id JOIN tutores t ON t.id=a.tutor_id
      WHERE v.proxima_dose BETWEEN ? AND ? AND a.ativo=1 AND t.ativo=1 AND t.canal_email=1 AND trim(t.email)<>''
        AND (SELECT ativa FROM regras_notificacao WHERE tipo='vacina')=1
        AND NOT EXISTS (SELECT 1 FROM vacinacoes posterior WHERE posterior.animal_id=v.animal_id AND posterior.nome=v.nome COLLATE NOCASE
          AND (posterior.aplicacao>v.aplicacao OR (posterior.aplicacao=v.aplicacao AND posterior.id>v.id)))`,
      )
      .run(hoje, vacina);
  }
  reservar(agora: number) {
    return emTransacao(this.db, () => {
      // Uma reserva expirada tem resultado incerto. Reenvio exige revisão manual.
      this.db
        .prepare("UPDATE notificacoes SET estado='Falhou',disponivel_em=0 WHERE estado='Enviando' AND disponivel_em<=?")
        .run(agora);
      const item = this.db
        .prepare(
          `SELECT n.id,n.tipo,n.tentativas+1 AS tentativas,c.id AS consultaId,c.status AS estadoConsulta,
        COALESCE(c.data,v.proxima_dose) AS data,c.hora,a.nome AS animal,t.email,
        (t.ativo AND r.ativa AND (n.tipo IN ('agendamento','cancelamento') OR t.canal_email) AND (n.tipo <> 'vacina' OR a.ativo)) AS autorizado
        ${vinculos} WHERE n.disponivel_em<=? AND (n.estado='Na fila' OR (n.estado='Falhou' AND n.disponivel_em>0))
        ORDER BY n.id LIMIT 1`,
        )
        .get(agora) as Destino | undefined;
      if (!item) return null;
      this.db
        .prepare("UPDATE notificacoes SET estado='Enviando',disponivel_em=?,tentativas=? WHERE id=?")
        .run(agora + 300000, item.tentativas, item.id);
      return item;
    });
  }
  concluir(id: number, tentativa: number, estado: string, quando: number) {
    this.db
      .prepare("UPDATE notificacoes SET estado=?,disponivel_em=? WHERE id=? AND estado='Enviando' AND tentativas=?")
      .run(estado, quando, id, tentativa);
  }
  guardarConfirmacao(id: number, hash: string, email: string) {
    this.db.prepare("INSERT OR REPLACE INTO confirmacoes VALUES(?,?,?)").run(id, hash, email);
  }
  consulta(hash: string) {
    return (
      (this.db
        .prepare(
          `SELECT c.id,a.nome AS animal,c.data,c.hora,c.status FROM confirmacoes f JOIN consultas c ON c.id=f.consulta_id
      JOIN animais a ON a.id=c.animal_id JOIN tutores t ON t.id=a.tutor_id
      WHERE f.hash=? AND t.ativo=1 AND t.email=f.destino`,
        )
        .get(hash) as Confirmacao | undefined) ?? null
    );
  }
  confirmar(id: number, hash: string, agora: string) {
    return (
      this.db
        .prepare(
          `UPDATE consultas SET status='Confirmada' WHERE id=? AND status='Agendada' AND data||'T'||hora>?
      AND EXISTS (SELECT 1 FROM confirmacoes WHERE consulta_id=? AND hash=?)`,
        )
        .run(id, agora, id, hash).changes === 1
    );
  }
}
