# ADR-013 — Seleção do escopo funcional da Etapa Final

- **Status:** Aceito
- **Data:** 29/11/2026
- **Origem:** Planejamento dos incrementos da Etapa Final

## Contexto

A Etapa 2 entregou os REQs 01, 02, 04, 05, 07 e 09. O primeiro incremento da Etapa Final acrescentou os REQs 06 e 08. Com cadastros, acesso e agenda validados, o VetCare cobre oito dos 17 requisitos (47,1%). A meta mínima exige seis entregas adicionais.

## Decisão

Priorizar a continuidade do trabalho da clínica, da consulta agendada ao atendimento e, em seguida, ao registro financeiro. Entregar dois incrementos sequenciais, cada um com implementação, testes, documentação e integração antes do início do seguinte.

1. **Clínico (REQs 10–13).** Registrar atendimento, manter prontuário, registrar vacinação e emitir prescrição. O atendimento finalizado identifica os procedimentos e conserva os valores informados, quando disponíveis.
2. **Financeiro (REQs 14–15).** Registrar pagamento e apresentar o dashboard financeiro a partir dos dados operacionais. A conclusão deste incremento leva a 14/17 requisitos (82,4%).

Adiar recuperação de senha (03), notificações (16) e relatórios gerenciais (17) até atingir o mínimo. A meta adicional continua sendo 17/17.

### Alternativas consideradas

- Antecipar funcionalidades independentes, como recuperação de senha, ajudaria na contagem, mas deixaria lacunas entre agendamento, registro clínico e pagamento.
- Desenvolver clínico e financeiro em paralelo exigiria definir e testar cobranças antes de validar como os procedimentos são registrados. A sequência escolhida permite verificar essa origem de dados primeiro.

## Consequências

### Positivas

- A equipe consegue demonstrar o percurso de um paciente com dados persistidos em cada incremento.
- A validação separada permite localizar regressões e revisar os vínculos com a agenda antes de usar os procedimentos no financeiro.

### Negativas

- O registro clínico finalizado só poderá alimentar cobranças quando o incremento financeiro for entregue.
- Os benefícios da recuperação de senha, das notificações e dos relatórios ficam para depois do mínimo obrigatório.
