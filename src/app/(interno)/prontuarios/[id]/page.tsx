import { TelaProntuario } from "@/ui/telas/Prontuario";

export default async function Pagina({ params }: PageProps<"/prontuarios/[id]">) {
  const id = Number((await params).id);
  return <TelaProntuario key={id} id={id} />;
}
