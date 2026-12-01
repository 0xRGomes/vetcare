import { createHash, randomBytes } from "node:crypto";
import type { Email } from "./Email";
import { TAMANHO_MINIMO_DA_SENHA } from "./AuthService";
import { ErroDeValidacao } from "@/server/domain/erros";
import type { UsuarioRepository, Relogio, HashDeSenha, TransacaoRepository } from "@/server/domain/repositorios";

interface Tokens {
  reservar(chave: string, agora: number): boolean;
  emitir(id: number, hash: string, validade: number, versao: number): void;
  buscar(hash: string, agora: number): number | null;
  remover(hash: string): void;
  revogar(id: number): void;
}
const resumo = (texto: string) => createHash("sha256").update(texto).digest("hex");
export class RecuperacaoService {
  constructor(
    private tokens: Tokens,
    private usuarios: UsuarioRepository,
    private senhas: HashDeSenha,
    private tx: TransacaoRepository,
    private relogio: Relogio,
    private email: Email,
    private base: string,
  ) {}
  async solicitar(entrada: unknown) {
    if (typeof entrada !== "string" || entrada.length > 254) return;
    const destino = entrada.trim().toLowerCase();
    const agora = this.relogio.agora().instante.getTime();
    const token = randomBytes(32).toString("hex"),
      hash = resumo(token);
    const emitir = this.tx.executar(() => {
      if (!this.tokens.reservar(resumo(destino), agora)) return false;
      const usuario = this.usuarios.buscarPorEmail(destino);
      if (!usuario?.ativo) return false;
      this.tokens.emitir(usuario.id, hash, agora + 1800000, usuario.versaoSessao);
      return true;
    });
    if (emitir)
      try {
        const link = new URL("/redefinir", this.base);
        link.hash = token;
        await this.email.enviar(destino, "VetCare · Recuperação de senha", `Use este link em até 30 minutos:\n${link.href}`);
      } catch {
        this.tokens.remover(hash);
        console.warn("[vetcare] Falha na entrega do e-mail de recuperação.");
      }
  }
  async redefinir(token: unknown, senha: unknown) {
    const invalido = () => new ErroDeValidacao("Link inválido ou expirado. Solicite outro.");
    if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) throw invalido();
    if (typeof senha !== "string" || senha.length < TAMANHO_MINIMO_DA_SENHA)
      throw new ErroDeValidacao("Use pelo menos 8 caracteres.");
    const hash = resumo(token),
      agora = () => this.relogio.agora().instante.getTime();
    const id = this.tokens.buscar(hash, agora());
    if (!id) throw invalido();
    const usuario = this.usuarios.buscarPorId(id)!;
    if (await this.senhas.conferir(senha, usuario.senhaHash)) throw new ErroDeValidacao("Escolha uma senha diferente da atual.");
    const nova = await this.senhas.gerar(senha);
    this.tx.executar(() => {
      if (this.tokens.buscar(hash, agora()) !== id) throw invalido();
      this.tokens.remover(hash);
      this.usuarios.definirSenha(id, nova, false);
      this.tokens.revogar(id);
    });
  }
}
