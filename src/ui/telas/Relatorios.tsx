"use client";
import { useState, type FormEvent } from "react";
import { dataBR } from "@/lib/datas";
import {
  TIPOS_RELATORIO,
  type HistoricoRelatorio,
  type ResultadoRelatorio,
  type TipoRelatorio,
} from "@/server/domain/relatorios";
import { api, mensagemDe } from "../api";
import { TopoCelular, useCasca } from "../Casca";
import { Traco, CAMINHOS } from "../icones";
import { useDados } from "../useDados";

const descricao: Record<TipoRelatorio, [string, string]> = {
  atendimentos: ["Por veterinário e tipo", "M9 3h6v3H9zM7 4H5v17h14V4h-2M9 12h6M9 16h4"],
  animais: ["Por espécie e período", CAMINHOS.tutores],
  consultas: ["Por situação e período", CAMINHOS.agenda],
  financeiro: ["Receita por serviço", CAMINHOS.financeiro],
};
type Painel = { hoje: string; profissionais: { id: number; nome: string }[]; recentes: HistoricoRelatorio[] };
type Previa = { id: number; resultado: ResultadoRelatorio };

export function Relatorios() {
  const { celular } = useCasca();
  const painel = useDados<Painel>("/api/relatorios");
  const [tipo, setTipo] = useState<TipoRelatorio>("atendimentos");
  const [previa, setPrevia] = useState<Previa>();
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [filtrosAbertos, setFiltrosAbertos] = useState(true);
  const r = previa?.resultado;

  async function gerar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setOcupado(true);
    setErro("");
    try {
      setPrevia(
        await api<Previa>("/api/relatorios", {
          metodo: "POST",
          corpo: {
            tipo,
            de: f.get("de"),
            ate: f.get("ate"),
            veterinario: Number(f.get("veterinario")) || null,
            especie: f.get("especie"),
          },
        }),
      );
      await painel.recarregar();
      setFiltrosAbertos(false);
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }

  async function exportar(formato: "PDF" | "CSV") {
    if (!previa) return;
    setOcupado(true);
    setErro("");
    try {
      const resposta = await fetch("/api/relatorios/exportar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: previa.id, formato }),
      });
      if (!resposta.ok) {
        const corpo = await resposta.json().catch(() => null);
        throw new Error(corpo?.erro?.mensagem ?? "Falha ao exportar o relatório.");
      }
      const url = URL.createObjectURL(await resposta.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "vetcare-" + previa.resultado.filtros.tipo + "." + formato.toLowerCase();
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      await painel.recarregar();
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <>
      {celular && <TopoCelular titulo="Relatórios" />}
      <div className={celular ? "page stack relatorios" : "financeiro relatorios"}>
        {!celular && (
          <header className="d-head">
            <div>
              <h1>Relatórios gerenciais</h1>
              <p className="sub">Escolha o tipo, ajuste os filtros e exporte.</p>
            </div>
          </header>
        )}
        <section className="rel-tipos" aria-label="Tipo de relatório">
          {(Object.keys(TIPOS_RELATORIO) as TipoRelatorio[]).map((t) => (
            <button
              type="button"
              key={t}
              disabled={ocupado}
              aria-pressed={t === tipo}
              onClick={() => {
                if (t !== tipo) {
                  setTipo(t);
                  setPrevia(undefined);
                  setFiltrosAbertos(true);
                  setErro("");
                }
              }}
            >
              <Traco d={descricao[t][1]} size={24} />
              <b>{TIPOS_RELATORIO[t]}</b>
              <span>{descricao[t][0]}</span>
            </button>
          ))}
        </section>
        {painel.dados && (
          <section className={celular ? "card" : "d-card"} aria-label="Filtros">
            {celular && (
              <button
                className="acc"
                aria-expanded={filtrosAbertos}
                aria-controls="rel-filtros"
                onClick={() => setFiltrosAbertos(!filtrosAbertos)}
              >
                Filtros
              </button>
            )}
            <form id="rel-filtros" className="rel-filtros" hidden={celular && !filtrosAbertos} onSubmit={gerar}>
              <label className="field">
                De
                <input className="inp" type="date" name="de" required defaultValue={painel.dados.hoje.slice(0, 8) + "01"} />
              </label>
              <label className="field">
                Até
                <input className="inp" type="date" name="ate" required defaultValue={painel.dados.hoje} />
              </label>
              <label className="field">
                Veterinário
                <select className="inp" name="veterinario" disabled={tipo === "animais"}>
                  <option value="">Todos</option>
                  {painel.dados.profissionais.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Espécie
                <select className="inp" name="especie">
                  <option value="">Todas</option>
                  {["Canina", "Felina", "Outra"].map((e) => (
                    <option key={e}>{e}</option>
                  ))}
                </select>
              </label>
              <button className={celular ? "btn" : "d-btn"} disabled={ocupado}>
                {ocupado ? "Aguarde…" : "Gerar relatório"}
              </button>
            </form>
          </section>
        )}
        {(erro || painel.erro) && <p role="alert">{erro || painel.erro}</p>}
        <div className="rel-resultados">
          <section className={celular ? "stack" : "d-card fin-stack"} aria-label="Prévia do relatório">
            <div className="fin-linha">
              <h2>{r ? TIPOS_RELATORIO[r.filtros.tipo] : "Prévia do relatório"}</h2>
              {r && !celular && <Acoes ocupado={ocupado} exportar={exportar} />}
            </div>
            {!r ? (
              <p>Gere um relatório para visualizar os resultados.</p>
            ) : (
              <>
                <p>
                  {dataBR(r.filtros.de)} a {dataBR(r.filtros.ate)} · {r.filtros.especie ?? "Todas as espécies"}
                  {r.filtros.tipo !== "animais" && " · " + (r.profissional ?? "Todos os veterinários")}
                </p>
                {!r.linhas.length && <p>Nenhum registro para os filtros selecionados.</p>}
                {celular ? (
                  [...r.linhas, r.total].map((l, i) => (
                    <article key={i} className="card">
                      <b>{l[0]}</b>
                      <dl className="kv">
                        {r.colunas.slice(1).map((c, j) => (
                          <div key={c}>
                            <dt>{c}</dt>
                            <dd>{l[j + 1]}</dd>
                          </div>
                        ))}
                      </dl>
                    </article>
                  ))
                ) : (
                  <div className="fin-tabela">
                    <table>
                      <thead>
                        <tr>
                          {r.colunas.map((c) => (
                            <th scope="col" key={c}>
                              {c}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {r.linhas.map((l, i) => (
                          <tr key={i}>
                            {l.map((v, j) => (
                              <td key={j}>{v}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr>
                          {r.total.map((v, j) => (
                            <td key={j}>
                              <b>{v}</b>
                            </td>
                          ))}
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
                {r.notas.map((n) => (
                  <p className="small muted" key={n}>
                    {n}
                  </p>
                ))}
                {celular && <Acoes ocupado={ocupado} exportar={exportar} />}
              </>
            )}
          </section>
          <aside className={celular ? "card stack" : "d-card fin-stack"} aria-label="Relatórios recentes">
            <h2>Gerados recentemente</h2>
            {!painel.dados?.recentes.length && <p>Nenhum relatório gerado.</p>}
            {painel.dados?.recentes.map((item) => (
              <div key={item.id} className="rel-recente">
                <b>{TIPOS_RELATORIO[item.filtros.tipo]}</b>
                <span className="small muted">
                  {dataBR(item.filtros.de)} a {dataBR(item.filtros.ate)}
                </span>
                <span className="small muted">
                  {new Date(item.quando).toLocaleDateString("pt-BR")} · {item.formato ?? "Prévia"} · {item.autor}
                </span>
              </div>
            ))}
          </aside>
        </div>
      </div>
    </>
  );
}

function Acoes({ ocupado, exportar }: { ocupado: boolean; exportar: (f: "PDF" | "CSV") => Promise<void> }) {
  return (
    <div className="rel-acoes">
      {(["PDF", "CSV"] as const).map((f) => (
        <button className="d-btn2" key={f} disabled={ocupado} onClick={() => void exportar(f)}>
          Exportar {f}
        </button>
      ))}
    </div>
  );
}
