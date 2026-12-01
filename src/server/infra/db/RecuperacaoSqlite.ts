import type { DatabaseSync } from "node:sqlite";
export class RecuperacaoSqlite {
  constructor(private db: DatabaseSync) {}
  reservar(chave: string, agora: number) {
    this.db.prepare("DELETE FROM pedidos_recuperacao WHERE inicio <= ?").run(agora - 1800000);
    return (
      this.db
        .prepare(
          "INSERT INTO pedidos_recuperacao VALUES(?,?,1) ON CONFLICT(chave) DO UPDATE SET quantidade=quantidade+1 WHERE quantidade<5",
        )
        .run(chave, agora).changes > 0
    );
  }
  emitir(id: number, hash: string, validade: number, versao: number) {
    this.db.prepare("INSERT OR REPLACE INTO recuperacao VALUES(?,?,?,?)").run(id, hash, validade, versao);
  }
  buscar(hash: string, agora: number) {
    const row = this.db
      .prepare(
        "SELECT u.id FROM recuperacao r JOIN usuarios u ON r.usuario=u.id WHERE r.hash=? AND r.validade>? AND u.ativo=1 AND u.versao_sessao=r.versao",
      )
      .get(hash, agora);
    return row ? Number(row.id) : null;
  }
  remover(hash: string) {
    this.db.prepare("DELETE FROM recuperacao WHERE hash=?").run(hash);
  }
  revogar(id: number) {
    this.db.prepare("UPDATE usuarios SET versao_sessao=versao_sessao+1 WHERE id=?").run(id);
  }
}
