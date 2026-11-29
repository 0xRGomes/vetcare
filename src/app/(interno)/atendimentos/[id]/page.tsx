import { TelaAtendimento } from "@/ui/telas/Atendimento";

export default async function Pagina({ params }: PageProps<"/atendimentos/[id]">) {
  const id = Number((await params).id);
  return <TelaAtendimento key={id} id={id} />;
}
