import { dataCurta } from "@/lib/datas";
import type { Periodo } from "@/server/domain/financeiro";
import type { DashboardService } from "@/server/app/financeiro/DashboardService";
import { dinheiro } from "./valores";
export type Painel = ReturnType<DashboardService["consultar"]>;
function barrasDeReceita(d: Painel, periodo: Periodo, fuso: string) {
  if (periodo === "Hoje") {
    const hora = new Intl.DateTimeFormat("pt-BR", { timeZone: fuso, hour: "2-digit", hourCycle: "h23" });
    const turnos = Array.from({ length: 12 }, (_, i) => ({ rotulo: String(2 * i).padStart(2, "0") + "h", valor: 0 }));
    let primeiro = 4,
      ultimo = 8;
    for (const { pagamento } of d.cobrancas) {
      if (!pagamento || pagamento.data !== d.hoje) continue;
      const faixa = Math.floor(Number(hora.format(new Date(pagamento.instante))) / 2);
      turnos[faixa].valor += pagamento.valor;
      primeiro = Math.min(primeiro, faixa);
      ultimo = Math.max(ultimo, faixa);
    }
    return turnos.slice(primeiro, ultimo + 1);
  }
  if (periodo === "Mês") {
    const semanas: { rotulo: string; valor: number }[] = [];
    for (const dia of d.receita) {
      const numero = Math.floor((Number(dia.data.slice(-2)) - 1) / 7);
      semanas[numero] ??= { rotulo: "S" + (numero + 1), valor: 0 };
      semanas[numero].valor += dia.valor;
    }
    return semanas;
  }
  return d.receita.map((dia) => ({ rotulo: dataCurta(dia.data), valor: dia.valor }));
}

export function Indicadores({ d, celular, periodo, fuso }: { d: Painel; celular: boolean; periodo: Periodo; fuso: string }) {
  const barras = barrasDeReceita(d, periodo, fuso);
  const maximo = Math.max(1, ...barras.map((b) => b.valor));
  const kpis = [
    ["Valores recebidos", dinheiro(d.recebido)],
    ["Atendimentos realizados", d.atendimentos],
    ["Ticket médio", d.ticket === null ? "—" : dinheiro(d.ticket)],
    ["A receber", dinheiro(d.aReceber)],
  ];
  return (
    <>
      <section className={celular ? "kpis" : "d-kpis"} aria-label="Indicadores">
        {kpis.map(([nome, v]) => (
          <div className={celular ? "kpi" : "d-kpi"} key={nome}>
            <span>{nome}</span>
            <b>{v}</b>
          </div>
        ))}
      </section>
      {d.semPreco > 0 && <p role="status">{d.semPreco} cobrança(s) com precificação pendente fora do total a receber.</p>}
      <div className="fin-colunas">
        <section className="d-card fin-stack">
          <h2>Receita · {periodo === "Hoje" ? "hoje por turno" : periodo === "Semana" ? "semana por dia" : "mês por semana"}</h2>
          {d.recebido === 0 ? (
            <p>Nenhuma receita positiva no período.</p>
          ) : (
            <div className="fin-barras" tabIndex={0} aria-label="Recebimentos no período">
              {barras.map((b) => (
                <div key={b.rotulo} className="fin-barra">
                  <small title={dinheiro(b.valor)}>{celular ? (b.valor / 100).toLocaleString("pt-BR") : dinheiro(b.valor)}</small>
                  <i style={{ height: ((celular ? 110 : 170) * b.valor) / maximo }} />
                  <small>{b.rotulo}</small>
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="d-card fin-stack">
          <h2>Formas de pagamento</h2>
          {d.recebido === 0 ? (
            <p>Sem valores recebidos para distribuir.</p>
          ) : (
            d.formas.map(({ forma, valor }) => (
              <div key={forma} className="fin-metodo">
                <div className="fin-linha">
                  <span>{forma}</span>
                  <span>{((100 * valor) / d.recebido).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</span>
                </div>
                <progress aria-label={forma} max={d.recebido} value={valor} />
              </div>
            ))
          )}
        </section>
      </div>
    </>
  );
}
