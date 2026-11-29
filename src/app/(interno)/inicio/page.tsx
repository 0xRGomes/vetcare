import type { Metadata } from "next";
import { InicioVeterinario } from "@/ui/telas/InicioVeterinario";
import { sessaoAtual } from "@/server/http/sessao";
import { Inicio } from "@/ui/telas/Inicio";

export const metadata: Metadata = { title: "Início" };

export default async function Pagina() {
  const sessao = await sessaoAtual();
  return sessao?.perfil === "VETERINARIO" ? <InicioVeterinario /> : <Inicio />;
}
