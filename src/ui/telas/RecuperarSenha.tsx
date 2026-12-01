"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { MolduraDeAcesso } from "../MolduraDeAcesso";
import { api, mensagemDe } from "../api";
export function RecuperarSenha({ redefinir = false }: { redefinir?: boolean }) {
  const [mensagem, setMensagem] = useState(""),
    [ocupado, setOcupado] = useState(false);
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    setOcupado(true);
    try {
      if (redefinir && dados.get("senha") !== dados.get("confirmacao")) throw new Error("As senhas precisam coincidir.");
      await api("/api/auth/" + (redefinir ? "redefinir" : "recuperar"), {
        metodo: "POST",
        corpo: redefinir ? { senha: dados.get("senha"), token: location.hash.slice(1) } : { email: dados.get("email") },
      });
      if (redefinir) location.replace("/login");
      else setMensagem("Se houver uma conta ativa para este e-mail, confira sua caixa de entrada.");
    } catch (e) {
      setMensagem(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <MolduraDeAcesso>
      {(celular) => (
        <form className={celular ? "stack" : "lg-form"} onSubmit={enviar}>
          <h1>{redefinir ? "Redefinir senha" : "Recuperar senha"}</h1>
          {redefinir ? (
            <>
              {["senha", "confirmacao"].map((campo, i) => (
                <label className="field" key={campo}>
                  {i ? "Confirme a nova senha" : "Nova senha"}
                  <input className="inp" name={campo} type="password" minLength={8} autoComplete="new-password" required />
                </label>
              ))}
            </>
          ) : (
            <label className="field">
              E-mail cadastrado
              <input className="inp" type="email" name="email" autoComplete="email" required />
            </label>
          )}
          {mensagem && <p role="status">{mensagem}</p>}
          <button className={celular ? "btn" : "entrar"} disabled={ocupado}>
            {redefinir ? "Salvar nova senha" : "Enviar link"}
          </button>
          <Link href="/login">Voltar para entrar</Link>
        </form>
      )}
    </MolduraDeAcesso>
  );
}
