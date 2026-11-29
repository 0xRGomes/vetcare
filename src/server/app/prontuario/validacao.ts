import { ErroDeValidacao } from "@/server/domain/erros";

export function texto(valor: unknown, campo: string, obrigatorio = false) {
  if (typeof valor !== "string" || valor.length > 4000 || (obrigatorio && !valor.trim()))
    throw new ErroDeValidacao(`Confira o campo ${campo}.`);
  return valor.trim();
}
