import type { DatabaseSync } from "node:sqlite";
import type { Cobranca, FinanceiroRepository, Forma, ItemFinanceiro, Pagamento } from "@/server/domain/financeiro";
import { ErroDeConflito } from "@/server/domain/erros";

const consulta = `SELECT c.*, p.valor, p.forma, p.instante, p.data AS recebido_em, p.usuario_id, p.responsavel
  FROM cobrancas c LEFT JOIN pagamentos p USING(consulta_id)`;

function totalDaCobranca(tarifa: number | null, itens: ItemFinanceiro[]) {
  const soma = itens.reduce((total, item) => total + (item.valorCentavos ?? 0), tarifa ?? 0);
  if (!Number.isSafeInteger(soma)) throw new ErroDeConflito("Total excede o limite de representação em centavos.");
  return tarifa === null || itens.some((item) => item.valorCentavos === null) ? null : soma;
}

function mapear(r: Record<string, unknown>): Cobranca {
  const itens: ItemFinanceiro[] = JSON.parse(String(r.itens));
  const tarifa = r.tarifa as number | null;
  const total = totalDaCobranca(tarifa, itens);
  return {
    id: Number(r.consulta_id),
    animal: String(r.animal),
    tutor: String(r.tutor),
    data: String(r.data),
    tarifa,
    itens,
    total,
    pagamento:
      r.valor === null
        ? null
        : {
            valor: Number(r.valor),
            forma: r.forma as Forma,
            instante: String(r.instante),
            data: String(r.recebido_em),
            usuarioId: Number(r.usuario_id),
            responsavel: String(r.responsavel),
          },
  };
}

export class FinanceiroSqlite implements FinanceiroRepository {
  constructor(private db: DatabaseSync) {}
  gerar(id: number) {
    const origem = this.db
      .prepare(
        `SELECT a.paciente,a.tutor,c.data,json_extract(a.registro,'$.procedimentos') AS procedimentos
      FROM atendimentos a JOIN consultas c ON c.id=a.consulta_id WHERE a.consulta_id=? AND a.finalizado_em IS NOT NULL`,
      )
      .get(id);
    if (!origem) throw new ErroDeConflito("Atendimento ainda não finalizado.");
    const itens: ItemFinanceiro[] = JSON.parse(String(origem.procedimentos));
    const cobrados = itens.filter(
      (i) =>
        i.valorCentavos !== null ||
        i.descricao
          .trim()
          .toLocaleLowerCase("pt-BR")
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "") !== "exame clinico",
    );
    const tarifa = this.tarifa();
    totalDaCobranca(tarifa, cobrados);
    this.db
      .prepare(
        `INSERT INTO cobrancas(consulta_id,animal,tutor,data,tarifa,itens)
      VALUES (?,?,?,?,?,?) ON CONFLICT(consulta_id) DO NOTHING`,
      )
      .run(id, origem.paciente, origem.tutor, origem.data, tarifa, JSON.stringify(cobrados));
  }
  incorporarHistorico() {
    const anteriores = this.db
      .prepare(
        `SELECT a.consulta_id FROM atendimentos a LEFT JOIN cobrancas c USING(consulta_id)
      WHERE a.finalizado_em IS NOT NULL AND c.consulta_id IS NULL`,
      )
      .all();
    for (const linha of anteriores) this.gerar(Number(linha.consulta_id));
  }
  tarifa() {
    return (this.db.prepare("SELECT valor FROM tarifa_consulta WHERE id=1").get()?.valor as number | undefined) ?? null;
  }
  definirTarifa(valor: number) {
    for (const linha of this.db.prepare("SELECT itens FROM cobrancas WHERE tarifa IS NULL").iterate()) {
      totalDaCobranca(valor, JSON.parse(String(linha.itens)));
    }
    this.db.prepare("INSERT INTO tarifa_consulta VALUES(1,?) ON CONFLICT(id) DO UPDATE SET valor=excluded.valor").run(valor);
    this.db.prepare("UPDATE cobrancas SET tarifa=? WHERE tarifa IS NULL").run(valor);
  }
  recebidas(de: string, ate: string, veterinario: number | null, especie: string | null) {
    return this.db.prepare(consulta + `
      JOIN consultas q ON q.id=c.consulta_id JOIN animais a ON a.id=q.animal_id
      WHERE p.data BETWEEN ? AND ? AND (? IS NULL OR q.profissional_id=?) AND (? IS NULL OR a.especie=?)
      ORDER BY c.consulta_id`).all(de, ate, veterinario, veterinario, especie, especie).map(mapear);
  }
  listar() {
    return this.db
      .prepare(consulta + " ORDER BY c.data DESC,c.consulta_id DESC")
      .all()
      .map(mapear);
  }
  obter(id: number) {
    const r = this.db.prepare(consulta + " WHERE c.consulta_id=?").get(id);
    return r ? mapear(r) : null;
  }
  complementar(id: number, itens: ItemFinanceiro[]) {
    this.db.prepare("UPDATE cobrancas SET itens=? WHERE consulta_id=?").run(JSON.stringify(itens), id);
  }
  receber(id: number, p: Pagamento) {
    this.db
      .prepare("INSERT INTO pagamentos(consulta_id,valor,forma,data,instante,usuario_id,responsavel) VALUES(?,?,?,?,?,?,?)")
      .run(id, p.valor, p.forma, p.data, p.instante, p.usuarioId, p.responsavel);
  }
  pendentes() {
    return Number(
      this.db.prepare("SELECT count(*) AS n FROM cobrancas LEFT JOIN pagamentos p USING(consulta_id) WHERE p.valor IS NULL").get()!
        .n,
    );
  }
}
