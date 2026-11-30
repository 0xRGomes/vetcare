import { iniciais } from "./status";

export function AvatarHome({ nome }: { nome: string }) {
  return (
    <span className="av sm" style={{ background: "#A3CF8F", color: "#0B2A66" }} aria-label={nome}>
      {iniciais(nome)}
    </span>
  );
}
