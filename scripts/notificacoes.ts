import { loadEnvConfig } from "@next/env";
import { setTimeout as esperar } from "node:timers/promises";

async function executar() {
  loadEnvConfig(process.cwd(), true);
  const { montarServicos } = await import("@/server/app/container");
  const { abrirBanco } = await import("@/server/infra/db/conexao");
  const notificacoes = montarServicos(abrirBanco()).notificacoes;
  do {
    try {
      await notificacoes.processar();
    } catch {
      console.error("Falha ao processar a fila de notificações.");
      if (process.argv.includes("--uma-vez")) process.exitCode = 1;
    }
    if (process.argv.includes("--uma-vez")) break;
    await esperar(30000);
  } while (true);
}
void executar();
