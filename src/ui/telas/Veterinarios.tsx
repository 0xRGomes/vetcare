"use client";

// REQ 06 — Manter veterinários e seus horários de atendimento.

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { api, mensagemDe } from "../api";
import { TopoCelular, useCasca } from "../Casca";
import { CAMINHOS, Traco } from "../icones";
import { iniciais } from "../status";
import type { Profissional } from "../tipos";
import { useDados } from "../useDados";

const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const ORDEM_DIAS = [1, 2, 3, 4, 5, 6, 0];
const descreverHorario = (hora: string) => hora.replace(/:00$/, "h");
const HORARIO_INICIAL = { horaInicio: "08:00", horaFim: "17:00" };

interface Aviso {
  destino: string;
  texto: string;
  senha?: { nome: string; email: string; valor: string };
}

let avisoLembrado: Aviso | null = null;

function FormularioVeterinario({
  profissional,
  celular,
  podeGerenciar,
  aoConcluir,
}: {
  profissional: Profissional | null;
  celular: boolean;
  podeGerenciar: boolean;
  aoConcluir: (aviso: Aviso) => Promise<void>;
}) {
  const novo = profissional === null;
  const [nome, setNome] = useState(profissional?.nome ?? "");
  const [crmv, setCrmv] = useState(profissional?.crmv ?? "");
  const [especialidade, setEspecialidade] = useState(profissional?.especialidade ?? "");
  const [dias, setDias] = useState<number[]>(profissional?.dias ?? [1, 2, 3, 4, 5]);
  const [horaInicio, setHoraInicio] = useState(profissional?.horaInicio ?? HORARIO_INICIAL.horaInicio);
  const [horaFim, setHoraFim] = useState(profissional?.horaFim ?? HORARIO_INICIAL.horaFim);
  const [email, setEmail] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [confirmandoRemocao, setConfirmandoRemocao] = useState(false);
  const [restaurarAcesso, setRestaurarAcesso] = useState(false);

  async function salvar(event: FormEvent) {
    event.preventDefault();
    if (nome.trim().length < 3) return setErro("Informe o nome completo do veterinário.");
    if (!crmv.trim()) return setErro("Informe o CRMV.");
    if (!especialidade.trim()) return setErro("Informe a especialidade.");
    if (!dias.length) return setErro("Selecione ao menos um dia de atendimento.");
    if (!horaInicio || !horaFim || horaInicio >= horaFim) return setErro("Informe um horário de atendimento válido.");
    if (novo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setErro("Informe um e-mail de acesso válido.");

    setSalvando(true);
    setErro("");
    try {
      const corpo = { nome, crmv, especialidade, dias, horaInicio, horaFim, ...(novo ? { email } : {}) };
      if (novo) {
        const resultado = await api<{ profissional: Profissional; senhaProvisoria: string }>("/api/profissionais", { metodo: "POST", corpo });
        await aoConcluir({
          destino: `/veterinarios/${resultado.profissional.id}`,
          texto: "Veterinário cadastrado. A conta de acesso também foi criada.",
          senha: { nome: resultado.profissional.nome, email, valor: resultado.senhaProvisoria },
        });
      } else {
        const resultado = await api<{ profissional: Profissional }>(`/api/profissionais/${profissional.id}`, { metodo: "PUT", corpo });
        await aoConcluir({ destino: `/veterinarios/${resultado.profissional.id}`, texto: "Cadastro atualizado." });
      }
    } catch (falha) {
      setErro(mensagemDe(falha));
    } finally {
      setSalvando(false);
    }
  }

  async function remover() {
    if (!profissional) return;
    setSalvando(true);
    setErro("");
    try {
      await api(`/api/profissionais/${profissional.id}`, { metodo: "DELETE" });
      await aoConcluir({ destino: "/veterinarios", texto: "Veterinário removido da agenda; o histórico foi preservado." });
    } catch (falha) {
      setErro(mensagemDe(falha));
    } finally {
      setSalvando(false);
    }
  }

  async function reativar(evento: FormEvent) {
    evento.preventDefault();
    if (!profissional) return;
    setSalvando(true);
    setErro("");
    try {
      await api(`/api/profissionais/${profissional.id}`, { metodo: "PATCH", corpo: { restaurarAcesso } });
      await aoConcluir({
        destino: "/veterinarios",
        texto: restaurarAcesso ? "Veterinário reativado com o acesso vinculado." : "Veterinário reativado na agenda.",
      });
    } catch (falha) {
      setErro(mensagemDe(falha));
    } finally {
      setSalvando(false);
    }
  }

  const botoesDeDias = (
    <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
      <legend className="lbl" style={{ marginBottom: 8 }}>Dias de atendimento</legend>
      <div className="vet-dias">
        {ORDEM_DIAS.map((indice) => (
          <button
            key={indice}
            type="button"
            disabled={salvando}
            aria-pressed={dias.includes(indice)}
            onClick={() => setDias((anteriores) => anteriores.includes(indice) ? anteriores.filter((d) => d !== indice) : [...anteriores, indice].sort((a, b) => a - b))}
          >
            {DIAS[indice]}
          </button>
        ))}
      </div>
    </fieldset>
  );

  const campos = (
    <>
      <div className="field">
        <label className="lbl" htmlFor="veterinario-nome">Nome completo</label>
        <input className="inp" id="veterinario-nome" placeholder="Nome e sobrenome" autoComplete="name" value={nome} onChange={(event) => setNome(event.target.value)} disabled={!podeGerenciar || salvando} />
      </div>
      <div className="grid2 vet-dados-profissionais">
        <div className="field">
          <label className="lbl" htmlFor="veterinario-crmv">CRMV</label>
          <input className="inp" id="veterinario-crmv" placeholder="00000" autoComplete="off" value={crmv} onChange={(event) => setCrmv(event.target.value)} disabled={!podeGerenciar || salvando} />
        </div>
        <div className="field">
          <label className="lbl" htmlFor="veterinario-especialidade">Especialidade</label>
          <input className="inp" id="veterinario-especialidade" placeholder="Ex.: Clínica geral" autoComplete="off" value={especialidade} onChange={(event) => setEspecialidade(event.target.value)} disabled={!podeGerenciar || salvando} />
        </div>
      </div>
      {novo && (
        <div className="field">
          <label className="lbl" htmlFor="veterinario-email">E-mail de acesso</label>
          <input className="inp" id="veterinario-email" placeholder="nome@clinica.com.br" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} disabled={!podeGerenciar || salvando} />
          <span className="small muted">Será criada uma conta com perfil Veterinário e senha provisória.</span>
        </div>
      )}
      {botoesDeDias}
      <div className="grid2">
        <div className="field">
          <label className="lbl" htmlFor="veterinario-inicio">Início</label>
          <input className="inp" id="veterinario-inicio" type="time" value={horaInicio} onChange={(event) => setHoraInicio(event.target.value)} disabled={!podeGerenciar || salvando} />
        </div>
        <div className="field">
          <label className="lbl" htmlFor="veterinario-fim">Fim</label>
          <input className="inp" id="veterinario-fim" type="time" value={horaFim} onChange={(event) => setHoraFim(event.target.value)} disabled={!podeGerenciar || salvando} />
        </div>
      </div>
      {erro && <span role="alert" className="alert">{erro}</span>}
      {podeGerenciar && !celular && (
        <div className="d-actions vet-salvar">
          <button type="submit" className="d-btn" disabled={salvando}>
            {salvando ? "Salvando…" : novo ? "Cadastrar veterinário" : "Salvar alterações"}
          </button>
          {!novo && (
            <Link className="d-btn2" href="/veterinarios">
              Cancelar
            </Link>
          )}
        </div>
      )}
      {!novo && podeGerenciar && (
        <div className="vet-remocao">
          {!confirmandoRemocao ? (
            <button type="button" className={celular ? "btnd" : "d-btnd"} disabled={salvando} onClick={() => setConfirmandoRemocao(true)}>
              Remover da agenda
            </button>
          ) : (
            <div className="danger">
              <strong>Remover {profissional.nome} da agenda?</strong>
              <span className="small">O acesso do veterinário será desativado. O histórico será mantido. Aguarde o fim dos atendimentos em andamento e cancele as consultas futuras antes de remover.</span>
              <div className="vet-confirmacao">
                <button type="button" className={celular ? "btn2" : "d-btn2"} disabled={salvando} onClick={() => setConfirmandoRemocao(false)}>Manter</button>
                <button type="button" className={celular ? "btnD" : "d-btnD"} disabled={salvando} onClick={() => void remover()}>
                  {salvando ? "Removendo…" : "Confirmar remoção"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );

  if (profissional && !profissional.ativo) {
    return (
      <form className="vet-form" aria-label="Reativar veterinário" onSubmit={reativar}>
        <p><strong>{profissional.nome}</strong> · CRMV {profissional.crmv} · Inativo</p>
        <label className="vet-check">
          <input type="checkbox" checked={restaurarAcesso} disabled={salvando} onChange={(evento) => setRestaurarAcesso(evento.target.checked)} />
          Restaurar também o acesso da conta vinculada
        </label>
        {erro && <span role="alert" className="alert">{erro}</span>}
        <button type="submit" className={celular ? "btn" : "d-btn"} disabled={salvando}>
          {salvando ? "Reativando…" : "Reativar veterinário"}
        </button>
      </form>
    );
  }

  if (celular) {
    return (
      <>
        <form id="form-veterinario" className="vet-form" aria-label={novo ? "Cadastrar veterinário" : `Editar ${profissional?.nome ?? "veterinário"}`} noValidate onSubmit={salvar}>
          {campos}
        </form>
        {podeGerenciar && <div className="ctabar"><button type="submit" form="form-veterinario" className="btn" disabled={salvando}>{salvando ? "Salvando…" : novo ? "Cadastrar veterinário" : "Salvar alterações"}</button></div>}
      </>
    );
  }

  return (
    <form className="vet-form" aria-label={novo ? "Cadastrar veterinário" : `Editar ${profissional?.nome ?? "veterinário"}`} noValidate onSubmit={salvar}>
      {campos}
    </form>
  );
}

export function Veterinarios() {
  const { celular, permissoes } = useCasca();
  const router = useRouter();
  const params = useParams<{ rota?: string[] }>();
  const [parte] = params.rota ?? [];
  const novo = parte === "novo";
  const editando = !!parte && !novo;
  const id = editando ? Number(parte) : null;
  const caminho = "/veterinarios" + (parte ? `/${parte}` : "");
  const podeGerenciar = permissoes.gerenciarVeterinarios;
  const dados = useDados<{ profissionais: Profissional[] }>(podeGerenciar ? "/api/profissionais?incluirInativos=1" : "/api/profissionais");
  const profissional = id && Number.isInteger(id) ? dados.dados?.profissionais.find((p) => p.id === id) ?? null : null;
  const [aviso, definirAviso] = useState<Aviso | null>(() => avisoLembrado?.destino === caminho ? avisoLembrado : null);
  const msg = aviso?.destino === caminho ? aviso : null;

  useEffect(() => {
    if (msg && avisoLembrado === msg) avisoLembrado = null;
  }, [msg]);

  async function concluir(resultado: Aviso) {
    await dados.recarregar();
    definirAviso(resultado);
    if (resultado.destino !== caminho) {
      avisoLembrado = resultado;
      router.push(resultado.destino);
    }
  }

  const notificacoes = (
    <>
      {msg && <div role="status" className="msg">{msg.texto}</div>}
      {msg?.senha && (
        <div className="senha-provisoria" role="status">
          <span>Senha provisória de {msg.senha.nome} ({msg.senha.email})</span>
          <code>{msg.senha.valor}</code>
          <small>Anote e informe ao veterinário agora: ela não será exibida novamente. No primeiro acesso, ele definirá a própria senha.</small>
        </div>
      )}
    </>
  );

  const titulo = editando ? profissional?.ativo === false ? "Reativar veterinário" : "Editar veterinário" : "Cadastrar veterinário";
  const voltar = (
    <Link className="iconbtn" href="/veterinarios" aria-label="Voltar para a lista">
      <Traco d={CAMINHOS.voltar} size={24} largura={2.2} />
    </Link>
  );
  const acessoNegado = !podeGerenciar && !!parte;
  const formulario = podeGerenciar && (
    editando && !profissional
      ? <p className="muted">{dados.erro || (dados.carregando ? "Carregando veterinário…" : "Veterinário não encontrado.")}</p>
      : <FormularioVeterinario key={`${caminho}:${profissional?.ativo ?? "novo"}`} profissional={profissional} celular={celular} podeGerenciar={podeGerenciar} aoConcluir={concluir} />
  );

  const lista = dados.dados?.profissionais ?? [];
  const equipe = (
    <section className="vet-equipe" aria-label="Equipe de veterinários">
      {dados.dados && lista.length === 0 && <p className={celular ? "vazio" : "d-vazio"}>Nenhum veterinário cadastrado.</p>}
      {lista.map((p) => {
        const acao = p.ativo ? "Editar" : "Reativar";
        const dias = ORDEM_DIAS.filter((dia) => p.dias.includes(dia)).map((dia) => DIAS[dia]).join(", ");
        const horario = `${descreverHorario(p.horaInicio)}–${descreverHorario(p.horaFim)}`;
        return (
          <article key={p.id} className={`${celular ? "card" : "d-card"} vet-cartao`} data-ativo={p.ativo} data-selecionado={p.id === id}>
            <div className="vet-identificacao">
              <span className="vet-avatar" aria-hidden="true">{iniciais(p.nome)}</span>
              <div>
                <h2>{p.nome}</h2>
                <div className="mono small muted">CRMV {p.crmv}</div>
              </div>
              {celular && <span className="pill vet-especialidade">{p.especialidade}</span>}
            </div>
            {!celular && <span className="pill vet-especialidade">{p.especialidade}</span>}
            <div className="vet-jornada"><strong>Atende:</strong> {dias}{celular && ` · ${horario}`}</div>
            {!celular && <div className="vet-jornada"><strong>Horário:</strong> {horario}</div>}
            <footer className="vet-rodape">
              <span className="vet-status">{p.ativo ? "Ativo" : "Inativo"}</span>
              {podeGerenciar && (
                <Link className={celular ? "btn2 sm" : "d-btn2"} href={`/veterinarios/${p.id}`} aria-label={`${acao} ${p.nome}`} aria-current={p.id === id ? "page" : undefined}>
                  {acao}
                </Link>
              )}
            </footer>
          </article>
        );
      })}
    </section>
  );
  const alerta = (acessoNegado || dados.erro) && (
    <div role="alert" className={celular ? "erro" : "danger"}>
      {acessoNegado ? "Somente a administração pode cadastrar ou alterar veterinários." : dados.erro}
    </div>
  );

  if (celular) {
    if (parte) {
      return (
        <>
          <TopoCelular titulo={podeGerenciar ? titulo : "Veterinários"} esquerda={voltar} />
          <main className="page withcta">{notificacoes}{alerta}{formulario}</main>
        </>
      );
    }
    return (
      <>
        <TopoCelular titulo="Veterinários" />
        <main className="page">
          <div><div className="eyebrow">REQ 06 · Manter veterinário</div><p className="sub">Profissionais, especialidades e horários que alimentam a agenda.</p></div>
          {notificacoes}
          {alerta}
          {equipe}
        </main>
        {podeGerenciar && <Link className="fab vet-novo" href="/veterinarios/novo"><Traco d={CAMINHOS.mais} size={22} largura={2.4} />Novo veterinário</Link>}
      </>
    );
  }

  return (
    <>
      <header className="d-head">
        <div><div className="eyebrow">REQ 06 · Manter veterinário</div><h1>Veterinários</h1><p className="sub">Profissionais, especialidades e horários que alimentam a agenda.</p></div>
        {podeGerenciar && <Link className="d-btn" href="/veterinarios/novo">+ Novo veterinário</Link>}
      </header>
      {alerta}
      <div className="d-cols">
        {equipe}
        {podeGerenciar && (
          <section className="d-card vet-painel" data-edicao={editando} aria-labelledby="vet-titulo">
            <h2 className="h2" id="vet-titulo">{titulo}</h2>
            {notificacoes}
            {formulario}
          </section>
        )}
      </div>
    </>
  );
}
