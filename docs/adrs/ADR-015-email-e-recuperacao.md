# ADR-015 — E-mail local e recuperação de senha

- **Status:** Aceito
- **Data:** 30/11/2026
- **Origem:** Etapa Final, REQ 03, complemento às ADRs 006 e 010

## Contexto

As contas da clínica já exigem a troca da senha provisória. A recuperação por link prevista na ADR-006 depende de um canal de entrega demonstrável.

## Decisão

A aplicação envia mensagens através da interface Email. O adaptador SMTP entrega ao Mailpit no loopback do WSL. O cadastro e a geração administrativa confirmam a gravação da conta antes da entrega. Uma falha orienta a administração a gerar outra senha para a conta existente.

A recuperação usa 32 bytes aleatórios. O link carrega o segredo no fragmento da URL, que o navegador envia ao redefinir a senha no corpo de um POST. O SQLite guarda o SHA-256, a validade e a versão de sessão vinculada à emissão. A janela de 30 minutos admite cinco solicitações por endereço. Uma nova emissão substitui o token anterior. Consumo, troca do hash de senha, desbloqueio e revogação das sessões ocorrem na mesma transação.

## Consequências

A caixa local permite demonstrar entrega e leitura sem credenciais de provedores. Quem acessa a caixa consegue ler o conteúdo das mensagens, inclusive credenciais temporárias. A demonstração requer uma máquina de confiança. O transporte pode atender a novos fluxos através da mesma interface.
