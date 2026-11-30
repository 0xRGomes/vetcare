"use client";

import { useState, useRef, useEffect, type FormEvent } from "react";
import { dataBR } from "@/lib/datas";
import type { Cobranca, Periodo } from "@/server/domain/financeiro";
import { TopoCelular, useCasca } from "../Casca";
import { api, mensagemDe } from "../api";
import { useDados } from "../useDados";
import { DetalheCobranca } from "./financeiro/DetalheCobranca";
import { Indicadores, type Painel } from "./financeiro/Indicadores";
import { dinheiro, lerCentavos } from "./financeiro/valores";

function Tarifa({ valor, atualizar }: { valor: number | null; atualizar: () => Promise<void> }) {
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setOcupado(true);
    setErro("");
    try {
      await api("/api/financeiro/tarifa", { metodo: "PUT", corpo: { valor: lerCentavos(new FormData(form).get("tarifa")) } });
      form.reset();
      await atualizar();
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <section className="d-card">
      <h2>Tarifa da consulta</h2>
      <p>{valor === null ? "Tarifa ainda não configurada." : "Tarifa atual: " + dinheiro(valor)}</p>
      <form onSubmit={salvar} className="fin-tarifa">
        <label>
          Tarifa padrão (R$)
          <input className="inp" name="tarifa" required inputMode="decimal" />
        </label>
        <button className="d-btn2" disabled={ocupado}>
          Salvar tarifa
        </button>
      </form>
      {erro && <p role="alert">{erro}</p>}
    </section>
  );
}

function FichaMobile({ c, fechar, atualizar }: { c: Cobranca; fechar: () => void; atualizar: () => Promise<void> }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog className="fin-sheet" ref={ref} aria-label="Detalhes da cobrança" onCancel={fechar}>
      <button type="button" className="d-btn2" onClick={fechar}>
        Fechar
      </button>
      <DetalheCobranca key={c.id} c={c} atualizar={atualizar} />
    </dialog>
  );
}

export function Financeiro({ fuso }: { fuso: string }) {
  const { celular, permissoes } = useCasca();
  const admin = permissoes.dashboard;
  const titulo = admin ? "Financeiro" : "Pagamentos";
  const [periodo, setPeriodo] = useState<Periodo>("Hoje");
  const [todas, setTodas] = useState(false);
  const [id, setId] = useState<number | null>(null);
  const lista = useDados<{ cobrancas: Cobranca[]; tarifa: number | null }>("/api/financeiro/cobrancas");
  const dashboard = useDados<Painel>(admin ? `/api/financeiro/dashboard?periodo=${encodeURIComponent(periodo)}` : null);
  const cobrancas = (admin && !todas ? dashboard.dados : lista.dados)?.cobrancas;
  const selecionada = lista.dados?.cobrancas.find((c) => c.id === id);
  async function atualizar() {
    await Promise.all([lista.recarregar(), dashboard.recarregar()]);
  }
  function acao(c: Cobranca) {
    return (
      <button
        className="d-btn2"
        onClick={() => {
          setId(c.id);
          if (!celular) document.getElementById("detalhe-financeiro")?.focus();
        }}
      >
        {c.pagamento ? "Ver recibo" : c.total === null ? "Ver pendência" : "Registrar"}
      </button>
    );
  }
  const situacao = (c: Cobranca) =>
    c.pagamento ? "Pago · " + c.pagamento.forma : c.total === null ? "Preço pendente" : "A receber";
  return (
    <>
      {celular && <TopoCelular titulo={titulo} />}
      <div className={celular ? "page financeiro" : "financeiro"}>
        <header className="d-head">
          <div>
            {!admin && <div className="eyebrow">Registrar pagamento</div>}
            {!celular && <h1>{titulo}</h1>}
          </div>
          {admin && (
            <div className={celular ? "seg" : "d-seg"} role="group" aria-label="Período">
              {(["Hoje", "Semana", "Mês"] as const).map((p) => (
                <button
                  key={p}
                  aria-pressed={periodo === p}
                  onClick={() => {
                    setPeriodo(p);
                    setId(null);
                    setTodas(false);
                  }}
                >
                  {p}
                </button>
              ))}
            </div>
          )}
        </header>
        {(lista.erro || dashboard.erro) && <p role="alert">{lista.erro || dashboard.erro}</p>}
        {admin && !dashboard.carregando && dashboard.dados && (
          <Indicadores celular={celular} d={dashboard.dados} periodo={periodo} fuso={fuso} />
        )}
        <div className="fin-cobrancas">
          <section className="d-card fin-stack" aria-label="Cobranças">
            <div className="fin-linha">
              <h2>Cobranças</h2>
              {admin && (
                <label>
                  <input
                    type="checkbox"
                    checked={todas}
                    onChange={(e) => {
                      setTodas(e.target.checked);
                      setId(null);
                    }}
                  />{" "}
                  Todas as datas
                </label>
              )}
            </div>
            {!cobrancas ? (
              <p>Carregando cobranças…</p>
            ) : !cobrancas.length ? (
              <p>Nenhuma cobrança neste período.</p>
            ) : celular ? (
              cobrancas.map((c) => (
                <article key={c.id} className="fin-cartao">
                  <small>
                    #{c.id} · {dataBR(c.data)}
                  </small>
                  <strong>
                    {c.animal} · {c.tutor}
                  </strong>
                  <span>
                    {situacao(c)}
                    {c.total !== null && " · " + dinheiro(c.total)}
                  </span>
                  {acao(c)}
                </article>
              ))
            ) : (
              <div className="fin-tabela">
                <table>
                  <thead>
                    <tr>
                      {["Nº", "Animal · Tutor", "Atendimento", "Valor", "Situação"].map((t) => (
                        <th key={t}>{t}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {cobrancas.map((c) => (
                      <tr key={c.id} data-selecionada={id === c.id}>
                        <td>#{c.id}</td>
                        <td>
                          <b>{c.animal}</b> · {c.tutor}
                        </td>
                        <td>{dataBR(c.data)}</td>
                        <td>{c.total === null ? "A precificar" : dinheiro(c.total)}</td>
                        <td>
                          {situacao(c)} {acao(c)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          {!celular && (
            <aside className="d-card fin-stack" id="detalhe-financeiro" tabIndex={-1}>
              <h2>Detalhes da cobrança</h2>
              {selecionada ? (
                <DetalheCobranca key={selecionada.id} c={selecionada} atualizar={atualizar} />
              ) : (
                <p>Selecione uma cobrança para conferir os itens e o recebimento.</p>
              )}
            </aside>
          )}
        </div>
        {celular && selecionada && <FichaMobile c={selecionada} fechar={() => setId(null)} atualizar={atualizar} />}
        {admin && lista.dados && <Tarifa valor={lista.dados.tarifa} atualizar={atualizar} />}
      </div>
    </>
  );
}
