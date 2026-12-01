import { redirect } from "next/navigation";
import { sessaoAtual } from "@/server/http/sessao";
import { Relatorios } from "@/ui/telas/Relatorios";

export default async function Pagina() {
  const sessao = await sessaoAtual();
  if (sessao?.perfil !== "ADMINISTRADOR") redirect("/");
  return <Relatorios />;
}
