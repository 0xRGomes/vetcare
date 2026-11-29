export function SaudacaoInicio({ nome, hora, celular }: { nome?: string; hora?: string; celular: boolean }) {
  const primeiroNome = nome?.trim().replace(/^Dra?\.\s*/i, "").split(/\s+/)[0];
  const periodo = hora && (hora < "12:00" ? "Bom dia" : hora < "18:00" ? "Boa tarde" : "Boa noite");
  const titulo = [periodo, primeiroNome].filter(Boolean).join(", ");
  return celular ? <h2 className="h1" style={{ marginTop: 4 }}>{titulo}</h2> : <h1>{titulo}</h1>;
}
