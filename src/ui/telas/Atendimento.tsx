"use client";

import Link from "next/link";
import { dataBR } from "@/lib/datas";
import { useState, type FormEvent } from "react";
import type { Atendimento, Prontuario } from "@/server/domain/clinica";
import type { ConsultaDetalhada } from "@/server/domain/modelos";
import { api, mensagemDe } from "../api";
import { useCasca, TopoCelular } from "../Casca";
import { Pata } from "../icones";
import { useDados } from "../useDados";
import { DetalhesRegistro } from "./Prontuario";

const procedimentosDoPrototipo = ["Exame clínico", "Limpeza otológica", "Coleta de sangue", "Citologia", "Aplicação de medicação"];

function Editor({
  inicial,
  atualizado,
  historico,
}: {
  inicial: Atendimento;
  atualizado: () => Promise<void>;
  historico: Atendimento[];
}) {
  const [versao, setVersao] = useState(inicial.versao);
  const [meds, setMeds] = useState(inicial.registro.medicamentos);
  const [procs, setProcs] = useState(
    inicial.registro.procedimentos.map((p) => ({
      descricao: p.descricao,
      valor: p.valorCentavos === null ? "" : String(p.valorCentavos / 100),
    })),
  );
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const { celular } = useCasca();
  const painel = celular ? "card clin-bloco" : "d-card clin-bloco";
  async function salvar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const dados = new FormData(event.currentTarget);
    const finalizar = ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)?.value === "finalizar";
    const numero = (campo: string) => (dados.get(campo) ? Number(dados.get(campo)) : null);
    setOcupado(true);
    setErro("");
    setAviso("");
    try {
      const salvo = await api<Atendimento>(`/api/atendimentos/${inicial.consultaId}`, {
        metodo: "PUT",
        corpo: {
          queixa: dados.get("queixa"),
          observacoes: dados.get("observacoes"),
          diagnostico: dados.get("diagnostico"),
          peso: numero("peso"),
          temperatura: numero("temperatura"),
          frequenciaCardiaca: numero("frequenciaCardiaca"),
          medicamentos: meds,
          procedimentos: procs.map((p) => ({
            descricao: p.descricao,
            valorCentavos: p.valor === "" ? null : Math.round(Number(p.valor) * 100),
          })),
          versao,
          finalizar,
        },
      });
      setVersao(salvo.versao);
      setAviso(finalizar ? "Atendimento registrado." : "Rascunho salvo.");
      await atualizado();
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form aria-label="Registro do atendimento" onSubmit={salvar} className="clin-colunas">
      <div className="clin-bloco">
        <section className={painel}>
          <header>
            <small className="eyebrow">REQ 10 · Registrar atendimento</small>
            <h2>Registro clínico</h2>
          </header>
          <label>
            Queixa principal
            <input className="inp" name="queixa" defaultValue={inicial.registro.queixa} />
          </label>
          <div className="clin-vitais">
            {(
              [
                ["peso", "Peso (kg)"],
                ["temperatura", "Temperatura (°C)"],
                ["frequenciaCardiaca", "Freq. cardíaca (bpm)"],
              ] as const
            ).map(([campo, label]) => (
              <label key={campo}>
                {label}
                <input
                  className="inp"
                  type="number"
                  step={campo === "frequenciaCardiaca" ? "1" : "any"}
                  min="0"
                  name={campo}
                  defaultValue={inicial.registro[campo] ?? ""}
                />
              </label>
            ))}
          </div>
          <label>
            Exame físico e observações
            <textarea className="inp" name="observacoes" rows={3} defaultValue={inicial.registro.observacoes} />
          </label>
          <label>
            Diagnóstico
            <textarea className="inp" name="diagnostico" rows={2} defaultValue={inicial.registro.diagnostico} />
          </label>
          <fieldset className="clin-opcoes">
            <legend>Procedimentos realizados</legend>
            <div className="clin-chips">
              {procedimentosDoPrototipo.map((descricao) => {
                const selecionado = procs.some((p) => p.descricao === descricao);
                return (
                  <button
                    type="button"
                    key={descricao}
                    className={celular ? "chip" : "d-chip"}
                    aria-pressed={selecionado}
                    onClick={() =>
                      setProcs(selecionado ? procs.filter((p) => p.descricao !== descricao) : [...procs, { descricao, valor: "" }])
                    }
                  >
                    {descricao}
                  </button>
                );
              })}
            </div>
          </fieldset>
          {procs.map((p, i) => (
            <div className="clin-item" key={i}>
              <label>
                Procedimento
                <input
                  className="inp"
                  value={p.descricao}
                  required
                  onChange={(e) => setProcs(procs.map((v, j) => (i === j ? { ...v, descricao: e.target.value } : v)))}
                />
              </label>
              <label>
                Valor informado (R$, opcional)
                <input
                  className="inp"
                  value={p.valor}
                  type="number"
                  min="0"
                  step="0.01"
                  onChange={(e) => setProcs(procs.map((v, j) => (i === j ? { ...v, valor: e.target.value } : v)))}
                />
              </label>
              <button type="button" className="clin-link" onClick={() => setProcs(procs.filter((_, j) => i !== j))}>
                Remover procedimento
              </button>
            </div>
          ))}
          <button type="button" className="d-btn2" onClick={() => setProcs([...procs, { descricao: "", valor: "" }])}>
            + Adicionar procedimento
          </button>
        </section>
        <section className={painel} aria-label="Prescrição">
          <header>
            <small className="eyebrow">REQ 13 · Emitir prescrição</small>
            <h2>Prescrição</h2>
          </header>
          {meds.map((m, i) => (
            <div className="clin-item clin-medicamento" key={i}>
              {(
                [
                  ["nome", "Medicamento"],
                  ["dose", "Dosagem"],
                  ["frequencia", "Frequência"],
                  ["duracao", "Duração"],
                ] as const
              ).map(([campo, label]) => (
                <label key={campo}>
                  {label}
                  <input
                    className="inp"
                    required
                    value={m[campo]}
                    onChange={(e) => setMeds(meds.map((v, j) => (j === i ? { ...v, [campo]: e.target.value } : v)))}
                  />
                </label>
              ))}
              <button className="clin-link" type="button" onClick={() => setMeds(meds.filter((_, j) => j !== i))}>
                Remover medicamento
              </button>
            </div>
          ))}
          <button
            className="d-btn2"
            type="button"
            onClick={() => setMeds([...meds, { nome: "", dose: "", frequencia: "", duracao: "" }])}
          >
            + Adicionar medicamento
          </button>
        </section>
      </div>
      <aside className="clin-bloco">
        <section className={painel}>
          <h2>Finalizar atendimento</h2>
          <p>Ao finalizar, o registro entra no prontuário do animal.</p>
          {procs
            .filter((p) => p.descricao)
            .map((p, i) => (
              <div className="clin-valor" key={i}>
                <span>{p.descricao}</span>
                <strong>
                  {p.valor === ""
                    ? "Sem valor informado"
                    : Number(p.valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
                </strong>
              </div>
            ))}
          {erro && <p role="alert">{erro}</p>}
          {aviso && <p role="status">{aviso}</p>}
          <button className="d-btn2" disabled={ocupado} value="rascunho">
            Salvar rascunho
          </button>
          <button className="d-btn" disabled={ocupado} value="finalizar">
            Salvar e finalizar
          </button>
        </section>
        {!celular && (
          <section className={painel}>
            <h2>Últimos atendimentos</h2>
            {historico.length ? (
              historico.slice(0, 3).map((a) => (
                <div className="clin-item" key={a.consultaId}>
                  <small>
                    {dataBR(a.dataConsulta)} · {a.veterinario}
                  </small>
                  <strong>{a.registro.diagnostico}</strong>
                </div>
              ))
            ) : (
              <p>Nenhum atendimento anterior.</p>
            )}
          </section>
        )}
      </aside>
    </form>
  );
}

export function TelaAtendimento({ id }: { id: number }) {
  const { celular, permissoes } = useCasca();
  const url = `/api/atendimentos/${id}`;
  const ficha = useDados<{ consulta: ConsultaDetalhada; atendimento: Atendimento | null; hoje: string }>(
    permissoes.lerClinica ? url : null,
  );
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const c = ficha.dados?.consulta;
  const historico = useDados<Prontuario>(permissoes.lerClinica && c?.id === id ? `/api/prontuarios/${c.animalId}` : null);
  const a = ficha.dados?.atendimento;
  async function iniciar() {
    setOcupado(true);
    setErro("");
    try {
      await api(url, { metodo: "POST" });
      await ficha.recarregar();
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <>
      {celular && <TopoCelular titulo="Atendimento" />}
      <div className={celular ? "page clinica" : "clinica clin-bloco"}>
        {!permissoes.lerClinica || ficha.erro ? (
          <p role="alert">{ficha.erro || "Acesso clínico restrito."}</p>
        ) : !c || c.id !== id ? (
          <p>Carregando atendimento…</p>
        ) : (
          <>
            <header className="clin-paciente">
              <span className="pawbox">
                <Pata size={celular ? 30 : 38} color="#fff" />
              </span>
              <div>
                <small className="eyebrow">
                  {c.status} · {dataBR(c.data)} · {c.hora}
                </small>
                <h1>{c.animal.nome}</h1>
                <p>
                  {[c.animal.especie, c.animal.raca].filter(Boolean).join(" · ")} · Tutor: {c.tutor.nome} · {c.profissional.nome}
                </p>
              </div>
              <Link className="d-btn2" href={`/prontuarios/${c.animalId}`}>
                Abrir prontuário
              </Link>
            </header>
            {erro && <p role="alert">{erro}</p>}
            {a ? (
              permissoes.escreverClinica && !a.finalizadoEm ? (
                <Editor
                  key={id}
                  inicial={a}
                  atualizado={ficha.recarregar}
                  historico={historico.dados?.paciente.id === c.animalId ? historico.dados.atendimentos : []}
                />
              ) : (
                <section className="d-card clin-bloco">
                  <h2>{a.finalizadoEm ? "Atendimento registrado" : "Registro clínico"}</h2>
                  <DetalhesRegistro a={a} />
                  {a.finalizadoEm && (
                    <Link className="d-btn2" href="/agenda">
                      Voltar à agenda
                    </Link>
                  )}
                </section>
              )
            ) : (
              <section className="d-card clin-bloco">
                <h2>Atendimento da consulta {id}</h2>
                {permissoes.escreverClinica &&
                c.data === ficha.dados?.hoje &&
                ["Aguardando", "Agendada", "Confirmada", "Em atendimento"].includes(c.status) ? (
                  <button className="d-btn" disabled={ocupado} onClick={iniciar}>
                    Iniciar atendimento
                  </button>
                ) : (
                  <p>Esta consulta não possui ficha clínica aberta.</p>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </>
  );
}
