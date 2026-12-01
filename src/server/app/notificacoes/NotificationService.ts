import { createHash, randomBytes } from "node:crypto";
import { dataBR, somarDias } from "@/lib/datas";
import { ErroAcessoNegado, ErroDeConflito, ErroDeValidacao, ErroNaoEncontrado } from "@/server/domain/erros";
import type { Sessao } from "@/server/domain/modelos";
import type { Relogio } from "@/server/domain/repositorios";
import type { Email } from "../auth/Email";
import type { RBACManager } from "../auth/RBACManager";

export const TIPOS = {
  agendamento: "Consulta agendada",
  cancelamento: "Consulta cancelada",
  consulta: "Lembrete de consulta",
  vacina: "Lembrete de vacinação",
};
export type Tipo = keyof typeof TIPOS;
export type Envio = {
  id: number;
  tipo: Tipo;
  estado: string;
  tentativas: number;
  criadaEm: string;
  animal: string;
  tutor: string;
};
export type Destino = {
  id: number;
  tipo: Tipo;
  tentativas: number;
  consultaId: number | null;
  estadoConsulta: string | null;
  data: string;
  hora: string | null;
  animal: string;
  email: string;
  autorizado: number;
};
export type Confirmacao = { id: number; animal: string; data: string; hora: string; status: string };
export interface Fila {
  listar(): Envio[];
  regras(): { tipo: Tipo; ativa: number }[];
  configurar(tipo: Tipo, ativa: boolean): void;
  reagendar(id: number): boolean;
  gerar(inicio: string, limite: string, hoje: string, vacina: string): void;
  reservar(agora: number): Destino | null;
  concluir(id: number, tentativa: number, estado: string, quando: number): void;
  guardarConfirmacao(id: number, hash: string, email: string): void;
  consulta(hash: string): Confirmacao | null;
  confirmar(id: number, hash: string, agora: string): boolean;
}
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const chave = (data: string, hora: string) => data + "T" + hora;
export class NotificationService {
  constructor(
    private fila: Fila,
    private rbac: RBACManager,
    private relogio: Relogio,
    private email: Email,
    private base: string,
    private horario: (instante: Date) => string,
  ) {}
  painel(sessao: Sessao) {
    this.rbac.exigir(sessao, "notificacoes", "ler");
    return { envios: this.fila.listar(), regras: this.fila.regras() };
  }
  configurar(sessao: Sessao, tipo: unknown, ativa: unknown) {
    if (sessao.perfil !== "ADMINISTRADOR") throw new ErroAcessoNegado();
    if (typeof tipo !== "string" || !Object.hasOwn(TIPOS, tipo) || typeof ativa !== "boolean")
      throw new ErroDeValidacao("Regra inválida.");
    this.fila.configurar(tipo as Tipo, ativa);
  }
  reenviar(sessao: Sessao, id: unknown) {
    this.rbac.exigir(sessao, "notificacoes", "escrever");
    if (typeof id !== "number" || !Number.isSafeInteger(id)) throw new ErroDeValidacao("Envio inválido.");
    if (!this.fila.reagendar(id)) throw new ErroDeConflito("Somente envios com falha podem ser reenviados.");
  }
  private consulta(token: unknown) {
    const c = typeof token === "string" && /^[a-f0-9]{64}$/.test(token) ? this.fila.consulta(hash(token)) : null;
    if (!c) throw new ErroNaoEncontrado("Link de confirmação inválido.");
    const agora = this.relogio.agora();
    return { ...c, futura: chave(c.data, c.hora) > chave(agora.data, agora.hora) };
  }
  consultar(token: unknown) {
    const { animal, data, hora, status, futura } = this.consulta(token);
    return { animal, data, hora, status, confirmavel: futura && status === "Agendada" };
  }
  confirmar(token: unknown) {
    const c = this.consulta(token);
    if (c.futura && c.status === "Confirmada") return this.consultar(token);
    const agora = this.relogio.agora();
    if (
      !c.futura ||
      c.status !== "Agendada" ||
      !this.fila.confirmar(c.id, hash(token as string), chave(agora.data, agora.hora))
    ) {
      throw new ErroDeConflito("Esta consulta não pode mais ser confirmada.");
    }
    return this.consultar(token);
  }
  async processar() {
    const agora = this.relogio.agora();
    const inicio = chave(agora.data, agora.hora);
    this.fila.gerar(inicio, this.horario(new Date(+agora.instante + 86400000)), agora.data, somarDias(agora.data, 7));
    while (true) {
      const envio = this.fila.reservar(+this.relogio.agora().instante);
      if (!envio) break;
      await this.enviar(envio);
    }
  }
  private async enviar(envio: Destino) {
    const agora = this.relogio.agora();
    const futuro = chave(envio.data, envio.hora ?? "23:59") > chave(agora.data, agora.hora);
    const consultaAtiva = envio.estadoConsulta === "Agendada" || envio.estadoConsulta === "Confirmada";
    if (
      !envio.autorizado ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(envio.email) ||
      (envio.tipo === "vacina" && !futuro) ||
      (["agendamento", "consulta"].includes(envio.tipo) && (!futuro || !consultaAtiva))
    ) {
      this.fila.concluir(envio.id, envio.tentativas, "Dispensada", 0);
      return;
    }
    try {
      const assunto = TIPOS[envio.tipo];
      let texto = `${assunto} de ${envio.animal} em ${dataBR(envio.data)}${envio.hora ? " às " + envio.hora : ""}.\nVetCare`;
      if (envio.tipo === "agendamento" && envio.estadoConsulta === "Agendada") {
        const token = randomBytes(32).toString("hex");
        const link = new URL("/confirmar-consulta", this.base);
        link.hash = token;
        this.fila.guardarConfirmacao(envio.consultaId!, hash(token), envio.email);
        texto += `\nPara confirmar a consulta, abra o link e selecione Confirmar consulta:\n${link.href}`;
      }
      await this.email.enviar(envio.email, assunto, texto);
    } catch {
      const novaTentativa = envio.tentativas < 3 ? +this.relogio.agora().instante + 60000 * 5 ** (envio.tentativas - 1) : 0;
      this.fila.concluir(envio.id, envio.tentativas, "Falhou", novaTentativa);
      return;
    }
    this.fila.concluir(envio.id, envio.tentativas, "Enviada", 0);
  }
}
