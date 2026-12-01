# ADR-016 — Notificações por e-mail e confirmação de consultas

- **Status:** Aceito
- **Data:** 30/11/2026
- **Origem:** Etapa Final, REQ 16

## Contexto

A [ADR-007](ADR-007-notificacoes-assincronas.md) define a fila e propõe e-mail e WhatsApp. O incremento de autenticação já disponibiliza SMTP local demonstrável.

## Decisão

O escopo acadêmico usa exclusivamente e-mail. A integração com WhatsApp fica fora desse escopo porque dependeria de um provedor adicional, credenciais e configuração de entrega. O Mailpit recebe as mensagens no WSL via SMTP local.

O SQLite registra agendamentos e cancelamentos na fila com a própria transição da consulta. Uma rotina separada gera lembretes a cada 30 segundos e envia itens reservados no banco. Chaves únicas por tipo e consulta ou vacinação evitam que a rotina gere o mesmo aviso duas vezes. A administração configura os tipos ativos. A recepção e a administração consultam a fila e podem reenviar falhas.

O link individual de agendamento usa um segredo de 32 bytes no fragmento da URL. O banco guarda apenas seu SHA-256 associado à consulta e ao endereço de destino. Uma ação explícita altera a consulta de Agendada para Confirmada enquanto ela estiver no futuro. O check-in permanece independente dessa confirmação.

## Consequências

O SMTP fica fora do caminho de agendamento, cancelamento e atendimento. O banco distingue geração, processamento, aceite SMTP, falha e descarte. O SMTP pode ter resultado incerto se a conexão cair no momento do aceite. Uma reserva abandonada exige revisão manual. Um reenvio em caso incerto pode entregar uma cópia. Na demonstração, o aceite corresponde ao recebimento na caixa local do Mailpit.
