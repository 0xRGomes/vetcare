"use client";
import { useState, type FormEvent } from "react";
import { dataBR } from "@/lib/datas";
import { FORMAS, type Cobranca, type Forma } from "@/server/domain/financeiro";
import { api, mensagemDe } from "../../api";
import { dinheiro, lerCentavos } from "./valores";

export function DetalheCobranca({ c, atualizar }: { c: Cobranca; atualizar: () => Promise<void> }) {
  const [forma, setForma] = useState<Forma | null>(null);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const url = `/api/financeiro/cobrancas/${c.id}`;
  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    setErro("");
    setOcupado(true);
    try {
      if (c.itens.some((i) => i.valorCentavos === null)) {
        const itens = c.itens.flatMap((item, indice) =>
          item.valorCentavos === null ? [{ indice, valor: lerCentavos(dados.get("item-" + indice)) }] : [],
        );
        await api(url, { metodo: "PATCH", corpo: { itens } });
      } else {
        await api(url, { metodo: "POST", corpo: { forma, valor: c.total, confirmado: dados.get("confirmado") === "on" } });
      }
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      await atualizar();
      setOcupado(false);
    }
  }
  const incompleto = c.itens.some((i) => i.valorCentavos === null);
  return (
    <form className="fin-stack" onSubmit={salvar}>
      <div>
        <div className="eyebrow">{c.pagamento ? "Recebimento registrado" : "Registrar pagamento"}</div>
        <h2>
          {c.animal} · {c.tutor}
        </h2>
        <small>
          Atendimento #{c.id} · {dataBR(c.data)}
        </small>
      </div>
      <div className="fin-linha">
        <span>Consulta</span>
        <strong>{c.tarifa === null ? "Tarifa pendente" : dinheiro(c.tarifa)}</strong>
      </div>
      {c.itens.map((item, i) => (
        <div className="fin-linha" key={i}>
          {item.valorCentavos === null ? (
            <label>
              {item.descricao} (R$)
              <input className="inp" name={"item-" + i} inputMode="decimal" required />
            </label>
          ) : (
            <>
              <span>{item.descricao}</span>
              <strong>{dinheiro(item.valorCentavos)}</strong>
            </>
          )}
        </div>
      ))}
      <strong className="fin-total">{c.total === null ? "Precificação pendente" : dinheiro(c.total)}</strong>
      {c.tarifa === null && <p>A administração precisa configurar a tarifa de consulta.</p>}
      {c.pagamento ? (
        <>
          <p>
            Pago por {c.pagamento.forma} em {dataBR(c.pagamento.data)}. Registrado por {c.pagamento.responsavel}.
          </p>
          <a className="d-btn2" href={url + "/recibo"}>
            Baixar recibo em PDF
          </a>
        </>
      ) : incompleto ? (
        <button className="d-btn" disabled={ocupado}>
          Salvar valores
        </button>
      ) : (
        c.total !== null && (
          <>
            <fieldset>
              <legend>Forma de pagamento</legend>
              <div className="fin-opcoes">
                {FORMAS.map((f) => (
                  <button className="d-btn2" key={f} type="button" aria-pressed={forma === f} onClick={() => setForma(f)}>
                    {f}
                  </button>
                ))}
              </div>
            </fieldset>
            <label>
              <input type="checkbox" name="confirmado" required /> Confirmo que recebi o valor integral.
            </label>
            <button className="d-btn" disabled={ocupado || !forma}>
              Confirmar pagamento
            </button>
          </>
        )
      )}
      {erro && <p role="alert">{erro}</p>}
    </form>
  );
}
