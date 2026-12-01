# Requisitos funcionais — Etapa Final

A [Etapa 2](requisitos-sprint.md) entregou **6 de 17 requisitos (35,3%)**. O primeiro incremento elevou a cobertura a 8/17. O módulo clínico elevou a cobertura a 12/17. O financeiro atingiu a meta mínima de 14/17. Com relatórios gerenciais, são **17 de 17 requisitos implementados (100%) no escopo acadêmico**. Notificações continuam limitadas ao e-mail conforme a [ADR-016](adrs/ADR-016-notificacoes-por-email.md).

| Meta | Requisitos completos | Percentual |
| --- | --- | --- |
| Mínima | 14 de 17 | 82,4% |
| Adicional | 17 de 17 | 100% |

Atualize a situação, a etapa da entrega e a rastreabilidade de cada requisito após a validação. Requisitos parciais ficam fora da contagem de completos. Os nomes e fluxos de referência vêm do [protótipo](prototipo/index.html), das [ADRs](adrs/README.md) e do [registro da Etapa 2](requisitos-sprint.md). Os critérios abaixo descritos pelo protótipo precisam ser confirmados com o Documento de Requisitos original, que não está versionado no repositório.

| REQ | Funcionalidade | Estado atual | Etapa da entrega |
| --- | --- | --- | --- |
| 01 | Manter usuário | Implementado | 2 |
| 02 | Autenticar usuário | Implementado | 2 |
| 03 | Recuperar senha | Implementado | Final · Autenticação |
| 04 | Manter tutor | Implementado | 2 |
| 05 | Manter animal | Implementado | 2 |
| 06 | Manter veterinário | Implementado | Final |
| 07 | Agendar consulta | Implementado | 2, validado na Final |
| 08 | Cancelar consulta | Implementado | Final |
| 09 | Consultar agenda | Implementado | 2, validado na Final |
| 10 | Registrar atendimento | Implementado | Final · Clínico |
| 11 | Manter prontuário | Implementado | Final · Clínico |
| 12 | Registrar vacinação | Implementado | Final · Clínico |
| 13 | Emitir prescrição | Implementado | Final · Clínico |
| 14 | Registrar pagamento | Implementado | Final · Financeiro |
| 15 | Dashboard financeiro | Implementado | Final · Financeiro |
| 16 | Notificar tutor | Implementado no escopo por e-mail | Final · Notificações |
| 17 | Gerar relatórios gerenciais | Implementado | Final · Relatórios |

## Critérios de aceite e evidências

Os testes automatizados usam SQLite em memória. Os oito requisitos da base também foram exercitados pela API em banco isolado, incluindo agendamentos concorrentes entre dois processos. No Chromium, foram validados os fluxos de agenda, agendamento, cancelamento e reativação de veterinários, com telas de desktop e celular. O incremento clínico também foi exercitado no Chromium em 1440 × 960 e 390 × 844, da abertura pela agenda até a consulta do histórico, a vacinação e o download do PDF. A API foi exercitada com os três perfis em SQLite isolado.

No incremento financeiro, o Chromium percorreu agendamento, check-in, finalização, complementação de preço, pagamento, recibo e dashboard em 1440 × 960 e 390 × 844. O teste de concorrência usa duas conexões independentes a um arquivo SQLite temporário e verifica o pagamento após reabrir o banco.

### REQ 01 — Manter usuário

O administrador inclui, altera, desativa e consulta quem acessa o sistema e com qual perfil.

- Nome, e-mail e perfil são obrigatórios; o e-mail não pode se repetir. Nesta tela, o administrador cadastra perfis Administrador e Recepcionista. A conta Veterinário e sua agenda são criadas juntas na tela Veterinários (ADR-012).
- O usuário novo recebe uma senha provisória, enviada ao endereço cadastrado, e é obrigado a definir a própria senha no primeiro acesso.
- "Excluir acesso" desativa o usuário e encerra a sessão dele na hora; o que ele registrou permanece. O acesso pode ser reativado.
- O administrador pode gerar nova senha provisória, o que também desfaz o bloqueio por tentativas.
- Ninguém altera o próprio perfil nem exclui o próprio acesso, e o sistema mantém ao menos um administrador ativo.
- A tela mostra a situação (Ativo, Bloqueado, Inativo), o último acesso, a matriz de permissões por perfil e a trilha de auditoria das ações de gestão de acesso.
- Somente o perfil Administrador abre a tela e as rotas.

### REQ 02 — Autenticar usuário

O usuário entra com e-mail e senha e passa a ver apenas o que seu perfil permite.

- O acesso é sempre por e-mail e senha. Credenciais corretas abrem o sistema na tela do perfil; credenciais incorretas mostram uma mensagem única, sem revelar se o e-mail existe.
- Quem entra com senha provisória só consegue definir a nova senha; qualquer usuário pode alterar a própria senha depois.
- Após 5 senhas incorretas seguidas, o acesso fica bloqueado por 15 minutos.
- Telas e rotas internas exigem sessão válida; sem sessão, o usuário é levado ao login. "Sair" encerra a sessão.
- As permissões seguem a matriz por perfil (Administrador, Recepcionista, Veterinário) e são verificadas no servidor.

### REQ 03 — Recuperar senha

A solicitação pública retorna a mesma resposta para qualquer endereço. Contas ativas recebem um link de uso único válido por 30 minutos. A nova senha segue a política vigente, encerra as sessões anteriores e limpa o bloqueio de login. O Chromium e o Mailpit validaram a entrega de senha provisória e do link, a troca obrigatória e o novo login. Veja a [ADR-015](adrs/ADR-015-email-e-recuperacao.md).

### REQ 04 — Manter tutor

A recepção cadastra, consulta, altera e exclui tutores.

- Nome, CPF (11 dígitos) e telefone são obrigatórios; o CPF não pode se repetir entre tutores ativos.
- A lista pode ser filtrada por nome, CPF, telefone ou nome de animal.
- Lista, ficha e formulários têm endereço próprio (`/tutores`, `/tutores/:id`, `/tutores/novo`, `/tutores/:id/editar`).
- O CPF é exibido mascarado e não pode ser alterado depois do cadastro.
- A exclusão pede confirmação, remove o tutor e seus animais dos cadastros e cancela as consultas futuras.
- O perfil Veterinário apenas consulta.

### REQ 05 — Manter animal

A recepção cadastra, altera e exclui animais na ficha do tutor.

- Todo animal é vinculado a um tutor existente.
- Nome, espécie, sexo e data de nascimento são obrigatórios; a data não pode estar no futuro.
- Depois de cadastrar um tutor, o formulário de animal abre na própria ficha.
- A exclusão pede confirmação e cancela as consultas futuras do animal.

### REQ 06 — Manter veterinário

A administração cadastra, consulta, altera, remove e reativa veterinários na área de gestão.

- Nome, CRMV, especialidade, dias e horários de atendimento são obrigatórios; o CRMV não pode se repetir.
- Ao cadastrar um veterinário, o sistema cria uma conta vinculada com perfil Veterinário, e-mail e senha provisória enviada ao profissional por e-mail.
- A alteração do cadastro atualiza também o nome da conta vinculada.
- A remoção desativa o profissional e o acesso, preserva o histórico e exige resolver consultas futuras e atendimentos em andamento. Alterações de jornada preservam o intervalo desses compromissos quando já agendados.
- Profissionais inativos ficam fora da lista de agendamento. A administração pode consultar ativos e inativos e reativar o cadastro com o mesmo identificador e CRMV. A restauração da conta vinculada é uma escolha explícita e preserva bloqueios de login e senhas. Consultas canceladas permanecem canceladas.
- Recepção e veterinários podem consultar a equipe ativa. Somente a administração pode listar inativos na gestão e manter cadastros.

### REQ 07 — Agendar consulta

A recepção agenda uma consulta escolhendo tutor, animal, veterinário, data e horário.

- Os horários seguem a jornada e os dias de atendimento do veterinário, em intervalos de 30 minutos; os ocupados aparecem riscados.
- O sistema impede sobreposições de intervalos do mesmo veterinário ou animal, inclusive entre veterinários diferentes. Consultas consecutivas são permitidas e cancelamentos liberam o intervalo.
- A disponibilidade considera a jornada do profissional e, quando selecionado, o animal. O servidor verifica a disponibilidade e insere a consulta na mesma transação.
- A consulta confirmada aparece imediatamente na agenda. O agendamento pode partir da ficha do tutor ou de um horário livre da agenda, com os dados já preenchidos.

### REQ 08 — Cancelar consulta

A recepção ou administração pode cancelar consultas futuras Agendadas ou Confirmadas diretamente pela agenda.

- O cancelamento exige confirmação, preserva a consulta no histórico com situação Cancelada e libera o horário.
- Consultas passadas, em andamento, concluídas ou já canceladas não podem ser canceladas novamente.
- O perfil Veterinário apenas consulta a própria agenda; tutores não precisam de contas no sistema.

### REQ 09 — Consultar agenda

Recepção e administração consultam a agenda da clínica; o veterinário consulta a própria.

- Três visões: por dia (grade de horários por veterinário), por semana e por profissional.
- Navegação por dia ou semana, atalho "Hoje" e escolha direta de data. A data e a visão ficam no endereço (`/agenda?data=...&visao=...`).
- Selecionar uma consulta mostra horário, tutor, animal, veterinário, motivo e situação.
- A grade diária inclui os inícios válidos de cada jornada e mostra consultas já registradas em minutos diferentes. Horários sobrepostos aparecem como ocupados. O histórico de profissionais inativos aparece no período em que há consultas registradas.
- A visão por profissional oferece as consultas do dia selecionado e todas as futuras. A tela atualiza sozinha a cada 30 segundos. O Início permite à recepção e à administração registrar a chegada de consultas Agendadas ou Confirmadas do dia, inclusive após o horário marcado. O check-in atualiza a agenda para Aguardando e a contagem da sala de espera. O veterinário também pode iniciar a consulta diretamente.

O Início do veterinário adapta os cartões e a lista da Home do protótipo à própria agenda. Após o login, mostra as consultas do dia, pacientes aguardando e atendimentos em andamento ou concluídos. Consultas canceladas aparecem na lista e ficam fora do total. As fichas em andamento e as chegadas têm prioridade visual. O painel permite iniciar ou retomar o atendimento, consultar a ficha concluída e abrir a agenda completa. A rota `GET /api/inicio/veterinario` determina o profissional pela sessão e usa a data da clínica.

### REQ 10 — Registrar atendimento

O veterinário abre uma ficha a partir de sua própria consulta do dia. A ficha identifica animal, tutor e profissional e admite queixa, peso, temperatura, frequência cardíaca, observações, diagnóstico e procedimentos.

- A abertura coloca a consulta em atendimento. Uma segunda abertura, uma consulta cancelada ou concluída e uma edição sobre versão desatualizada são recusadas.
- É possível salvar e retomar um rascunho. A finalização exige queixa e diagnóstico, conclui a consulta e preserva a ficha para leitura.
- Cada procedimento conserva a descrição e o valor em centavos quando informado. Valor desconhecido permanece nulo.

### REQ 11 — Manter prontuário

O prontuário individual reúne atendimentos finalizados, procedimentos, observações, prescrições e vacinações. A ficha do animal e a agenda dão acesso ao histórico. A identificação registrada no atendimento permanece disponível após alterações cadastrais. Acessos e alterações clínicas ficam na auditoria.

A administração consulta, veterinários mantêm os registros e a recepção não tem acesso clínico. A ficha de trabalho de um veterinário pertence à sua própria agenda. O prontuário reúne o histórico finalizado do animal, inclusive atendimentos de outros profissionais.

### REQ 12 — Registrar vacinação

O veterinário informa vacina, lote e data de aplicação. A aplicação deve estar entre o nascimento do animal e a data atual. Uma previsão de próxima dose, quando informada, deve ser posterior à aplicação. Repetir vacina, lote e data para o mesmo animal é recusado. A carteira exibe cada aplicação e sua previsão. Lembretes pertencem ao REQ 16.

### REQ 13 — Emitir prescrição

Cada medicamento exige nome, dosagem, frequência e duração. Ao finalizar um atendimento com medicamentos, a prescrição fica disponível para download em PDF na ficha e na seção de prescrições do prontuário. O documento identifica paciente, tutor, veterinário e CRMV.

### REQ 14 — Registrar pagamento

A finalização gera uma única cobrança com animal, tutor, consulta e procedimentos. A primeira configuração administrativa da tarifa preenche as consultas ainda sem tarifa, inclusive as de atendimentos anteriores incorporados na abertura do banco. Mudanças posteriores valem para novas cobranças. O exame clínico básico sem preço está incluído na consulta. Um procedimento explicitamente precificado, inclusive com zero, mantém o valor informado. Medicamentos prescritos ficam fora da cobrança.

Administração e recepção podem preencher valores ausentes. O recebimento exige tarifa, preços de todos os itens, conferência do total integral e confirmação manual. Registra valor, forma (Pix, crédito, débito ou dinheiro), data e operador, atualiza a pendência na Home e disponibiliza o recibo em PDF. A chave única e a transação de escrita impedem dupla baixa.

### REQ 15 — Dashboard financeiro

O administrador filtra hoje, semana desde segunda-feira ou mês desde o primeiro dia, até hoje no fuso da clínica. Os indicadores usam centavos inteiros.

| Indicador | Cálculo e referência temporal |
| --- | --- |
| Recebido e receita diária | Soma dos pagamentos pela data de recebimento |
| A receber | Soma das cobranças em aberto totalmente precificadas, pela data da consulta. A quantidade ainda sem preço aparece separadamente |
| Atendimentos realizados | Quantidade de atendimentos finalizados com consulta no período |
| Ticket médio | Total recebido dividido pela quantidade de pagamentos no período, arredondado ao centavo. Sem pagamentos, exibe travessão |
| Formas de pagamento | Participação do valor de cada forma no total recebido. Sem receita positiva, exibe estado vazio |

A lista do período inclui a cobrança se a consulta ou o recebimento pertencer ao intervalo. A opção **Todas as datas** amplia somente a listagem.

### REQ 16 — Notificar tutor

O tutor com e-mail cadastrado recebe avisos operacionais de agendamento com link de confirmação e cancelamento quando as regras correspondentes estão ativas. O lembrete de consulta a 24 horas e o da próxima dose a sete dias também exigem a preferência de lembretes ativa. A fila persistida registra as tentativas e permite o reenvio de falhas aos perfis autorizados. O link do agendamento permite confirmar uma consulta futura por ação explícita, com atualização da agenda e check-in independente. O canal exclusivo no escopo acadêmico é e-mail, conforme a [ADR-016](adrs/ADR-016-notificacoes-por-email.md).

### REQ 17 — Gerar relatórios gerenciais

A administração pode gerar prévia, PDF e CSV com o mesmo resultado persistido. Os filtros usam datas inclusivas e os arquivos registram os filtros aplicados. O histórico mostra as últimas oito gerações, com autor e último formato exportado.

| Relatório | Fonte, fórmulas e adaptações |
| --- | --- |
| Atendimentos | Contagem por veterinário pela data de finalização no fuso da clínica. Retornos são finalizações cujo motivo da consulta é Retorno. Média diária = finalizações ÷ dias corridos do período, incluindo os dois extremos. |
| Animais cadastrados | Novos = registros com data de cadastro no período, inclusive os desativados posteriormente. Ativos e situação vacinal representam a data da geração. Para cada animal, considera-se a previsão da última aplicação de cada vacina. Uma previsão anterior a hoje indica dose vencida. As categorias mostram ausência de atraso registrado ou ausência de previsão, sem atestar cobertura vacinal completa. Cadastros legados sem data aparecem em coluna própria. O filtro veterinário não se aplica ao cadastro de animais. |
| Consultas | Usa a data programada e a situação registrada. Total de agendamentos inclui todas as situações, inclusive canceladas. Percentual = contagem da situação ÷ total. Compara com o intervalo imediatamente anterior de igual duração. Variação = (atual − anterior) ÷ anterior. Base anterior zero exibe travessão e o total vazio usa 0%. Faltas não são inferidas. |
| Financeiro | Usa a data do recebimento e as tarifas e os procedimentos da cobrança paga. Quantidade soma itens cobrados. Receita total soma cada pagamento uma vez. Ticket por serviço = receita do serviço ÷ quantidade de itens. Ticket total = receita ÷ quantidade de pagamentos, arredondado ao centavo. Sem pagamentos, o ticket total exibe travessão. |

## Rastreabilidade

| Requisito | Tela | Rotas da API | Serviços (camada de Aplicação) | Testes |
| --- | --- | --- | --- | --- |
| REQ 01 | `/usuarios` | `/api/usuarios`, `/api/usuarios/:id`, `/api/usuarios/:id/ativo`, `/api/usuarios/:id/senha` | `auth`: `UsuarioService`, `RBACManager` | "REQ 01 — Manter usuário" |
| REQ 02 | `/login`, `/senha` | `/api/auth/login`, `/api/auth/logout`, `/api/auth/sessao`, `/api/auth/senha` | `auth`: `AuthService`, `TokenSessionService`, `RBACManager` | "REQ 02 — Autenticar usuário" |
| REQ 03 | `/recuperar`, `/redefinir` | POST `/api/auth/recuperar`, POST `/api/auth/redefinir` | RecuperacaoService, adaptador SMTP | REQ 03 — Recuperar senha |
| REQ 04 | `/tutores` | `/api/tutores`, `/api/tutores/:id` | `cadastros`: `TutorService` | "REQ 04 — Manter tutor" |
| REQ 05 | `/tutores` | `/api/tutores/:id/animais`, `/api/animais/:id` | `cadastros`: `AnimalService` | "REQ 05 — Manter animal" |
| REQ 06 | `/veterinarios`, `/veterinarios/novo`, `/veterinarios/:id` | `/api/profissionais` (com `incluirInativos=1` para gestão), `/api/profissionais/:id` (PUT, DELETE, PATCH) | `cadastros`: `ProfissionalService` | "REQ 06 — Manter veterinário" |
| REQ 07 | `/agenda/novo` | `/api/consultas`, `/api/agenda/horarios` (aceita `animal`), `/api/profissionais` | `agendamento`: `AgendamentoService`, `SlotConflictManager` | "REQ 07 — Agendar consulta" |
| REQ 08 | `/agenda` | `DELETE /api/consultas?id=` | `agendamento`: `AgendamentoService` | "REQ 08 — Cancelar consulta" |
| REQ 09 | `/agenda`, `/inicio` | `/api/agenda`, `/api/inicio`, `POST /api/consultas/:id/check-in` | `agendamento`: `AgendaQueryEngine` | "REQ 09 — Consultar agenda" e regressões de grade nos REQs 06 e 07 |
| REQ 10 | `/agenda` → `/atendimentos/:id` | GET, POST e PUT `/api/atendimentos/:id` (ID da consulta) | `ClinicalRecordService.ficha/iniciar/salvar` | Fluxo da ficha, duplicidade, concorrência de versões e permissões |
| REQ 11 | `/prontuarios/:id` | GET `/api/prontuarios/:id` (ID do animal) | `ClinicalRecordService.prontuario` | Histórico, vínculos, auditoria e RBAC |
| REQ 12 | Prontuário → Vacinas | POST `/api/prontuarios/:id/vacinas` | `VaccineManager.vacinar` | Aplicação, lote, próxima dose, duplicidade e perfil |
| REQ 13 | Atendimento e prontuário → Prescrições | GET `/api/atendimentos/:id/prescricao` | `PrescriptionEngine.emitirPdf` | Campos obrigatórios, finalização, PDF e acesso |
| REQ 14 | /financeiro (Pagamentos), /inicio | GET /api/financeiro/cobrancas, PATCH e POST /api/financeiro/cobrancas/:id, GET /api/financeiro/cobrancas/:id/recibo, PUT /api/financeiro/tarifa | FaturamentoService | Financeiro — REQs 14 e 15 |
| REQ 15 | /financeiro (Financeiro) | GET /api/financeiro/dashboard?periodo= | DashboardService | Indicadores, filtros e permissões |
| REQ 16 | `/notificacoes`, `/confirmar-consulta` | GET/PATCH/POST `/api/notificacoes`, POST `/api/confirmar-consulta` | NotificationService, NotificacoesSqlite, SMTP, rotina periódica | REQ 16 — Notificações e confirmação |
| REQ 17 | `/relatorios` | GET/POST `/api/relatorios`, POST `/api/relatorios/exportar` | ReportEngine, RelatoriosSqlite, FinanceiroSqlite, PDFKit e CSV | REQ 17 — Relatórios gerenciais |

Os testes estão em `tests/servicos.test.ts` e rodam com `npm test`.
