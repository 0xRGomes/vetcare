import { ErroDeValidacao } from "@/server/domain/erros";

export interface Email {
  enviar(destino: string, assunto: string, texto: string): Promise<void>;
}
export async function enviarCredenciais(email: Email, destino: string, senha: string) {
  try {
    await email.enviar(
      destino,
      "VetCare · Acesso provisório",
      `E-mail: ${destino}\nSenha temporária: ${senha}\nDefina sua senha pessoal ao entrar no VetCare.`,
    );
  } catch {
    throw new ErroDeValidacao(
      "A conta está cadastrada, mas o e-mail não foi enviado. Em Usuários e perfis, gere outra senha provisória para este cadastro.",
    );
  }
}
