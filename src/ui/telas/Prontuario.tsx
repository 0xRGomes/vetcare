"use client";
import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { dataBR } from "@/lib/datas";
import type { Atendimento, Prontuario } from "@/server/domain/clinica";
import { TopoCelular, useCasca } from "../Casca";
import { useDados } from "../useDados";
import { api, mensagemDe } from "../api";

export function DetalhesRegistro({ a }: { a: Atendimento }) {
  const r = a.registro;
  return (
    <div className="clin-bloco">
      <dl>
        {[
          ["Queixa principal", r.queixa],
          ["Observações", r.observacoes],
          ["Diagnóstico", r.diagnostico],
          ["Peso (kg)", r.peso],
          ["Temperatura (°C)", r.temperatura],
          ["Frequência cardíaca (bpm)", r.frequenciaCardiaca],
        ].map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v || "Não informado"}</dd>
          </div>
        ))}
      </dl>
      {r.procedimentos.length > 0 && (
        <div>
          <h3>Procedimentos</h3>
          <ul>
            {r.procedimentos.map((p, i) => (
              <li key={i}>
                {p.descricao}
                {p.valorCentavos !== null &&
                  ` · ${(p.valorCentavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`}
              </li>
            ))}
          </ul>
        </div>
      )}
      <Receita a={a} />
    </div>
  );
}

function Receita({ a }: { a: Atendimento }) {
  if (!a.registro.medicamentos.length) return null;
  return (
    <div>
      <h3>Medicamentos</h3>
      <ul>
        {a.registro.medicamentos.map((m, i) => (
          <li key={i}>
            {m.nome} · {m.dose} · {m.frequencia} · {m.duracao}
          </li>
        ))}
      </ul>
      {a.finalizadoEm && (
        <a href={`/api/atendimentos/${a.consultaId}/prescricao`} className="d-btn2">
          Baixar prescrição em PDF
        </a>
      )}
    </div>
  );
}

export function TelaProntuario({ id }: { id: number }) {
  const { celular, permissoes } = useCasca();
  const { dados, erro, recarregar } = useDados<Prontuario>(permissoes.lerClinica ? `/api/prontuarios/${id}` : null);
  const router = useRouter();
  const secoes = { Histórico: "historico", Vacinas: "vacinas", Prescrições: "prescricoes" } as const;
  const parametro = useSearchParams().get("aba");
  const aba = Object.entries(secoes).find(([, valor]) => parametro === valor)?.[0] ?? "Histórico";
  const [falha, setFalha] = useState("");
  const [ocupado, setOcupado] = useState(false);
  async function vacinar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const campos = Object.fromEntries(new FormData(form));
    setOcupado(true);
    setFalha("");
    try {
      await api(`/api/prontuarios/${id}/vacinas`, {
        metodo: "POST",
        corpo: { ...campos, proximaDose: campos.proximaDose || null },
      });
      form.reset();
      await recarregar();
    } catch (e) {
      setFalha(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }
  const p = dados?.paciente;
  const proxima = dados?.vacinas
    .filter((v) => v.proximaDose && v.proximaDose >= dados.hoje)
    .sort((a, b) => a.proximaDose!.localeCompare(b.proximaDose!))[0];
  const peso = dados?.atendimentos.find((a) => a.registro.peso !== null)?.registro.peso;
  return (
    <>
      {celular && <TopoCelular titulo="Prontuário" />}
      <div className={celular ? "page clinica" : "clinica clin-bloco"}>
        {!permissoes.lerClinica || erro ? (
          <p role="alert">{erro || "Acesso clínico restrito."}</p>
        ) : !dados || !p || p.id !== id ? (
          <p>Carregando prontuário…</p>
        ) : (
          <>
            <header>
              <small className="eyebrow">REQ 11 · Prontuário · REQ 12 · Vacinação</small>
              <h1>Prontuário de {p.nome}</h1>
              <p>
                {p.especie} · {p.raca} · Nasc. {dataBR(p.nascimento)} · Tutor: {p.tutor}
              </p>
            </header>
            <div className="clin-nota">Os acessos e as alterações deste prontuário são registrados na auditoria.</div>
            <div className="clin-indicadores">
              {[
                ["Último peso", peso ? peso + " kg" : "Sem registro"],
                ["Atendimentos", dados.atendimentos.length],
                ["Próxima vacina", proxima ? proxima.nome + " · " + dataBR(proxima.proximaDose!) : "Sem previsão"],
              ].map(([k, v]) => (
                <div className="d-card" key={k}>
                  <small>{k}</small>
                  <h2>{v}</h2>
                </div>
              ))}
            </div>
            <div className={celular ? "seg" : "clin-abas"} role="group" aria-label="Seções do prontuário">
              {Object.entries(secoes).map(([t, valor]) => (
                <button
                  key={t}
                  aria-pressed={t === aba}
                  onClick={() => router.push(`/prontuarios/${id}?aba=${valor}`, { scroll: false })}
                >
                  {t}
                </button>
              ))}
            </div>
            {aba === "Histórico" && (
              <section className="clin-bloco">
                <h2>Histórico de atendimentos</h2>
                {!dados.atendimentos.length && <p>Nenhum atendimento finalizado.</p>}
                {dados.atendimentos.map((a) => (
                  <details className="d-card" key={a.consultaId}>
                    <summary>
                      <small>{dataBR(a.dataConsulta)}</small>
                      <strong>{a.registro.diagnostico}</strong>
                      <span>{a.veterinario}</span>
                    </summary>
                    <DetalhesRegistro a={a} />
                  </details>
                ))}
              </section>
            )}
            {aba === "Vacinas" && (
              <div className="clin-colunas">
                <section className="d-card clin-bloco">
                  <h2>Histórico de vacinação</h2>
                  {!dados.vacinas.length && <p>Nenhuma aplicação registrada.</p>}
                  {!celular && dados.vacinas.length > 0 ? (
                    <div className="clin-carteira">
                      <table>
                        <thead>
                          <tr>
                            {["Vacina", "Aplicação", "Lote", "Próxima dose", "Veterinário"].map((t) => (
                              <th key={t}>{t}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {dados.vacinas.map((v) => (
                            <tr key={v.id}>
                              <td>{v.nome}</td>
                              <td>{dataBR(v.aplicacao)}</td>
                              <td>{v.lote}</td>
                              <td>{v.proximaDose ? dataBR(v.proximaDose) : "Sem previsão"}</td>
                              <td>{v.veterinario}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    dados.vacinas.map((v) => (
                      <article className="clin-item" key={v.id}>
                        <h3>{v.nome}</h3>
                        <p>
                          Aplicação: {dataBR(v.aplicacao)} · Lote: {v.lote}
                        </p>
                        <p>
                          {v.veterinario} · Próxima dose: {v.proximaDose ? dataBR(v.proximaDose) : "Sem previsão"}
                        </p>
                      </article>
                    ))
                  )}
                </section>
                {permissoes.escreverClinica && p.ativo && (
                  <form className="d-card clin-bloco" onSubmit={vacinar}>
                    <h2>Registrar vacinação</h2>
                    <label>
                      Tipo da vacina
                      <input className="inp" name="nome" required />
                    </label>
                    <label>
                      Data de aplicação
                      <input className="inp" name="aplicacao" type="date" min={p.nascimento} max={dados.hoje} required />
                    </label>
                    <label>
                      Lote
                      <input className="inp" name="lote" required />
                    </label>
                    <label>
                      Previsão da próxima dose
                      <input className="inp" name="proximaDose" type="date" />
                    </label>
                    {falha && <p role="alert">{falha}</p>}
                    <button className="d-btn" disabled={ocupado}>
                      Registrar vacina
                    </button>
                  </form>
                )}
              </div>
            )}
            {aba === "Prescrições" && (
              <section className="clin-bloco">
                <h2>Prescrições anteriores</h2>
                {!dados.atendimentos.some((a) => a.registro.medicamentos.length) && <p>Nenhuma prescrição emitida.</p>}
                {dados.atendimentos
                  .filter((a) => a.registro.medicamentos.length)
                  .map((a) => (
                    <article className="d-card clin-bloco" key={a.consultaId}>
                      <h3>
                        {dataBR(a.dataConsulta)} · {a.veterinario}
                      </h3>
                      <p>{a.registro.diagnostico}</p>
                      <Receita a={a} />
                    </article>
                  ))}
              </section>
            )}
          </>
        )}
      </div>
    </>
  );
}
