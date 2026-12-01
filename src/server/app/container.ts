import { ReportEngine } from "./relatorios/ReportEngine";
import { RelatoriosSqlite } from "@/server/infra/db/RelatoriosSqlite";
import { smtp } from "@/server/infra/email/smtp";
import { RecuperacaoSqlite } from "@/server/infra/db/RecuperacaoSqlite";
import { RecuperacaoService } from "./auth/RecuperacaoService";
// Raiz de composição: liga os serviços de Aplicação às implementações de Infraestrutura.
// É o único ponto em que a Aplicação conhece classes concretas da Infraestrutura.

import { FaturamentoService } from "./financeiro/FaturamentoService";
import { DashboardService } from "./financeiro/DashboardService";
import { FinanceiroSqlite } from "@/server/infra/db/FinanceiroSqlite";
import { ClinicaSqlite } from "@/server/infra/db/ClinicaSqlite";
import { ClinicalRecordService } from "./prontuario/ClinicalRecordService";
import { PrescriptionEngine } from "./prontuario/PrescriptionEngine";
import { VaccineManager } from "./prontuario/VaccineManager";
import { auditoriaClinica } from "./prontuario/auditoria";
import type { DatabaseSync } from "node:sqlite";
import { abrirBanco, atualizarEsquema } from "@/server/infra/db/conexao";
import { bancoVazio, carregarDadosIniciais } from "@/server/infra/db/dados-iniciais";
import {
  SqliteAnimalRepository,
  SqliteAuditoriaRepository,
  SqliteConsultaRepository,
  SqliteProfissionalRepository,
  SqliteTutorRepository,
  SqliteTransacaoRepository,
  SqliteUsuarioRepository,
} from "@/server/infra/db/repositorios";
import type { Relogio } from "@/server/domain/repositorios";
import { NotificationService } from "./notificacoes/NotificationService";
import { NotificacoesSqlite } from "@/server/infra/db/NotificacoesSqlite";
import { horarioDaClinica, relogioDoSistema } from "@/server/infra/relogio";
import { emissorJwt } from "@/server/infra/security/jwt";
import { hashScrypt } from "@/server/infra/security/senha";
import { AgendaQueryEngine } from "./agendamento/AgendaQueryEngine";
import { AgendamentoService } from "./agendamento/AgendamentoService";
import { SlotConflictManager } from "./agendamento/SlotConflictManager";
import { AuthService } from "./auth/AuthService";
import { RBACManager } from "./auth/RBACManager";
import { TokenSessionService } from "./auth/TokenSessionService";
import { UsuarioService } from "./auth/UsuarioService";
import { AnimalService } from "./cadastros/AnimalService";
import { ProfissionalService } from "./cadastros/ProfissionalService";
import { TutorService } from "./cadastros/TutorService";

// A conexão com o banco é única por processo e sobrevive às recargas do modo de desenvolvimento;
// os serviços são leves e remontados a cada recarga, para que alterações no código valham na hora.
const global = globalThis as typeof globalThis & { __vetcareDb?: DatabaseSync };

function banco(): DatabaseSync {
  if (!global.__vetcareDb) {
    const db = abrirBanco();
    if (process.env.VETCARE_SEED !== "0" && bancoVazio(db)) {
      carregarDadosIniciais(db, relogioDoSistema.agora().data);
    }
    global.__vetcareDb = db;
  } else {
    // A conexão pode ter sobrevivido a uma atualização de esquema durante o desenvolvimento.
    atualizarEsquema(global.__vetcareDb);
  }
  return global.__vetcareDb;
}

/** Monta os serviços sobre um banco e um relógio. Os testes usam um banco em memória e um relógio fixo. */
export function montarServicos(db: DatabaseSync, relogio: Relogio = relogioDoSistema, email = smtp) {

  const usuarios = new SqliteUsuarioRepository(db);
  const profissionais = new SqliteProfissionalRepository(db);
  const transacao = new SqliteTransacaoRepository(db);
  const tutores = new SqliteTutorRepository(db);
  const animais = new SqliteAnimalRepository(db);
  const consultas = new SqliteConsultaRepository(db);
  const auditoria = new SqliteAuditoriaRepository(db);

  const rbac = new RBACManager();
  const sessoes = new TokenSessionService(emissorJwt, usuarios);
  const conflitos = new SlotConflictManager(consultas, relogio);

  const repoFinanceiro = new FinanceiroSqlite(db);
  const faturamento = new FaturamentoService(repoFinanceiro,rbac,transacao,auditoria,relogio);
  const repoClinico = new ClinicaSqlite(db);
  const auditar = auditoriaClinica(auditoria, relogio);
  return {
    rbac,
    notificacoes: new NotificationService(new NotificacoesSqlite(db), rbac, relogio, email, process.env.APP_BASE_URL || "http://localhost:3000", horarioDaClinica),
    relatorios: new ReportEngine(new RelatoriosSqlite(db), rbac, relogio,
      f => repoFinanceiro.recebidas(f.de, f.ate, f.veterinario, f.especie),
      instante => horarioDaClinica(instante).slice(0, 10)),
    recuperacao: new RecuperacaoService(new RecuperacaoSqlite(db),usuarios,hashScrypt,transacao,relogio,email,process.env.APP_BASE_URL || "http://localhost:3000"),
    faturamento,
    dashboard: new DashboardService(repoFinanceiro,rbac,relogio),
    async recibo(sessao: import("@/server/domain/modelos").Sessao,id: number) {
      const cobranca = faturamento.recibo(sessao,id);
      const { pdfRecibo } = await import("@/server/infra/documentos/recibo");
      return pdfRecibo(cobranca);
    },
    clinica: new ClinicalRecordService(repoClinico, consultas, auditar, transacao, rbac, relogio, id => repoFinanceiro.gerar(id)),
    vacinas: new VaccineManager(repoClinico, transacao, rbac, relogio, auditar),
    prescricoes: new PrescriptionEngine(repoClinico, rbac, auditar, async ficha => {
      const { pdfPrescricao } = await import("@/server/infra/documentos/prescricao");
      return pdfPrescricao(ficha);
    }),
    sessoes,
    auth: new AuthService(usuarios, hashScrypt, sessoes, auditoria, relogio),
    usuarios: new UsuarioService(usuarios, profissionais, hashScrypt, auditoria, rbac, relogio, transacao,email),
    tutores: new TutorService(tutores, consultas, rbac, relogio),
    animais: new AnimalService(animais, tutores, consultas, rbac, relogio),
    profissionais: new ProfissionalService(profissionais, usuarios, consultas, hashScrypt, auditoria, transacao, rbac, relogio,email),
    agendamento: new AgendamentoService(consultas, animais, profissionais, conflitos, rbac, relogio, transacao),
    agenda: new AgendaQueryEngine(consultas, profissionais, tutores, animais, rbac, relogio),
  };
}

export type Servicos = ReturnType<typeof montarServicos>;

let instancia: Servicos | undefined;

export function servicos(): Servicos {
  return (instancia ??= montarServicos(banco()));
}
