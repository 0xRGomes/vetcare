import type { DatabaseSync } from "node:sqlite";
import type { FiltrosRelatorio, HistoricoRelatorio, ResultadoRelatorio } from "@/server/domain/relatorios";
import type { DadosRelatorios } from "@/server/app/relatorios/ReportEngine";

const filtros = "(? IS NULL OR c.profissional_id=?) AND (? IS NULL OR a.especie=?)";
const parametros = (f: FiltrosRelatorio) => [f.veterinario, f.veterinario, f.especie, f.especie];

export class RelatoriosSqlite implements DadosRelatorios {
  constructor(private db: DatabaseSync) {}
  profissionais() {
    return this.db.prepare("SELECT id,nome FROM profissionais ORDER BY nome").all() as { id: number; nome: string }[];
  }
  atendimentos(f: FiltrosRelatorio) {
    return this.db
      .prepare(
        `SELECT c.profissional_id AS id, r.veterinario AS nome,c.motivo,r.finalizado_em AS finalizado
      FROM atendimentos r JOIN consultas c ON c.id=r.consulta_id JOIN animais a ON a.id=c.animal_id
      WHERE r.finalizado_em IS NOT NULL AND ${filtros} ORDER BY r.finalizado_em`,
      )
      .all(...parametros(f)) as ReturnType<DadosRelatorios["atendimentos"]>;
  }
  consultas(f: FiltrosRelatorio, de: string, ate: string) {
    return this.db
      .prepare(
        `SELECT c.status,count(*) AS quantidade FROM consultas c JOIN animais a ON a.id=c.animal_id
      WHERE c.data BETWEEN ? AND ? AND ${filtros} GROUP BY c.status ORDER BY c.status`,
      )
      .all(de, ate, ...parametros(f)) as ReturnType<DadosRelatorios["consultas"]>;
  }
  animais(f: FiltrosRelatorio, hoje: string) {
    return this.db
      .prepare(
        `SELECT a.especie,a.ativo,a.cadastrado_em AS cadastro,
      EXISTS(SELECT 1 FROM vacinacoes v WHERE v.animal_id=a.id AND v.proxima_dose IS NOT NULL
        AND NOT EXISTS(SELECT 1 FROM vacinacoes nova WHERE nova.animal_id=v.animal_id AND nova.nome=v.nome COLLATE NOCASE
          AND (nova.aplicacao>v.aplicacao OR (nova.aplicacao=v.aplicacao AND nova.id>v.id)))) AS comPrevisao,
      EXISTS(SELECT 1 FROM vacinacoes v WHERE v.animal_id=a.id AND v.proxima_dose<?
        AND NOT EXISTS(SELECT 1 FROM vacinacoes nova WHERE nova.animal_id=v.animal_id AND nova.nome=v.nome COLLATE NOCASE
          AND (nova.aplicacao>v.aplicacao OR (nova.aplicacao=v.aplicacao AND nova.id>v.id)))) AS atrasada
      FROM animais a WHERE (? IS NULL OR a.especie=?) ORDER BY a.especie`,
      )
      .all(hoje, f.especie, f.especie) as ReturnType<DadosRelatorios["animais"]>;
  }
  salvar(r: ResultadoRelatorio, autor: string, quando: string) {
    return Number(
      this.db
        .prepare("INSERT INTO relatorios_gerados(gerado_em,autor,resultado) VALUES(?,?,?)")
        .run(quando, autor, JSON.stringify(r)).lastInsertRowid,
    );
  }
  obter(id: number) {
    const encontrado = this.db.prepare("SELECT resultado FROM relatorios_gerados WHERE id=?").get(id);
    return encontrado ? (JSON.parse(String(encontrado.resultado)) as ResultadoRelatorio) : null;
  }
  registrarExportacao(id: number, formato: "PDF" | "CSV") {
    this.db.prepare("UPDATE relatorios_gerados SET formato=? WHERE id=?").run(formato, id);
  }
  recentes() {
    return this.db
      .prepare(
        `SELECT id,gerado_em AS quando,autor,formato,json_extract(resultado,'$.filtros') AS filtros
      FROM relatorios_gerados ORDER BY id DESC LIMIT 8`,
      )
      .all()
      .map((r) => ({ ...r, filtros: JSON.parse(String(r.filtros)) }) as HistoricoRelatorio);
  }
}
