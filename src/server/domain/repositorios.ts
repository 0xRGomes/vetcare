// Camada de Domínio — contratos de persistência e de segurança.
// A Infraestrutura implementa estas interfaces (inversão de dependência, ADR-005).

import type {
  Animal,
  Consulta,
  ConsultaDetalhada,
  EventoDeAuditoria,
  Perfil,
  Profissional,
  Sessao,
  Tutor,
  TutorComAnimais,
  Usuario,
} from "./modelos";

export interface UsuarioRepository {
  buscarPorEmail(email: string): Usuario | null;
  buscarPorId(id: number): Usuario | null;
  registrarFalhaDeLogin(id: number, tentativas: number, bloqueadoAte: string | null): void;
  limparFalhasDeLogin(id: number): void;
  registrarAcesso(id: number, instante: string): void;
  listar(busca?: string): Usuario[];
  buscarPorProfissional(profissionalId: number): Usuario | null;
  criar(dados: DadosUsuario, senhaHash: string): number;
  atualizar(id: number, dados: DadosUsuario): void;
  definirAtivo(id: number, ativo: boolean, preservarBloqueio?: boolean): void;
  definirSenha(id: number, senhaHash: string, provisoria: boolean): void;
  administradoresAtivos(): number;
}

export interface DadosUsuario {
  nome: string;
  email: string;
  perfil: Perfil;
  profissionalId: number | null;
}

export interface AuditoriaRepository {
  registrar(quando: string, descricao: string): void;
  recentes(limite: number): EventoDeAuditoria[];
}

export interface ProfissionalRepository {
  listar(incluirInativos?: boolean): Profissional[];
  buscarPorId(id: number, incluirInativos?: boolean): Profissional | null;
  buscarPorCrmv(crmv: string): Profissional | null;
  criar(dados: DadosProfissional): number;
  atualizar(id: number, dados: DadosProfissional): void;
  definirAtivo(id: number, ativo: boolean): void;
}

export type DadosProfissional = Omit<Profissional, "id" | "ativo">;

export interface TransacaoRepository {
  executar<T>(operacao: () => T): T;
}

export type DadosTutor = Omit<Tutor, "id" | "criadoEm">;
export type DadosAnimal = Omit<Animal, "id" | "tutorId">;

export interface TutorRepository {
  listar(busca?: string): TutorComAnimais[];
  buscarPorId(id: number): TutorComAnimais | null;
  buscarPorCpf(cpf: string): Tutor | null;
  criar(dados: DadosTutor, criadoEm: string): number;
  atualizar(id: number, dados: Omit<DadosTutor, "cpf">): void;
  /** Exclusão lógica do tutor e de seus animais; o histórico é preservado. */
  excluir(id: number): void;
  total(): number;
}

export interface AnimalRepository {
  buscarPorId(id: number): Animal | null;
  criar(tutorId: number, dados: DadosAnimal, cadastradoEm: string): number;
  atualizar(id: number, dados: DadosAnimal): void;
  excluir(id: number): void;
  total(): number;
}

export interface FiltroAgenda {
  de: string;
  ate: string;
  profissionalId?: number;
}

export interface ConsultaRepository {
  listar(filtro: FiltroAgenda): ConsultaDetalhada[];
  listarFuturasDoProfissional(profissionalId: number, hoje: string, horaAtual: string): ConsultaDetalhada[];
  /** Horários ativos (não cancelados) de um profissional em uma data. */
  horariosOcupados(profissionalId: number, data: string): string[];
  horariosOcupadosDoAnimal(animalId: number, data: string): string[];
  /** Lança ErroDeConflito se o horário do profissional já estiver ocupado. */
  criar(dados: Omit<Consulta, "id" | "status">, criadoPor: number, criadoEm: string): number;
  buscarPorId(id: number): ConsultaDetalhada | null;
  atualizarStatusClinico(id: number, status: "Em atendimento" | "Concluída"): void;
  registrarChegada(id: number, hoje: string): boolean;
  cancelar(id: number): boolean;
  temConsultasProtegidasDoProfissional(profissionalId: number, aPartirDe: string, hora: string): boolean;
  temConsultasProtegidasForaDoHorario(profissionalId: number, aPartirDe: string, hora: string, dias: number[], horaInicio: string, horaFim: string): boolean;
  cancelarFuturasDoTutor(tutorId: number, aPartirDe: string, hora: string): number;
  cancelarFuturasDoAnimal(animalId: number, aPartirDe: string, hora: string): number;
}

export interface HashDeSenha {
  gerar(senha: string): Promise<string>;
  conferir(senha: string, hash: string): Promise<boolean>;
  /** Senha aleatória para o primeiro acesso de um usuário. */
  gerarProvisoria(): string;
}

export interface EmissorDeToken {
  emitir(sessao: Sessao): Promise<string>;
  /** Retorna null quando o token é inválido ou expirou. */
  verificar(token: string): Promise<Sessao | null>;
  readonly validadeEmSegundos: number;
}

export interface Relogio {
  /** Data e hora atuais no fuso da clínica. */
  agora(): { data: string; hora: string; instante: Date };
}
