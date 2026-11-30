# ADR-014 — Registro manual de recebimentos externos

- **Status:** Aceito
- **Data:** 29/11/2026
- **Origem:** Etapa Final, incremento financeiro (REQs 14 e 15)

## Contexto

Na página 13, a Arquitetura do Sistema VetCare identifica FaturamentoService, PagamentoGateway e ContaRepository na gestão financeira. No fluxo aprovado, a clínica recebe por Pix, cartão ou dinheiro fora do VetCare. A recepção precisa conferir a cobrança, registrar o recebimento e entregar um recibo. A administração precisa distinguir o que recebeu do que ainda tem a receber.

## Decisão

O FaturamentoService gera uma cobrança quando o atendimento é finalizado. Valores em centavos e descrições ficam vinculados ao registro daquele atendimento. O operador seleciona a forma de pagamento e confirma o recebimento integral. Pagamento, responsável e auditoria são persistidos na mesma transação. Cada cobrança admite um único pagamento. O DashboardService consulta esses registros.

Uma integração real com PagamentoGateway exigiria conciliação com um provedor e tratamento de falhas externas. Um gateway simulado indicaria sucesso sem evidência de recebimento. Ambas as alternativas foram descartadas para este incremento.

## Consequências

### Positivas

- A recepção registra as quatro formas de pagamento pelo mesmo fluxo e emite novamente o recibo com os valores históricos.
- O relatório distingue a data da consulta da data em que o operador registrou o recebimento.

### Negativas

- A conferência do recebimento externo é responsabilidade do operador. O recibo documenta o registro feito na clínica.
- Parcelamento, estorno e conciliação bancária exigiriam regras e contratos adicionais.
