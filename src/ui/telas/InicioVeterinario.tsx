"use client";

import { SaudacaoInicio } from "../SaudacaoInicio";
import { AvatarHome } from "../AvatarHome";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { dataMedia, dataPorExtenso } from "@/lib/datas";
import type { AgendaQueryEngine } from "@/server/app/agendamento/AgendaQueryEngine";
import { api, mensagemDe } from "../api";
import { TopoCelular, useCasca } from "../Casca";
import { corDoStatus } from "../status";
import { useDados } from "../useDados";

function prioridade(status: string) {
  if (status === "Em atendimento") return 0;
  if (status === "Aguardando") return 1;
  return 2;
}

export function InicioVeterinario() {
  const { celular, sessao } = useCasca();
  const router = useRouter();
  const { dados, erro, recarregar } = useDados<ReturnType<AgendaQueryEngine["resumoDoVeterinario"]>>("/api/inicio/veterinario", 30_000);
  const [abrindo, setAbrindo] = useState<number | null>(null);
  const [falha, setFalha] = useState("");
  async function iniciar(id: number) {
    setAbrindo(id);
    setFalha("");
    try {
      await api(`/api/atendimentos/${id}`, { metodo: "POST" });
      router.push(`/atendimentos/${id}`);
    } catch (e) {
      setFalha(mensagemDe(e));
      await recarregar();
    } finally {
      setAbrindo(null);
    }
  }
  const indicadores = dados ? [
    ["Consultas de hoje", dados.total], ["Pacientes aguardando", dados.aguardando],
    ["Atendimentos em andamento", dados.emAtendimento], ["Atendimentos concluídos", dados.concluidos],
  ] as const : [];
  const consultas = dados?.consultas.slice().sort((a,b) => prioridade(a.status) - prioridade(b.status) || a.hora.localeCompare(b.hora));
  return <>
    {celular && <TopoCelular titulo="Início" direita={<AvatarHome nome={sessao.nome} />} />}
    <div className={celular ? "page vet-home" : "vet-home"}>
      <header className={celular ? "" : "d-head"}>
        <div><div className="eyebrow">{dados ? (celular ? dataMedia(dados.hoje) : dataPorExtenso(dados.hoje)).replace(",", " ·") : " "}</div>
          <SaudacaoInicio nome={sessao.nome} hora={dados?.horaAtual} celular={celular} /></div>
        <Link className={celular ? "btn2" : "d-btn2"} href="/agenda">Ver agenda completa</Link>
      </header>
      {(erro || falha) && <p role="alert">{erro || falha}</p>}
      {!dados && !erro && <p>Carregando consultas…</p>}
      {dados && <>
        <section className={celular ? "kpis" : "d-kpis"} aria-label="Indicadores do dia">
          {indicadores.map(([titulo,valor]) => <div className={celular ? "kpi" : "d-kpi"} key={titulo}><span>{titulo}</span><b>{valor}</b></div>)}
        </section>
        <section className={celular ? "card" : "d-card"} aria-label="Consultas do dia">
          <h2 className="h2">Consultas do dia</h2>
          {!consultas?.length ? <p>Nenhuma consulta na sua agenda para hoje.</p> :
            <ul className={celular ? "list" : "d-list"}>{consultas.map(c => {
              const ficha = `/atendimentos/${c.id}`;
              return <li key={c.id} className={celular ? "li" : ""} data-prioritaria={prioridade(c.status) < 2}>
                <time className="mono">{c.hora}</time>
                <div className="vet-home-paciente"><strong>{c.animal.nome}</strong><div>Tutor: {c.tutor.nome} · {c.motivo}</div></div>
                <span className="pill" style={corDoStatus(c.status)}>{c.status}</span>
                {c.status !== "Cancelada" && <div className="vet-home-acoes">
                  <Link className={celular ? "btn2 sm" : "d-btn2"} href={ficha}>
                    {c.status === "Em atendimento" ? "Continuar atendimento" : c.status === "Concluída" ? "Consultar registro" : "Abrir ficha"}
                  </Link>
                  {["Agendada","Confirmada","Aguardando"].includes(c.status) &&
                    <button className={celular ? "btn sm" : "d-btn"} disabled={abrindo !== null} onClick={() => iniciar(c.id)}>
                      {abrindo === c.id ? "Iniciando…" : "Iniciar atendimento"}
                    </button>}
                </div>}
              </li>;
            })}</ul>}
        </section>
      </>}
    </div>
  </>;
}
