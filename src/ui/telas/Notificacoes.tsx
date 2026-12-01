"use client";
import { useState } from "react";
import type { Tipo, Envio } from "@/server/app/notificacoes/NotificationService";
import { api, mensagemDe } from "../api";
import { TopoCelular, useCasca } from "../Casca";
import { useDados } from "../useDados";

const rotulos: Record<Tipo, string> = {
  agendamento: "Consulta agendada",
  cancelamento: "Consulta cancelada",
  consulta: "Lembrete de consulta · 24 horas",
  vacina: "Lembrete de vacinação · 7 dias",
};
const rota = "/api/notificacoes";

export function Notificacoes({ administrador }: { administrador: boolean }) {
  const { celular } = useCasca();
  const painel = useDados<{ envios: Envio[]; regras: { tipo: Tipo; ativa: number }[] }>(rota, 10000);
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  async function atualizar(metodo: "POST" | "PATCH", corpo: object) {
    setOcupado(true);
    setAviso("");
    setErro("");
    try {
      await api(rota, { metodo, corpo });
      await painel.recarregar();
      setAviso(metodo === "POST" ? "Reenvio colocado na fila." : "Regra atualizada.");
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <>
      {celular && <TopoCelular titulo="Notificações" />}
      <div className={celular ? "page stack" : "financeiro"}>
        <header className="d-head">
          {!celular && <h1>Notificações</h1>}
          <p className="sub">Avisos por e-mail sobre consultas e vacinação.</p>
        </header>
        {(erro || painel.erro) && <p role="alert">{erro || painel.erro}</p>}
        {aviso && <p role="status">{aviso}</p>}
        {painel.dados && (
          <>
            <section className={celular ? "card stack" : "d-card fin-stack"} aria-label="Envios automáticos">
              <h2>Envios automáticos</h2>
              {painel.dados.regras.map((r) => (
                <div className="fin-linha" key={r.tipo}>
                  {administrador ? (
                    <label className="check">
                      <input
                        type="checkbox"
                        role="switch"
                        checked={!!r.ativa}
                        disabled={ocupado}
                        onChange={(e) => void atualizar("PATCH", { tipo: r.tipo, ativa: e.target.checked })}
                      />{" "}
                      {rotulos[r.tipo]}
                    </label>
                  ) : (
                    <>
                      <b>{rotulos[r.tipo]}</b>
                      <span>{r.ativa ? "Ativo" : "Pausado"}</span>
                    </>
                  )}
                </div>
              ))}
            </section>
            <section className={celular ? "card stack" : "d-card fin-stack"} aria-label="Fila de envio">
              <h2>Fila de envio</h2>
              {!painel.dados.envios.length && <p>Nenhum envio registrado.</p>}
              {painel.dados.envios.map((e) => (
                <article className="fin-cartao" key={e.id}>
                  <b>{rotulos[e.tipo]}</b>
                  <span>
                    {e.animal} · {e.tutor}
                  </span>
                  <span>
                    {e.estado} · {e.tentativas} tentativa(s)
                  </span>
                  {e.estado === "Falhou" && (
                    <div>
                      <button className="d-btn2" disabled={ocupado} onClick={() => void atualizar("POST", { id: e.id })}>
                        Reenviar
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </section>
          </>
        )}
      </div>
    </>
  );
}
