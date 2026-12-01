// Testes dos serviços de Aplicação sobre um banco SQLite em memória.
// Executar com: npm test

import { Worker } from "node:worker_threads";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { montarServicos, type Servicos } from "@/server/app/container";
import { gradeDiaria } from "@/ui/telas/gradeDiaria";
import type { Sessao } from "@/server/domain/modelos";
import type { Relogio } from "@/server/domain/repositorios";
import { abrirBanco } from "@/server/infra/db/conexao";
import { carregarDadosIniciais, SENHA_DE_DEMONSTRACAO } from "@/server/infra/db/dados-iniciais";

// Terça-feira, 10/11/2026, 07:00 — antes da primeira consulta do dia.
const relogio: Relogio = { agora: () => ({ data: "2026-11-10", hora: "07:00", instante: new Date("2026-11-10T10:00:00Z") }) };
const AMANHA = "2026-11-11";

let db: ReturnType<typeof abrirBanco>;
let s: Servicos;
let mensagens: string[];
function senhaRecebida(resultado: object) {
  const senha = /Senha temporária: (\S+)/.exec(mensagens.at(-1) ?? "")?.[1];
  assert.ok(senha);
  assert.ok(!JSON.stringify(resultado).includes(senha));
  assert.ok(!("senhaProvisoria" in resultado));
  return senha;
}
const caixa = { async enviar(destino:string, assunto:string, texto:string){mensagens.push([destino,assunto,texto].join("\n"));} };

let recepcao: Sessao;
let veterinario: Sessao;
let admin: Sessao;

async function entrar(email: string) {
  return (await s.auth.autenticar(email, SENHA_DE_DEMONSTRACAO)).sessao;
}

const status = (fn: () => unknown) => {
  try {
    fn();
  } catch (erro) {
    return (erro as { status?: number }).status;
  }
  return 200;
};

beforeEach(async () => {
  db = abrirBanco(":memory:");
  carregarDadosIniciais(db, "2026-11-10");
  mensagens=[];
  s = montarServicos(db, relogio, caixa);
  recepcao = await entrar("marina.lopes@clinica.com.br");
  veterinario = await entrar("paulo.reis@clinica.com.br");
  admin = await entrar("beatriz.santos@clinica.com.br");
});

afterEach(() => db.close());

describe("REQ 01 — Manter usuário", () => {
  const dados = { nome: "Joana Ribeiro", email: "Joana.Ribeiro@clinica.com.br", perfil: "RECEPCIONISTA" };

  it("cadastra com senha provisória, que precisa ser trocada no primeiro acesso", async () => {
    const resposta = await s.usuarios.cadastrar(admin, dados);
    const { usuario } = resposta;
    const senhaProvisoria = senhaRecebida(resposta);
    assert.equal(usuario.email, "joana.ribeiro@clinica.com.br");
    assert.equal(usuario.senhaProvisoria, true);

    const { sessao, token } = await s.auth.autenticar(usuario.email, senhaProvisoria);
    assert.equal(sessao.trocarSenha, true);
    await assert.rejects(s.auth.alterarSenha(sessao, senhaProvisoria, "curta"), { status: 400 });
    await assert.rejects(s.auth.alterarSenha(sessao, "errada", "senha-nova-123"), { status: 400 });
    await s.auth.alterarSenha(sessao, senhaProvisoria, "senha-nova-123");

    assert.equal((await s.sessoes.validar(token)).trocarSenha, false);
    await assert.rejects(s.auth.autenticar(usuario.email, senhaProvisoria), { status: 401 });
    assert.equal((await s.auth.autenticar(usuario.email, "senha-nova-123")).sessao.trocarSenha, false);
  });

  it("valida dados e direciona o cadastro veterinário ao fluxo próprio", async () => {
    await assert.rejects(s.usuarios.cadastrar(admin, { ...dados, nome: "" }), { status: 400 });
    await assert.rejects(s.usuarios.cadastrar(admin, { ...dados, email: "marina.lopes@clinica.com.br" }), { status: 409 });
    await assert.rejects(s.usuarios.cadastrar(admin, { ...dados, perfil: "VETERINARIO", profissionalId: 2 }), { status: 409 });
    assert.equal(
      status(() => s.usuarios.atualizar(admin, recepcao.usuarioId, { ...dados, perfil: "VETERINARIO", profissionalId: 2 })),
      409,
    );
  });

  it("altera, exclui o acesso (encerrando a sessão) e reativa", async () => {
    const { token } = await s.auth.autenticar("marina.lopes@clinica.com.br", SENHA_DE_DEMONSTRACAO);
    assert.equal(s.usuarios.atualizar(admin, recepcao.usuarioId, { nome: "Marina L. Lopes", email: recepcao.email, perfil: "RECEPCIONISTA" }).nome, "Marina L. Lopes");
    assert.equal(s.usuarios.desativar(admin, recepcao.usuarioId).status, "Inativo");
    await assert.rejects(s.sessoes.validar(token), { status: 401 });
    await assert.rejects(s.auth.autenticar("marina.lopes@clinica.com.br", SENHA_DE_DEMONSTRACAO), { status: 401 });
    assert.equal(s.usuarios.reativar(admin, recepcao.usuarioId).status, "Ativo");
  });

  it("gera nova senha provisória e desfaz o bloqueio por tentativas", async () => {
    for (let i = 0; i < 5; i++) await assert.rejects(s.auth.autenticar(recepcao.email, "errada"));
    assert.equal(s.usuarios.painel(admin).usuarios.find((u) => u.id === recepcao.usuarioId)?.status, "Bloqueado");
    const senhaProvisoria = senhaRecebida(await s.usuarios.redefinirSenha(admin, recepcao.usuarioId));
    assert.equal((await s.auth.autenticar(recepcao.email, senhaProvisoria)).sessao.trocarSenha, true);
  });

  it("protege o próprio acesso e o último administrador", () => {
    assert.equal(status(() => s.usuarios.desativar(admin, admin.usuarioId)), 409);
    assert.equal(status(() => s.usuarios.atualizar(admin, admin.usuarioId, { nome: admin.nome, email: admin.email, perfil: "RECEPCIONISTA" })), 409);
  });

  it("somente o administrador gerencia usuários (RBAC) e as ações vão para a auditoria", async () => {
    assert.equal(status(() => s.usuarios.painel(recepcao)), 403);
    assert.equal(status(() => s.usuarios.desativar(veterinario, recepcao.usuarioId)), 403);
    await assert.rejects(s.usuarios.cadastrar(recepcao, dados), { status: 403 });
    await s.usuarios.cadastrar(admin, dados);
    assert.match(s.usuarios.painel(admin).auditoria[0].descricao, /Beatriz Santos cadastrou o usuário Joana Ribeiro/);
  });
});

describe("REQ 02 — Autenticar usuário", () => {
  it("emite um token JWT válido para credenciais corretas", async () => {
    const { token, sessao } = await s.auth.autenticar("MARINA.LOPES@clinica.com.br", SENHA_DE_DEMONSTRACAO);
    assert.equal(sessao.perfil, "RECEPCIONISTA");
    assert.equal((await s.sessoes.validar(token)).usuarioId, sessao.usuarioId);
  });

  it("recusa senha errada, e-mail desconhecido e token adulterado", async () => {
    await assert.rejects(s.auth.autenticar("marina.lopes@clinica.com.br", "errada"), { status: 401 });
    await assert.rejects(s.auth.autenticar("ninguem@clinica.com.br", "x"), { status: 401 });
    await assert.rejects(s.sessoes.validar("a.b.c"), { status: 401 });
  });

  it("bloqueia o usuário após 5 tentativas incorretas", async () => {
    const email = "beatriz.santos@clinica.com.br";
    for (let i = 0; i < 4; i++) await assert.rejects(s.auth.autenticar(email, "errada"), { status: 401 });
    await assert.rejects(s.auth.autenticar(email, "errada"), { status: 423 });
    await assert.rejects(s.auth.autenticar(email, SENHA_DE_DEMONSTRACAO), { status: 423 });
  });
});

describe("REQ 04 — Manter tutor", () => {
  const dados = { nome: "Mariana Teixeira", cpf: "123.456.789-01", telefone: "(71) 98888-7777", email: "mari@email.com" };

  it("cadastra, mascara o CPF, edita e exclui", () => {
    const tutor = s.tutores.cadastrar(recepcao, dados);
    assert.equal(tutor.cpf, "***.456.***-01");
    assert.equal(s.tutores.atualizar(recepcao, tutor.id, { ...dados, endereco: "Rua Nova, 10" }).endereco, "Rua Nova, 10");
    s.tutores.excluir(recepcao, tutor.id);
    assert.equal(status(() => s.tutores.obter(recepcao, tutor.id)), 404);
  });

  it("valida os dados e recusa CPF duplicado", () => {
    assert.equal(status(() => s.tutores.cadastrar(recepcao, { ...dados, cpf: "123" })), 400);
    assert.equal(status(() => s.tutores.cadastrar(recepcao, { ...dados, nome: "" })), 400);
    s.tutores.cadastrar(recepcao, dados);
    assert.equal(status(() => s.tutores.cadastrar(recepcao, dados)), 409);
  });

  it("busca por nome do tutor, nome do animal e CPF", () => {
    assert.deepEqual(s.tutores.listar(recepcao, "souza").map((t) => t.nome), ["Ana Souza"]);
    assert.deepEqual(s.tutores.listar(recepcao, "thor").map((t) => t.nome), ["Ana Souza"]);
    assert.deepEqual(s.tutores.listar(recepcao, "317.482").map((t) => t.nome), ["Ana Souza"]);
  });

  it("veterinário lê, mas não altera (RBAC)", () => {
    assert.ok(s.tutores.listar(veterinario).length > 0);
    assert.equal(status(() => s.tutores.cadastrar(veterinario, dados)), 403);
    assert.equal(status(() => s.tutores.excluir(veterinario, 1)), 403);
  });
});

describe("REQ 05 — Manter animal", () => {
  const dados = { nome: "Rex", especie: "Canina", raca: "Poodle", sexo: "Macho", nascimento: "2022-05-10" };

  it("cadastra vinculado ao tutor, edita e exclui", () => {
    const animal = s.animais.cadastrar(recepcao, 1, dados);
    assert.equal(animal.tutorId, 1);
    assert.equal(s.animais.atualizar(recepcao, animal.id, { ...dados, raca: "Poodle Toy" }).raca, "Poodle Toy");
    s.animais.excluir(recepcao, animal.id);
    assert.ok(!s.tutores.obter(recepcao, 1).animais.some((a) => a.id === animal.id));
  });

  it("recusa data de nascimento no futuro e tutor inexistente", () => {
    assert.equal(status(() => s.animais.cadastrar(recepcao, 1, { ...dados, nascimento: "2027-01-10" })), 400);
    assert.equal(status(() => s.animais.cadastrar(recepcao, 9999, dados)), 404);
  });
});

describe("REQ 06 — Manter veterinário", () => {
  const dados = {
    nome: "Dra. Fernanda Lima",
    crmv: "07788",
    especialidade: "Clínica geral",
    dias: [1, 2, 3, 4, 5],
    horaInicio: "08:00",
    horaFim: "17:00",
    email: "fernanda.lima@clinica.com.br",
  };

  it("cadastra profissional e conta vinculada com senha provisória e atualiza os dados da conta", async () => {
    const criado = await s.profissionais.cadastrar(admin, dados);
    assert.equal(criado.profissional.nome, dados.nome);
    assert.ok(s.profissionais.listar(recepcao).some((p) => p.id === criado.profissional.id));

    const acesso = await s.auth.autenticar(dados.email, senhaRecebida(criado));
    assert.equal(acesso.sessao.perfil, "VETERINARIO");
    assert.equal(acesso.sessao.profissionalId, criado.profissional.id);
    assert.equal(acesso.sessao.trocarSenha, true);

    const atualizado = s.profissionais.atualizar(admin, criado.profissional.id, { ...dados, nome: "Dra. Fernanda Gomes", dias: [2, 4], horaFim: "16:00" });
    assert.deepEqual(atualizado.dias, [2, 4]);
    assert.equal(atualizado.horaFim, "16:00");
    assert.equal(s.usuarios.painel(admin).usuarios.find((u) => u.email === dados.email)?.nome, "Dra. Fernanda Gomes");
  });

  it("mantém o perfil e o vínculo da agenda sob gestão do cadastro de veterinários", async () => {
    const criado = await s.profissionais.cadastrar(admin, dados);
    const usuario = s.usuarios.painel(admin).usuarios.find((u) => u.email === dados.email)!;

    const atualizado = s.usuarios.atualizar(admin, usuario.id, {
      nome: dados.nome,
      email: dados.email,
      perfil: "VETERINARIO",
      profissionalId: 1,
    });
    assert.equal(atualizado.profissionalId, criado.profissional.id);
    assert.equal(
      status(() => s.usuarios.atualizar(admin, usuario.id, { nome: dados.nome, email: dados.email, perfil: "RECEPCIONISTA" })),
      409,
    );
  });

  it("valida os campos e restringe a manutenção à administração", async () => {
    await assert.rejects(s.profissionais.cadastrar(recepcao, dados), { status: 403 });
    await assert.rejects(s.profissionais.cadastrar(admin, { ...dados, dias: [] }), { status: 400 });
    await assert.rejects(s.profissionais.cadastrar(admin, { ...dados, horaInicio: "17:00", horaFim: "08:00" }), { status: 400 });

    await s.profissionais.cadastrar(admin, dados);
    await assert.rejects(s.profissionais.cadastrar(admin, { ...dados, email: "outra.pessoa@clinica.com.br" }), { status: 409 });
    await assert.rejects(s.profissionais.cadastrar(admin, { ...dados, crmv: "09999" }), { status: 409 });
  });

  it("impede alterações de horário que invalidariam consultas futuras", async () => {
    const criado = await s.profissionais.cadastrar(admin, dados);
    const consulta = s.agendamento.agendar(recepcao, { animalId: 1, profissionalId: criado.profissional.id, data: AMANHA, hora: "16:30", motivo: "Retorno" });

    assert.throws(
      () => s.profissionais.atualizar(admin, criado.profissional.id, { ...dados, dias: [1, 2, 4, 5], horaFim: "16:00" }),
      { status: 409 },
    );
    assert.equal(s.profissionais.listar(recepcao).find((p) => p.id === criado.profissional.id)?.horaFim, "17:00");

    s.agendamento.cancelar(recepcao, consulta.id);
    assert.equal(s.profissionais.atualizar(admin, criado.profissional.id, { ...dados, dias: [1, 2, 4, 5], horaFim: "16:00" }).horaFim, "16:00");
  });

  it("impede remover quem tem consultas futuras e desativa o acesso após o cancelamento", async () => {
    const criado = await s.profissionais.cadastrar(admin, dados);
    const consulta = s.agendamento.agendar(recepcao, { animalId: 1, profissionalId: criado.profissional.id, data: AMANHA, hora: "16:30", motivo: "Retorno" });

    assert.throws(() => s.profissionais.desativar(admin, criado.profissional.id), { status: 409 });
    s.agendamento.cancelar(recepcao, consulta.id);
    s.profissionais.desativar(admin, criado.profissional.id);

    assert.ok(!s.profissionais.listar(recepcao).some((p) => p.id === criado.profissional.id));
    await assert.rejects(s.auth.autenticar(dados.email, senhaRecebida(criado)), { status: 401 });
    assert.equal(s.usuarios.painel(admin).usuarios.find((u) => u.email === dados.email)?.status, "Inativo");
  });

  it("reativa o cadastro e restaura o acesso explicitamente, preservando conta e histórico", async () => {
    const criado = await s.profissionais.cadastrar(admin, dados);
    const id = criado.profissional.id;
    const acesso = await s.auth.autenticar(dados.email, senhaRecebida(criado));
    const pedido = { animalId: 1, profissionalId: id, data: AMANHA, hora: "09:00" };
    const consulta = s.agendamento.agendar(recepcao, pedido);
    s.agendamento.cancelar(recepcao, consulta.id);
    s.profissionais.desativar(admin, id);

    assert.equal(status(() => s.agendamento.agendar(recepcao, pedido)), 404);
    assert.equal(status(() => s.agendamento.horariosDisponiveis(recepcao, id, AMANHA)), 404);
    assert.equal(status(() => s.profissionais.listar(recepcao, true)), 403);
    assert.equal(status(() => s.profissionais.reativar(recepcao, id, true)), 403);
    assert.equal(status(() => s.profissionais.reativar(veterinario, id, true)), 403);
    assert.equal(status(() => s.usuarios.reativar(admin, acesso.sessao.usuarioId)), 409);
    assert.equal(s.profissionais.listar(admin, true).find((p) => p.id === id)?.ativo, false);

    const historico = s.agenda.consultar(recepcao, AMANHA, AMANHA, id);
    assert.equal(historico.profissionais.find((p) => p.id === id)?.ativo, false);
    const coluna = gradeDiaria(historico.profissionais, historico.consultas, AMANHA).colunas.find((c) => c.profissional.id === id);
    assert.equal(coluna?.horarios.size, 0);
    assert.equal(coluna?.consultasPorHora.get("09:00")?.[0].status, "Cancelada");

    assert.equal(s.profissionais.reativar(admin, id, false).ativo, true);
    await assert.rejects(s.auth.autenticar(dados.email, senhaRecebida(criado)), { status: 401 });
    s.profissionais.desativar(admin, id);
    const reativado = s.profissionais.reativar(admin, id, true);
    assert.equal(reativado.id, id);
    assert.equal(reativado.crmv, criado.profissional.crmv);
    const novoAcesso = await s.auth.autenticar(dados.email, senhaRecebida(criado));
    assert.equal(novoAcesso.sessao.usuarioId, acesso.sessao.usuarioId);
    assert.equal(novoAcesso.sessao.profissionalId, id);
    await assert.rejects(s.sessoes.validar(acesso.token), { status: 401 });
    assert.equal(s.agenda.consultar(recepcao, AMANHA, AMANHA, id).consultas[0].status, "Cancelada");
    assert.equal(s.agendamento.agendar(recepcao, pedido).status, "Agendada");
  });

  it("mantém bloqueios de login ao restaurar o acesso vinculado", async () => {
    const criado = await s.profissionais.cadastrar(admin, dados);
    for (let tentativa = 0; tentativa < 4; tentativa++) {
      await assert.rejects(s.auth.autenticar(dados.email, "errada"), { status: 401 });
    }
    await assert.rejects(s.auth.autenticar(dados.email, "errada"), { status: 423 });
    s.profissionais.desativar(admin, criado.profissional.id);
    s.profissionais.reativar(admin, criado.profissional.id, true);
    await assert.rejects(s.auth.autenticar(dados.email, senhaRecebida(criado)), { status: 423 });
  });

  it("protege atendimentos em andamento e aceita consultas que terminam no fim da jornada", async () => {
    const { profissional } = await s.profissionais.cadastrar(admin, { ...dados, horaInicio: "07:00" });
    const id = profissional.id;
    const hoje = relogio.agora().data;
    const consulta = s.agendamento.agendar(recepcao, { animalId: 1, profissionalId: id, data: hoje, hora: "07:30" });
    assert.equal(s.profissionais.atualizar(admin, id, { ...dados, horaInicio: "07:00", horaFim: "08:00" }).horaFim, "08:00");
    db.prepare("UPDATE consultas SET hora = ?, status = ? WHERE id = ?").run("06:45", "Em atendimento", consulta.id);
    assert.equal(status(() => s.profissionais.desativar(admin, id)), 409);
    assert.equal(status(() => s.profissionais.atualizar(admin, id, { ...dados, horaInicio: "08:15" })), 409);
  });

});

describe("REQ 07 — Agendar consulta", () => {
  const pedido = { animalId: 1, profissionalId: 1, data: AMANHA, hora: "16:30", motivo: "Retorno" };

  it("agenda em horário livre e marca o horário como ocupado", () => {
    const consulta = s.agendamento.agendar(recepcao, pedido);
    assert.equal(consulta.status, "Agendada");
    const { horarios } = s.agendamento.horariosDisponiveis(recepcao, 1, AMANHA);
    assert.equal(horarios.find((h) => h.hora === "16:30")?.ocupado, true);
  });

  it("recusa conflito de horário do profissional e do animal", () => {
    s.agendamento.agendar(recepcao, pedido);
    assert.equal(status(() => s.agendamento.agendar(recepcao, { ...pedido, animalId: 2 })), 409);
    assert.equal(status(() => s.agendamento.agendar(recepcao, { ...pedido, profissionalId: 3 })), 409);
  });

  it("bloqueia interseções após mudar a jornada e com outro veterinário, sem bloquear consultas consecutivas", async () => {
    const dados = { nome: "Dra. Revisão", crmv: "REG-01", especialidade: "Clínica", dias: [3], horaInicio: "08:00", horaFim: "17:00", email: "revisao@example.test" };
    const primeiro = (await s.profissionais.cadastrar(admin, dados)).profissional.id;
    const segundo = (await s.profissionais.cadastrar(admin, { ...dados, crmv: "REG-02", email: "segunda@example.test", horaInicio: "08:15" })).profissional.id;
    const base = { ...pedido, profissionalId: primeiro, hora: "09:00" };
    const consulta = s.agendamento.agendar(recepcao, base);
    s.profissionais.atualizar(admin, primeiro, { ...dados, horaInicio: "08:15" });

    assert.equal(status(() => s.agendamento.agendar(recepcao, { ...base, animalId: 2, hora: "09:15" })), 409);
    assert.equal(status(() => s.agendamento.agendar(recepcao, { ...base, profissionalId: segundo, hora: "08:45" })), 409);
    assert.equal(s.agendamento.horariosDisponiveis(recepcao, segundo, AMANHA, 1).horarios.find((h) => h.hora === "08:45")?.ocupado, true);
    assert.equal(s.agendamento.horariosDisponiveis(recepcao, segundo, AMANHA, 2).horarios.find((h) => h.hora === "08:45")?.ocupado, false);

    const outra = s.agendamento.agendar(recepcao, { ...base, profissionalId: segundo, animalId: 2, hora: "08:45" });
    const consecutiva = s.agendamento.agendar(recepcao, { ...base, profissionalId: segundo, animalId: 2, hora: "09:15" });
    assert.equal(consecutiva.hora, "09:15");
    const agenda = s.agenda.consultar(recepcao, AMANHA, AMANHA);
    const grade = gradeDiaria(agenda.profissionais, agenda.consultas, AMANHA);
    const coluna = grade.colunas.find((c) => c.profissional.id === primeiro)!;
    assert.ok(grade.horas.includes("09:00") && grade.horas.includes("09:15"));
    assert.equal(coluna.consultasPorHora.get("09:00")?.[0].id, consulta.id);
    assert.equal(coluna.horarios.get("09:15"), "ocupado");
    assert.equal(coluna.horarios.get("09:45"), "livre");
    assert.equal(coluna.horarios.has("09:30"), false);
    assert.ok(agenda.consultas.some((c) => c.id === outra.id));

    s.agendamento.cancelar(admin, consulta.id);
    assert.equal(s.agendamento.horariosDisponiveis(recepcao, primeiro, AMANHA, 1).horarios.find((h) => h.hora === "09:15")?.ocupado, false);
    assert.equal(s.agendamento.agendar(recepcao, { ...base, hora: "09:15" }).status, "Agendada");
  });

  it("recusa horário passado, fora da jornada e dia sem atendimento", () => {
    assert.equal(status(() => s.agendamento.agendar(recepcao, { ...pedido, data: "2026-11-09" })), 409);
    assert.equal(status(() => s.agendamento.agendar(recepcao, { ...pedido, hora: "19:00" })), 409);
    assert.equal(status(() => s.agendamento.agendar(recepcao, { ...pedido, data: "2026-11-15" })), 409); // domingo
  });

  it("veterinário não agenda (RBAC)", () => {
    assert.equal(status(() => s.agendamento.agendar(veterinario, pedido)), 403);
  });

  it("excluir o tutor cancela as consultas futuras e libera o horário", () => {
    s.agendamento.agendar(recepcao, pedido);
    assert.ok(s.tutores.excluir(recepcao, 1).consultasCanceladas >= 1);
    const { horarios } = s.agendamento.horariosDisponiveis(recepcao, 1, AMANHA);
    assert.equal(horarios.find((h) => h.hora === "16:30")?.ocupado, false);
  });
});

describe("REQ 08 — Cancelar consulta", () => {
  const pedido = { animalId: 1, profissionalId: 1, data: AMANHA, hora: "16:30", motivo: "Retorno" };

  it("marca como cancelada, mantém o histórico e libera o horário", () => {
    const criada = s.agendamento.agendar(recepcao, pedido);
    const cancelada = s.agendamento.cancelar(recepcao, criada.id);

    assert.equal(cancelada.status, "Cancelada");
    assert.equal(s.agenda.consultar(recepcao, AMANHA, AMANHA).consultas.find((c) => c.id === criada.id)?.status, "Cancelada");
    assert.equal(s.agendamento.horariosDisponiveis(recepcao, 1, AMANHA).horarios.find((h) => h.hora === "16:30")?.ocupado, false);
    assert.equal(s.agendamento.agendar(recepcao, pedido).status, "Agendada");
  });

  it("permite cancelamento pela recepção e administração, mas não pelo veterinário", () => {
    const criada = s.agendamento.agendar(recepcao, pedido);
    assert.equal(status(() => s.agendamento.cancelar(veterinario, criada.id)), 403);
    assert.equal(s.agendamento.cancelar(admin, criada.id).status, "Cancelada");
    assert.equal(status(() => s.agendamento.cancelar(recepcao, criada.id)), 409);
  });

  it("recusa consulta passada, em andamento ou concluída e aceita consulta futura confirmada", () => {
    const criada = s.agendamento.agendar(recepcao, pedido);
    const atualizar = db.prepare("UPDATE consultas SET status = ?, data = ? WHERE id = ?");
    for (const situacao of ["Em atendimento", "Aguardando", "Concluída"]) {
      atualizar.run(situacao, AMANHA, criada.id);
      assert.equal(status(() => s.agendamento.cancelar(recepcao, criada.id)), 409);
    }
    atualizar.run("Agendada", "2026-11-09", criada.id);
    assert.equal(status(() => s.agendamento.cancelar(admin, criada.id)), 409);
    atualizar.run("Confirmada", AMANHA, criada.id);
    assert.equal(s.agendamento.cancelar(admin, criada.id).status, "Cancelada");
  });

});

describe("REQ 09 — Consultar agenda", () => {
  it("recepção consulta dia, semana e por profissional", () => {
    const dia = s.agenda.consultar(recepcao, "2026-11-10", "2026-11-10");
    assert.equal(dia.consultas.length, 11);
    assert.equal(dia.profissionais.length, 3);
    const semana = s.agenda.consultar(recepcao, "2026-11-09", "2026-11-15");
    assert.ok(semana.consultas.length > dia.consultas.length);
    const camila = s.agenda.consultar(recepcao, "2026-11-10", "2026-11-10", 2);
    assert.ok(camila.consultas.length > 0 && camila.consultas.every((c) => c.profissionalId === 2));

    const consultaCancelada = s.agendamento.agendar(recepcao, { animalId: 1, profissionalId: 1, data: "2026-11-20", hora: "16:30", motivo: "Retorno" });
    s.agendamento.cancelar(recepcao, consultaCancelada.id);
    const futurasDoPaulo = s.agenda.consultarTodasFuturasDoProfissional(recepcao, 1);
    assert.equal(status(() => s.agenda.consultarTodasFuturasDoProfissional(recepcao)), 400);
    assert.ok(futurasDoPaulo.consultas.some((c) => c.data > "2026-11-15"));
    assert.ok(futurasDoPaulo.consultas.every((c) => c.profissionalId === 1 && c.status !== "Cancelada" && c.status !== "Concluída"));
    assert.ok(!futurasDoPaulo.consultas.some((c) => c.id === consultaCancelada.id));
  });

  it("veterinário enxerga apenas a própria agenda", () => {
    const agenda = s.agenda.consultar(veterinario, "2026-11-09", "2026-11-15");
    assert.ok(agenda.consultas.length > 0 && agenda.consultas.every((c) => c.profissionalId === veterinario.profissionalId));
    const futuras = s.agenda.consultarTodasFuturasDoProfissional(veterinario);
    assert.ok(futuras.consultas.length > 0 && futuras.consultas.every((c) => c.profissionalId === veterinario.profissionalId));
    assert.equal(status(() => s.agenda.consultarTodasFuturasDoProfissional(veterinario, 2)), 403);
    assert.equal(status(() => s.agenda.consultar(veterinario, "2026-11-10", "2026-11-10", 2)), 403);
    assert.equal(status(() => s.agenda.resumoDoDia(veterinario)), 403);
  });

  it("resumo do dia traz totais e próximas consultas", () => {
    const resumo = s.agenda.resumoDoDia(recepcao);
    assert.equal(resumo.consultasHoje, 11);
    assert.equal(resumo.naSalaDeEspera, 0);
    assert.equal(resumo.proximas.length, resumo.consultasHoje);
    assert.equal(resumo.proximosDias.length, 3);
  });
});

describe("Check-in e carga de demonstração", () => {
  it("recepção e administração registram a chegada uma vez e o atendimento retira o paciente da espera", () => {
    const hoje = relogio.agora().data;
    const fila = s.agenda.resumoDoDia(recepcao).proximas;
    for (const [perfil, situacao] of [[recepcao, "Agendada"], [admin, "Confirmada"]] as const) {
      const consulta = fila.find(c => c.profissionalId === veterinario.profissionalId && c.status === situacao)!;
      assert.equal(s.agendamento.fazerCheckIn(perfil, consulta.id).status, "Aguardando");
      assert.equal(status(() => s.agendamento.fazerCheckIn(perfil, consulta.id)), 409);
      assert.equal(s.agenda.resumoDoDia(admin).naSalaDeEspera, 1);
      assert.equal(s.agenda.consultar(veterinario, hoje, hoje).consultas.find(c => c.id === consulta.id)?.status, "Aguardando");
      s.clinica.iniciar(veterinario, consulta.id);
      assert.equal(s.agenda.resumoDoDia(admin).naSalaDeEspera, 0);
    }
  });

  it("recusa o perfil veterinário, outras datas e estados incompatíveis", () => {
    const {id} = s.agenda.resumoDoDia(admin).proximas[0];
    assert.equal(status(() => s.agendamento.fazerCheckIn(veterinario,id)), 403);
    for (const data of ["2026-11-09","2026-11-11"]) {
      db.prepare("UPDATE consultas SET data=?, hora='05:30' WHERE id=?").run(data,id);
      assert.equal(status(() => s.agendamento.fazerCheckIn(admin,id)),409);
    }
    for (const situacao of ["Em atendimento","Cancelada","Concluída"]) {
      db.prepare("UPDATE consultas SET data=?, status=? WHERE id=?").run(relogio.agora().data,situacao,id);
      assert.equal(status(() => s.agendamento.fazerCheckIn(recepcao,id)),409);
    }
  });

  it("a carga de domingo agenda dias futuros sem simular chegada ou conclusão", () => {
    const domingo = abrirBanco(":memory:");
    try {
      carregarDadosIniciais(domingo, "2026-11-29");
      const consultas = domingo.prepare("SELECT data,status FROM consultas").all();
      assert.ok(consultas.length > 0 && consultas.every(c => String(c.data) > "2026-11-29" && ["Agendada","Confirmada"].includes(String(c.status))));
    } finally {
      domingo.close();
    }
  });
});

describe("Módulo clínico — REQs 10–13", () => {
  // Consulta agendada de Thor no banco de demonstração.
  function consultaDeThor() {
    return Number(
      db.prepare("SELECT id FROM consultas WHERE animal_id=1 AND data=? AND hora='09:00'").get(relogio.agora().data)!.id,
    );
  }
  const registro = {
    queixa: "Avaliação",
    diagnostico: "Diagnóstico registrado",
    observacoes: "Exame registrado",
    peso: 10.5,
    temperatura: 38,
    frequenciaCardiaca: 90,
    procedimentos: [
      { descricao: "Exame realizado", valorCentavos: 1250 },
      { descricao: "Retorno", valorCentavos: null },
    ],
    medicamentos: [
      { nome: "Medicamento de teste", dose: "Dose registrada", frequencia: "Frequência registrada", duracao: "Duração registrada" },
    ],
  };
  const vacina = { nome: "Vacina de teste", lote: "L001", aplicacao: "2026-11-10", proximaDose: "2026-12-10" };

  it("REQ 10 — abre uma ficha por consulta, protege versões e conclui a agenda na mesma transação", () => {
    const id = consultaDeThor();
    assert.equal(s.clinica.iniciar(veterinario, id).versao, 1);
    assert.equal(
      status(() => s.clinica.iniciar(veterinario, id)),
      409,
    );
    assert.equal(s.clinica.ficha(admin, id).consulta.status, "Em atendimento");
    assert.equal(
      status(() => s.clinica.salvar(veterinario, id, { ...registro, finalizar: true, versao: 1, diagnostico: " " })),
      400,
    );
    const editado = s.clinica.salvar(veterinario, id, { ...registro, finalizar: false, versao: 1 });
    assert.equal(editado.finalizadoEm, null);
    assert.equal(s.clinica.prontuario(veterinario, 1).atendimentos.length, 0);
    assert.equal(
      status(() => s.clinica.salvar(veterinario, id, { ...registro, finalizar: true, versao: 1 })),
      409,
    );
    const salvo = s.clinica.salvar(veterinario, id, { ...registro, finalizar: true, versao: editado.versao });
    assert.ok(salvo.finalizadoEm);
    assert.deepEqual(salvo.registro, registro);
    assert.equal(s.clinica.ficha(admin, id).consulta.status, "Concluída");
    assert.equal(
      status(() => s.clinica.salvar(veterinario, id, { ...registro, finalizar: false, versao: salvo.versao })),
      409,
    );
  });

  it("REQ 10 — rejeita consulta futura, cancelada, alheia ou inexistente", () => {
    const id = consultaDeThor();
    const alheia = Number(
      db.prepare("SELECT id FROM consultas WHERE profissional_id<>? LIMIT 1").get(veterinario.profissionalId!)!.id,
    );
    assert.equal(
      status(() => s.clinica.ficha(veterinario, alheia)),
      403,
    );
    assert.equal(
      status(() => s.clinica.iniciar(veterinario, alheia)),
      403,
    );
    assert.equal(
      status(() => s.clinica.iniciar(veterinario, 99999)),
      404,
    );
    db.prepare("UPDATE consultas SET data=? WHERE id=?").run("2027-01-04", id);
    assert.equal(
      status(() => s.clinica.iniciar(veterinario, id)),
      409,
    );
    db.prepare("UPDATE consultas SET data=?, status='Cancelada' WHERE id=?").run(relogio.agora().data, id);
    assert.equal(
      status(() => s.clinica.iniciar(veterinario, id)),
      409,
    );
    assert.equal(s.clinica.ficha(admin, id).atendimento, null);
  });

  it("desfaz a abertura e a finalização se um dos registros da transação falhar", () => {
    const id = consultaDeThor();
    db.prepare("UPDATE consultas SET status='Confirmada' WHERE id=?").run(id);
    const interromper = () =>
      db.exec("CREATE TRIGGER falha_auditoria BEFORE INSERT ON auditoria BEGIN SELECT RAISE(ABORT, 'falha de teste'); END");
    interromper();
    assert.throws(() => s.clinica.iniciar(veterinario, id), /falha de teste/);
    db.exec("DROP TRIGGER falha_auditoria");
    assert.equal(s.clinica.ficha(admin, id).consulta.status, "Confirmada");
    assert.equal(s.clinica.ficha(admin, id).atendimento, null);
    s.clinica.iniciar(veterinario, id);
    interromper();
    assert.throws(() => s.clinica.salvar(veterinario, id, { ...registro, versao: 1, finalizar: true }), /falha de teste/);
    db.exec("DROP TRIGGER falha_auditoria");
    const ficha = s.clinica.ficha(admin, id);
    assert.equal(ficha.consulta.status, "Em atendimento");
    assert.equal(ficha.atendimento?.versao, 1);
    assert.equal(ficha.atendimento?.finalizadoEm, null);
  });

  it("REQ 11 — preserva vínculos, identificação histórica e trilha após alterações cadastrais", () => {
    const id = consultaDeThor();
    s.clinica.iniciar(veterinario, id);
    s.clinica.salvar(veterinario, id, { ...registro, finalizar: true, versao: 1 });
    db.prepare("UPDATE profissionais SET nome='Nome atualizado' WHERE id=?").run(veterinario.profissionalId!);
    s.animais.excluir(recepcao, 1);
    const novaLeitura = montarServicos(db, relogio).clinica.prontuario(admin, 1);
    assert.equal(novaLeitura.paciente.ativo, false);
    assert.equal(novaLeitura.atendimentos[0].consultaId, id);
    assert.equal(novaLeitura.atendimentos[0].paciente, "Thor");
    assert.equal(novaLeitura.atendimentos[0].veterinario, veterinario.nome);
    assert.deepEqual(novaLeitura.atendimentos[0].registro, registro);
    assert.equal(s.clinica.prontuario(admin, 2).atendimentos.length, 0);
    const trilha = s.usuarios
      .painel(admin)
      .auditoria.map((a) => a.descricao)
      .join("\n");
    assert.match(trilha, /finalizou o atendimento/);
    assert.match(trilha, /Beatriz Santos .*consultou o prontuário/);
  });

  it("REQ 12 — valida aplicação, lote e próxima dose, preservando o histórico de cada animal", () => {
    for (const invalida of [
      { ...vacina, lote: " " },
      { ...vacina, nome: "" },
      { ...vacina, aplicacao: "2026-02-31" },
      { ...vacina, aplicacao: AMANHA },
      { ...vacina, proximaDose: vacina.aplicacao },
    ]) {
      assert.equal(
        status(() => s.vacinas.vacinar(veterinario, 1, invalida)),
        400,
      );
    }
    s.vacinas.vacinar(veterinario, 1, vacina);
    assert.equal(
      status(() => s.vacinas.vacinar(veterinario, 1, { ...vacina, lote: "l001" })),
      409,
    );
    const [dose] = s.clinica.prontuario(admin, 1).vacinas;
    assert.deepEqual({ ...dose }, { ...vacina, id: dose.id, veterinario: veterinario.nome });
    assert.equal(s.clinica.prontuario(admin, 2).vacinas.length, 0);
    assert.equal(
      status(() => s.vacinas.vacinar(veterinario, 99999, vacina)),
      404,
    );
  });

  it("REQ 13 — emite PDF somente após a finalização de ficha com prescrição completa", async () => {
    const id = consultaDeThor();
    s.clinica.iniciar(veterinario, id);
    assert.equal(
      status(() => s.prescricoes.prescricao(admin, id)),
      404,
    );
    assert.equal(
      status(() =>
        s.clinica.salvar(veterinario, id, { ...registro, versao: 1, finalizar: true, medicamentos: [{ nome: "Incompleto" }] }),
      ),
      400,
    );
    s.clinica.salvar(veterinario, id, { ...registro, versao: 1, finalizar: true });
    const prescricao = s.prescricoes.prescricao(admin, id);
    assert.deepEqual(prescricao.registro.medicamentos, registro.medicamentos);
    assert.equal(prescricao.crmv, "04821");
    assert.equal(
      Buffer.from(await s.prescricoes.emitirPdf(admin, id))
        .subarray(0, 5)
        .toString(),
      "%PDF-",
    );
  });

  it("restringe escritas ao veterinário e recusa todo acesso clínico da recepção", () => {
    const id = consultaDeThor();
    for (const perfil of [admin, recepcao]) {
      assert.equal(
        status(() => s.clinica.iniciar(perfil, id)),
        403,
      );
      assert.equal(
        status(() => s.clinica.salvar(perfil, id, {})),
        403,
      );
      assert.equal(
        status(() => s.vacinas.vacinar(perfil, 1, vacina)),
        403,
      );
    }
    assert.equal(
      status(() => s.clinica.ficha(recepcao, id)),
      403,
    );
    assert.equal(
      status(() => s.clinica.prontuario(recepcao, 1)),
      403,
    );
    assert.equal(
      status(() => s.prescricoes.prescricao(recepcao, id)),
      403,
    );
  });
});

describe("Início do veterinário", () => {
  it("restringe o resumo ao profissional da sessão e ao dia da clínica", () => {
    assert.equal(s.rbac.permissoes(veterinario).inicio, true);
    for (const sessao of [admin, recepcao, {...veterinario, profissionalId: null}]) {
      assert.equal(status(() => s.agenda.resumoDoVeterinario(sessao)), 403);
    }
    const resumo = s.agenda.resumoDoVeterinario(veterinario);
    assert.equal(resumo.total, 4);
    assert.ok(resumo.consultas.every(c => c.data === resumo.hoje && c.profissionalId === veterinario.profissionalId));
    const semConsultas = montarServicos(db, { agora: () => ({...relogio.agora(), data: "2027-01-01"}) });
    assert.equal(semConsultas.agenda.resumoDoVeterinario(veterinario).consultas.length, 0);
  });

  it("reflete check-in, início, conclusão e cancelamento nos indicadores", () => {
    const ler = () => s.agenda.resumoDoVeterinario(veterinario);
    const [primeira, segunda] = ler().consultas;
    s.agendamento.fazerCheckIn(recepcao, primeira.id);
    assert.equal(ler().aguardando, 1);
    const ficha = s.clinica.iniciar(veterinario, primeira.id);
    assert.equal(ler().emAtendimento, 1);
    assert.equal(ler().aguardando, 0);
    s.clinica.salvar(veterinario, primeira.id, {...ficha.registro, queixa: "Retorno", diagnostico: "Avaliação", versao: ficha.versao, finalizar: true});
    s.agendamento.cancelar(admin, segunda.id);
    const final = ler();
    assert.equal(final.emAtendimento, 0);
    assert.equal(final.concluidos, 1);
    assert.equal(final.total, 3);
    assert.equal(final.consultas.find(c => c.id === segunda.id)?.status, "Cancelada");
  });
});

describe("Financeiro — REQs 14 e 15", () => {
  function finalizar(procedimentos: { descricao: string; valorCentavos: number | null }[] = []) {
    const id = s.agenda
      .resumoDoVeterinario(veterinario)
      .consultas.find((c) => c.status === "Agendada" || c.status === "Confirmada")!.id;
    const ficha = s.clinica.iniciar(veterinario, id);
    s.clinica.salvar(veterinario, id, {
      ...ficha.registro,
      queixa: "Retorno",
      diagnostico: "Avaliação",
      procedimentos,
      medicamentos: [{ nome: "Prescrito", dose: "Dose", frequencia: "Diária", duracao: "Um dia" }],
      versao: ficha.versao,
      finalizar: true,
    });
    return id;
  }
  const pix = { forma: "Pix", valor: 1250, confirmado: true };
  it("preserva preços, separa ausentes de zero e emite recibo do recebimento integral", async () => {
    const f = s.faturamento;
    const id = finalizar([
      { descricao: "Exame clínico", valorCentavos: null },
      { descricao: "Retorno", valorCentavos: null },
      { descricao: "Exame clínico", valorCentavos: 250 },
    ]);
    assert.equal(f.listar(admin).tarifa, null);
    assert.equal(f.listar(recepcao).cobrancas[0].itens.length, 2);
    assert.equal(
      status(() => f.pagar(recepcao, id, pix)),
      409,
    );
    for (const n of [-1, 0.5, NaN, "0"])
      assert.equal(
        status(() => f.configurar(admin, n)),
        400,
      );
    f.configurar(admin, 1000);
    f.configurar(admin, 2000);
    assert.equal(
      status(() => f.complementar(recepcao, id, [{ indice: 0, valor: -2 }])),
      400,
    );
    assert.equal(f.complementar(recepcao, id, [{ indice: 0, valor: 0 }]).total, 1250);
    assert.equal(
      status(() => f.pagar(admin, id, { ...pix, valor: 100 })),
      409,
    );
    assert.equal(
      status(() => f.pagar(admin, id, { ...pix, confirmado: false })),
      400,
    );
    assert.equal(
      status(() => f.pagar(admin, id, { ...pix, forma: "Cheque" })),
      400,
    );
    assert.equal(f.pagar(recepcao, id, pix).pagamento?.usuarioId, recepcao.usuarioId);
    assert.equal(
      status(() => f.pagar(admin, id, pix)),
      409,
    );
    assert.equal(f.pendentes(admin), 0);
    assert.equal(
      Buffer.from(await s.recibo(admin, id))
        .subarray(0, 4)
        .toString(),
      "%PDF",
    );
    assert.equal(montarServicos(db, relogio).faturamento.recibo(admin, id).pagamento?.valor, 1250);
    assert.equal(f.listar(admin).tarifa, 2000);
  });
  it("aplica RBAC e reverte o pagamento quando a auditoria falha", () => {
    const f = s.faturamento;
    const id = finalizar();
    assert.equal(
      status(() => f.listar(veterinario)),
      403,
    );
    assert.equal(
      status(() => f.pagar(veterinario, id, pix)),
      403,
    );
    assert.equal(
      status(() => f.complementar(veterinario, id, [])),
      403,
    );
    assert.equal(
      status(() => f.recibo(veterinario, id)),
      403,
    );
    assert.equal(
      status(() => f.configurar(recepcao, 100)),
      403,
    );
    for (const sessao of [recepcao, veterinario])
      assert.equal(
        status(() => s.dashboard.consultar(sessao, "Hoje")),
        403,
      );
    f.configurar(admin, 1250);
    db.exec("CREATE TRIGGER falha_recebimento BEFORE INSERT ON auditoria BEGIN SELECT RAISE(ABORT,'falha de auditoria'); END");
    assert.throws(() => f.pagar(recepcao, id, pix), /falha de auditoria/);
    db.exec("DROP TRIGGER falha_recebimento");
    assert.equal(f.pendentes(admin), 1);
    f.pagar(admin, id, pix);
    assert.match(JSON.stringify(db.prepare("SELECT * FROM auditoria").all()), /registrou recebimento/);
  });
  it("separa as datas de atendimento e pagamento no dashboard", () => {
    const vazio = s.dashboard.consultar(admin, "Hoje");
    assert.equal(vazio.ticket, null);
    const id = finalizar();
    assert.equal(s.dashboard.consultar(admin, "Hoje").semPreco, 1);
    s.faturamento.configurar(admin, 1250);
    assert.equal(s.dashboard.consultar(admin, "Hoje").aReceber, 1250);
    const depois = montarServicos(db, {
      agora: () => ({ data: "2026-11-16", hora: "10:00", instante: new Date("2026-11-16T13:00Z") }),
    });
    depois.faturamento.pagar(admin, id, pix);
    for (const periodo of ["Hoje", "Semana", "Mês"]) {
      const painel = depois.dashboard.consultar(admin, periodo);
      assert.equal(painel.atendimentos, periodo === "Mês" ? 1 : 0);
      assert.equal(painel.recebido, 1250);
      assert.equal(painel.aReceber, 0);
      assert.equal(painel.ticket, 1250);
      assert.equal(painel.receita.at(-1)?.valor, 1250);
      assert.equal(painel.formas.find((f) => f.forma === "Pix")?.valor, 1250);
    }
  });
  it("recupera atendimentos antigos uma única vez e serializa recebimentos entre conexões", async () => {
    const id = finalizar();
    s.faturamento.configurar(admin, 0);
    const pasta = mkdtempSync(join(tmpdir(), "vetcare-recebimento-"));
    const arquivo = join(pasta, "teste.sqlite");
    const workers: Worker[] = [];
    try {
      // Simula a estrutura anterior ao módulo financeiro.
      db.exec("DROP TABLE pagamentos; DROP TABLE cobrancas; DROP TABLE tarifa_consulta");
      db.prepare("VACUUM INTO ?").run(arquivo);
      const migrado = abrirBanco(arquivo);
      try {
        const f = montarServicos(migrado, relogio).faturamento;
        assert.equal(f.pendentes(admin), 1);
        f.configurar(admin, 0);
      } finally {
        migrado.close();
      }
      for (let i = 0; i < 2; i++)
        workers.push(
          new Worker(
            `
        const {workerData,parentPort}=require("node:worker_threads");
        require("tsx/cjs");
        const db=require("./src/server/infra/db/conexao.ts").abrirBanco(workerData.arquivo);
        const f=require("./src/server/app/container.ts").montarServicos(db).faturamento;
        parentPort.once("message",()=>{
          let status=200;
          try { f.pagar(workerData.sessao,workerData.id,{forma:"Dinheiro",valor:0,confirmado:true}); }
          catch(e){status=e.status || String(e);}
          finally{db.close();}
          parentPort.postMessage(status);
        });
        parentPort.postMessage("pronto");
      `,
            { eval: true, workerData: { arquivo, id, sessao: recepcao } },
          ),
        );
      await Promise.all(workers.map((w) => once(w, "message")));
      const respostas = workers.map((w) => once(w, "message"));
      workers.forEach((w) => w.postMessage("registrar"));
      assert.deepEqual((await Promise.all(respostas)).flat().sort(), [200, 409]);
      const reaberto = abrirBanco(arquivo);
      try {
        const f = montarServicos(reaberto, relogio).faturamento;
        assert.equal(f.listar(admin).cobrancas.length, 1);
        assert.equal(f.recibo(admin, id).pagamento?.valor, 0);
      } finally {
        reaberto.close();
      }
    } finally {
      await Promise.all(workers.map((w) => w.terminate()));
      rmSync(pasta, { recursive: true, force: true });
    }
  });
});

describe("REQ 03 — Recuperar senha",()=>{
 const ultimo=()=>mensagens.at(-1)!.split("#").at(-1)!;
 it("substitui tokens, consome uma única vez e revoga sessões e bloqueios",async()=>{
   const anterior=await s.auth.autenticar(recepcao.email,SENHA_DE_DEMONSTRACAO);
   await s.recuperacao.solicitar(recepcao.email);
   const antigo=ultimo();
   await s.recuperacao.solicitar(recepcao.email);
   const atual=ultimo();
   await assert.rejects(s.recuperacao.redefinir(antigo,"nova-senha-123"));
   for(let i=0;i<5;i++) await assert.rejects(s.auth.autenticar(recepcao.email,"erro"));
   const resultados=await Promise.allSettled([1,2].map(()=>s.recuperacao.redefinir(atual,"nova-senha-123")));
   assert.equal(resultados.filter(r=>r.status==="fulfilled").length,1);
   await assert.rejects(s.sessoes.validar(anterior.token));
   assert.equal((await s.auth.autenticar(recepcao.email,"nova-senha-123")).sessao.trocarSenha,false);
 });
 it("limita pedidos, recusa expiração e ignora contas ausentes ou inativas",async()=>{
   await s.recuperacao.solicitar("ausente@example.test");
   for(let i=0;i<6;i++) await s.recuperacao.solicitar(recepcao.email);
   assert.equal(mensagens.length,5);
   const token=ultimo();
   const futuro=montarServicos(db,{agora:()=>({...relogio.agora(),instante:new Date(+relogio.agora().instante+1800000)})},caixa);
   await assert.rejects(futuro.recuperacao.redefinir(token,"outra-senha"));
   s.usuarios.desativar(admin,recepcao.usuarioId);
   await futuro.recuperacao.solicitar(recepcao.email);
   assert.equal(mensagens.length,5);
   await assert.rejects(s.recuperacao.redefinir(token,"outra-senha"));
 });
 it("preserva cadastro após falha SMTP e descarta o link sem entrega",async()=>{
   const falha=montarServicos(db,relogio,{async enviar(){throw new Error("SMTP indisponível");}});
   const email="falha@example.test";
   await assert.rejects(falha.usuarios.cadastrar(admin,{email,nome:"Teste",perfil:"RECEPCIONISTA"}),/conta está cadastrada/);
   const usuario=s.usuarios.painel(admin).usuarios.find(u=>u.email===email)!;
   await s.usuarios.redefinirSenha(admin,usuario.id);
   await falha.recuperacao.solicitar(email);
   assert.equal(db.prepare("SELECT count(*) AS n FROM recuperacao").get()!.n,0);
 });
});

describe("REQ 16 — Notificações e confirmação", () => {
  const dados = { nome: "Tutor Teste", cpf: "123.456.789-01", telefone: "71988887777" };
  function nova() {
    db.prepare(
      "UPDATE tutores SET email='tutor@example.test',canal_email=1 WHERE id=(SELECT tutor_id FROM animais WHERE id=1)",
    ).run();
    const data = relogio.agora().data;
    const livre = s.agendamento.horariosDisponiveis(recepcao, 1, data, 1).horarios.find((h) => !h.ocupado && !h.passado)!;
    return s.agendamento.agendar(recepcao, { animalId: 1, profissionalId: 1, data, hora: livre.hora });
  }
  const tokenDoEmail = () =>
    mensagens
      .find((m) => m.includes("/confirmar-consulta#"))!
      .split("#")
      .at(-1)!;

  it("exige e-mail válido no cadastro e permite regularizar tutor antigo", () => {
    assert.equal(
      status(() => s.tutores.cadastrar(recepcao, dados)),
      400,
    );
    const tutor = s.tutores.cadastrar(recepcao, { ...dados, email: "tutor@example.test" });
    db.prepare("UPDATE tutores SET email='' WHERE id=?").run(tutor.id);
    assert.equal(
      status(() => s.tutores.atualizar(recepcao, tutor.id, dados)),
      400,
    );
    assert.equal(
      s.tutores.atualizar(recepcao, tutor.id, { ...dados, email: "novo@example.test", canalEmail: false }).email,
      "novo@example.test",
    );
  });

  it("persiste o agendamento e só confirma por ação explícita; permite check-in posterior", async () => {
    const c = nova();
    assert.ok(s.notificacoes.painel(recepcao).envios.some((e) => e.tipo === "agendamento" && e.estado === "Na fila"));
    await s.notificacoes.processar();
    const token = tokenDoEmail();
    assert.equal(s.notificacoes.consultar(token).status, "Agendada");
    const depois = montarServicos(db, { agora: () => ({ ...relogio.agora(), data: AMANHA }) }, caixa);
    assert.equal(
      status(() => depois.notificacoes.confirmar(token)),
      409,
    );
    assert.equal(
      status(() => s.notificacoes.confirmar("invalido")),
      404,
    );
    assert.equal(s.notificacoes.confirmar(token).status, "Confirmada");
    assert.equal(s.notificacoes.confirmar(token).status, "Confirmada");
    assert.equal(s.agendamento.fazerCheckIn(recepcao, c.id).status, "Aguardando");
    assert.equal(
      status(() => s.notificacoes.confirmar(token)),
      409,
    );
    assert.equal(db.prepare("SELECT hash FROM confirmacoes WHERE consulta_id=?").get(c.id)!.hash === token, false);
  });

  it("publica cancelamento, bloqueia seu link e gera lembretes uma vez", async () => {
    const c = nova();
    db.prepare(
      "INSERT INTO vacinacoes(animal_id,profissional_id,veterinario,nome,aplicacao,lote,proxima_dose) VALUES(1,1,'Teste','Vacina de teste','2026-11-10','L1','2026-11-17')",
    ).run();
    await s.notificacoes.processar();
    const token = tokenDoEmail();
    s.agendamento.cancelar(recepcao, c.id);
    assert.equal(
      status(() => s.notificacoes.confirmar(token)),
      409,
    );
    await s.notificacoes.processar();
    await s.notificacoes.processar();
    for (const assunto of ["Consulta cancelada", "Lembrete de vacinação"])
      assert.equal(mensagens.filter((m) => m.split("\n")[1] === assunto).length, 1);
    assert.ok(mensagens.some((m) => m.includes("Lembrete de consulta")));
  });

  it("reagenda falhas com espera, limita permissões e permite reenvio manual", async () => {
    let instante = +relogio.agora().instante;
    const alternativo = { agora: () => ({ ...relogio.agora(), instante: new Date(instante) }) };
    const falha = montarServicos(db, alternativo, {
      async enviar() {
        throw new Error("SMTP");
      },
    });
    s.notificacoes.configurar(admin, "consulta", false);
    nova();
    await falha.notificacoes.processar();
    await falha.notificacoes.processar();
    let envio = s.notificacoes.painel(admin).envios[0];
    assert.equal(envio.estado, "Falhou");
    assert.equal(envio.tentativas, 1);
    instante += 60000;
    await falha.notificacoes.processar();
    instante += 300000;
    await falha.notificacoes.processar();
    envio = s.notificacoes.painel(admin).envios[0];
    assert.equal(envio.tentativas, 3);
    assert.equal(
      status(() => s.notificacoes.painel(veterinario)),
      403,
    );
    assert.equal(
      status(() => s.notificacoes.reenviar(veterinario, envio.id)),
      403,
    );
    assert.equal(
      status(() => s.notificacoes.configurar(recepcao, "consulta", true)),
      403,
    );
    s.notificacoes.reenviar(recepcao, envio.id);
    await s.notificacoes.processar();
    assert.equal(s.notificacoes.painel(admin).envios[0].estado, "Enviada");
    assert.equal(
      status(() => s.notificacoes.reenviar(recepcao, envio.id)),
      409,
    );
  });
});

it("REQ 16 — envia avisos operacionais sem a preferência de lembretes", async () => {
  db.prepare("UPDATE tutores SET email='ana@example.test',canal_email=0 WHERE id=(SELECT tutor_id FROM animais WHERE id=1)").run();
  const data = relogio.agora().data;
  const horario = s.agendamento.horariosDisponiveis(recepcao, 1, data, 1).horarios.find(h => !h.ocupado && !h.passado)!;
  const marcada = s.agendamento.agendar(recepcao, { animalId: 1, profissionalId: 1, data, hora: horario.hora });
  await s.notificacoes.processar();
  assert.ok(mensagens.some(m => m.startsWith("ana@example.test\nConsulta agendada") && m.includes("/confirmar-consulta#")));
  assert.ok(!mensagens.some(m => m.startsWith("ana@example.test\nLembrete")));
  s.agendamento.cancelar(recepcao, marcada.id);
  await s.notificacoes.processar();
  assert.ok(mensagens.some(m => m.startsWith("ana@example.test\nConsulta cancelada")));
});

describe("REQ 17 — Relatórios gerenciais", () => {
  const periodo = { de: "2026-11-10", ate: "2026-11-10" };
  function finalizar() {
    const id = Number(db.prepare("SELECT id FROM consultas WHERE animal_id=1 AND profissional_id=1 AND data=? LIMIT 1").get(periodo.de)!.id);
    db.prepare("UPDATE consultas SET motivo='Retorno' WHERE id=?").run(id);
    const ficha = s.clinica.iniciar(veterinario, id);
    s.clinica.salvar(veterinario,id,{
      ...ficha.registro,versao:ficha.versao,finalizar:true,queixa:"Retorno",diagnostico:"Avaliação",
      procedimentos:[{descricao:"Citologia",valorCentavos:250}],
    });
    return id;
  }

  it("conta finalizações e retornos com filtros de espécie, profissional e data", () => {
    finalizar();
    const filtro={...periodo,tipo:"atendimentos",veterinario:1,especie:"Canina"};
    assert.deepEqual(s.relatorios.gerar(admin,filtro).resultado.total,["Total","1","1","1"]);
    for(const outros of [{veterinario:2},{especie:"Felina"},{de:AMANHA,ate:AMANHA}]){
      const resultado=s.relatorios.gerar(admin,{...filtro,...outros}).resultado;
      assert.deepEqual(resultado.linhas,[]);
      assert.deepEqual(resultado.total,["Total","0","0","0"]);
    }
  });

  it("registra datas novas e distingue previsões vacinais de histórico sem data", () => {
    const pet=s.animais.cadastrar(recepcao,1,{nome:"Novo",especie:"Canina",sexo:"Macho",nascimento:"2026-01-01"});
    db.prepare("INSERT INTO vacinacoes(animal_id,profissional_id,veterinario,nome,aplicacao,lote,proxima_dose) VALUES(?,1,'Paulo','V1','2026-10-01','L1','2026-11-09')").run(pet.id);
    const {resultado}=s.relatorios.gerar(admin,{...periodo,tipo:"animais",especie:"Canina",veterinario:2});
    assert.equal(resultado.filtros.veterinario,null);
    assert.equal(resultado.linhas.length,1);
    assert.equal(resultado.total[1],"1");
    assert.equal(resultado.total[3],"1");
    assert.ok(Number(resultado.total[6])>0);
  });

  it("compara situações reais com período anterior e trata denominadores vazios", () => {
    db.prepare("INSERT INTO consultas(animal_id,profissional_id,data,hora,motivo,status,criado_em) VALUES(1,1,'2026-11-09','09:00','Retorno','Cancelada','2026-11-08')").run();
    const {resultado}=s.relatorios.gerar(admin,{...periodo,tipo:"consultas",veterinario:1,especie:"Canina"});
    assert.ok(resultado.linhas.some(l=>l[0]==="Cancelada" && l[1]==="0" && l[3]==="1" && l[4]==="-100%"));
    assert.ok(resultado.linhas.every(l=>l[0]!=="Faltas"));
    const vazio=s.relatorios.gerar(admin,{tipo:"consultas",de:"2027-01-01",ate:"2027-01-01"}).resultado;
    assert.deepEqual(vazio.total,["Total de agendamentos","0","0%","0","—"]);
  });

  it("usa recebimentos e itens reais, congela a prévia e registra as exportações", async () => {
    const id=finalizar();
    s.faturamento.configurar(admin,1000);
    const f={...periodo,tipo:"financeiro",veterinario:1,especie:"Canina"};
    const antes=s.relatorios.gerar(admin,f);
    assert.deepEqual(antes.resultado.total,["Total","0","R$\u00a00,00","—"]);
    s.faturamento.pagar(recepcao,id,{forma:"Pix",valor:1250,confirmado:true});
    const depois=s.relatorios.gerar(admin,f);
    assert.deepEqual(depois.resultado.total,["Total","2","R$\u00a012,50","R$\u00a012,50"]);
    assert.equal(depois.resultado.linhas[1][0],"Citologia");
    assert.deepEqual(s.relatorios.obter(admin,antes.id),antes.resultado);
    const {csvRelatorio,pdfRelatorio}=await import("@/server/infra/documentos/relatorio");
    assert.match(csvRelatorio(depois.resultado),/"Citologia";"1";"R\$\s2,50"/);
    assert.match(csvRelatorio(depois.resultado),/Canina/);
    assert.equal(Buffer.from(await pdfRelatorio(depois.resultado)).subarray(0,4).toString(),"%PDF");
    s.relatorios.exportado(admin,depois.id,"PDF");
    assert.equal(s.relatorios.painel(admin).recentes[0].formato,"PDF");
    assert.equal(s.relatorios.painel(admin).recentes[0].autor,admin.nome);
  });

  it("reserva geração, histórico e exportação para administração", () => {
    const f={...periodo,tipo:"consultas"};
    const r=s.relatorios.gerar(admin,f);
    for(const sessao of [recepcao,veterinario]){
      assert.equal(status(()=>s.relatorios.painel(sessao)),403);
      assert.equal(status(()=>s.relatorios.gerar(sessao,f)),403);
      assert.equal(status(()=>s.relatorios.obter(sessao,r.id)),403);
      assert.equal(status(()=>s.relatorios.exportado(sessao,r.id,"CSV")),403);
    }
    assert.equal(status(()=>s.relatorios.gerar(admin,{...f,ate:"2026-11-09"})),400);
  });
});
