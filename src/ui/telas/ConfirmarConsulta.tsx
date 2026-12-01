"use client";
import { useEffect, useState } from "react";
import { api, mensagemDe } from "../api";
import { MolduraDeAcesso } from "../MolduraDeAcesso";
import { dataBR } from "@/lib/datas";

type Consulta = { animal: string; data: string; hora: string; status: string; confirmavel: boolean };
function consultar(confirmar: boolean) {
  return api<Consulta>("/api/confirmar-consulta", { metodo: "POST", corpo: { token: location.hash.slice(1), confirmar } });
}
export function ConfirmarConsulta() {
  const [consulta, setConsulta] = useState<Consulta>();
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    void consultar(false).then(setConsulta, (e) => setErro(mensagemDe(e)));
  }, []);
  async function confirmar() {
    setOcupado(true);
    setErro("");
    try {
      setConsulta(await consultar(true));
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <MolduraDeAcesso>
      {(celular) => (
        <section className={celular ? "stack" : "lg-form"}>
          <h1>Confirmação de consulta</h1>
          {erro && <p role="alert">{erro}</p>}
          {!consulta && !erro && <p>Carregando consulta…</p>}
          {consulta && (
            <>
              <p>
                <strong>{consulta.animal}</strong> · {dataBR(consulta.data)} às {consulta.hora}
              </p>
              <p role="status">{consulta.status === "Confirmada" ? "Consulta confirmada." : consulta.status}</p>
              {consulta.confirmavel && (
                <button className={celular ? "btn" : "entrar"} disabled={ocupado} onClick={confirmar}>
                  Confirmar consulta
                </button>
              )}
              {!consulta.confirmavel && consulta.status !== "Confirmada" && (
                <p>Esta consulta não está disponível para confirmação.</p>
              )}
            </>
          )}
        </section>
      )}
    </MolduraDeAcesso>
  );
}
