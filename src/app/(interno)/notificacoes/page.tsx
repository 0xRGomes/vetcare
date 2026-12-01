import { redirect } from "next/navigation";
import { sessaoAtual } from "@/server/http/sessao";
import { Notificacoes } from "@/ui/telas/Notificacoes";

export default async function Pagina() {
  const sessao = await sessaoAtual();
  if (!sessao || sessao.perfil === "VETERINARIO") redirect("/");
  return <Notificacoes administrador={sessao.perfil === "ADMINISTRADOR"} />;
}
