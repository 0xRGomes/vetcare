import { fusoDaClinica } from "@/server/infra/relogio";
import { redirect } from "next/navigation";
import { sessaoAtual } from "@/server/http/sessao";
import { Financeiro } from "@/ui/telas/Financeiro";

export const metadata = { title: "Financeiro" };
export default async function Pagina() {
  const sessao = await sessaoAtual();
  if (!sessao || sessao.perfil === "VETERINARIO") redirect("/");
  return <Financeiro fuso={fusoDaClinica} />;
}
