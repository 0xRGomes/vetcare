const real = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const dinheiro = (centavos: number) => real.format(centavos / 100);

export function lerCentavos(valor: FormDataEntryValue | null) {
  const texto = String(valor ?? "").trim();
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(texto)) throw new Error("Informe um valor em reais, com até duas casas decimais.");
  const [inteiro, fracao = ""] = texto.split(/[.,]/);
  const centavos = Number(inteiro + fracao.padEnd(2, "0"));
  if (!Number.isSafeInteger(centavos)) throw new Error("Valor fora do intervalo permitido.");
  return centavos;
}
