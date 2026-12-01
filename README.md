# VetCare

Sistema de gestão para clínica veterinária — **em desenvolvimento para a Etapa Final**.
Disciplina Engenharia de Software I · Instituto de Computação · UFBA · Profa. Dra. Larissa Barbosa Leôncio Pinheiro.

A Etapa 2 entregou **6 de 17 requisitos (35,3%)**. O primeiro incremento da Etapa Final chegou a oito requisitos. O módulo clínico elevou a cobertura a 12 requisitos. Com o financeiro, chegou a 14 requisitos. A recuperação de senha elevou a cobertura a 15 requisitos. As notificações por e-mail elevaram a cobertura a 16 requisitos. Com os relatórios gerenciais, são **17 de 17 requisitos (100%) no escopo acadêmico**, sujeito à limitação de canal documentada na [ADR-016](docs/adrs/ADR-016-notificacoes-por-email.md).

| Requisito | Funcionalidade | Tela | Situação na contribuição |
| --- | --- | --- | --- |
| REQ 01 | Manter usuário | `/usuarios` | Implementado |
| REQ 02 | Autenticar usuário | `/login` e `/senha` | Implementado |
| REQ 03 | Recuperar senha | `/recuperar` e `/redefinir` | Implementado |
| REQ 04 | Manter tutor | `/tutores`, `/tutores/novo`, `/tutores/:id` | Implementado |
| REQ 05 | Manter animal | `/tutores/:id/animais/novo` (ficha do tutor) | Implementado |
| REQ 06 | Manter veterinário | `/veterinarios`, `/veterinarios/novo`, `/veterinarios/:id` | Implementado |
| REQ 07 | Agendar consulta | `/agenda/novo` | Implementado |
| REQ 08 | Cancelar consulta | `/agenda` | Implementado |
| REQ 09 | Consultar agenda | `/agenda` e `/inicio` | Implementado |
| REQ 10 | Registrar atendimento | `/atendimentos/:id` | Implementado |
| REQ 11 | Manter prontuário | `/prontuarios/:id` | Implementado |
| REQ 12 | Registrar vacinação | Prontuário → Vacinas | Implementado |
| REQ 13 | Emitir prescrição | Atendimento e prontuário → PDF | Implementado |
| REQ 14 | Registrar pagamento e emitir recibo | /financeiro | Implementado |
| REQ 15 | Dashboard financeiro | /financeiro (administrador) | Implementado |
| REQ 16 | Notificar tutor por e-mail e confirmar consulta | `/notificacoes` e `/confirmar-consulta` | Implementado no escopo acadêmico |
| REQ 17 | Gerar relatórios gerenciais | `/relatorios` | Implementado |

Acompanhe os 17 requisitos, os critérios de aceite e a rastreabilidade no [documento geral da Etapa Final](docs/requisitos.md). O [registro da Sprint](docs/requisitos-sprint.md) documenta a entrega histórica da Etapa 2.

## Como rodar

Pré-requisito: **Node.js 22.13 ou mais recente** (o banco usa o módulo nativo `node:sqlite`). Não é preciso instalar banco de dados nem configurar variáveis de ambiente.

```bash
git clone <URL do repositório>
cd vetcare
npm install
npm run dev
```

Abra <http://localhost:3000>. Na primeira execução o sistema cria o banco em `data/vetcare.db` e carrega os dados de demonstração (usuários, veterinários, tutores, animais e consultas a partir do dia atual).

Em um banco novo, as consultas de demonstração começam como **Agendada** ou **Confirmada**. O check-in e o atendimento permitem demonstrar as demais transições. Bancos existentes mantêm seus registros.

### Contas iniciais

O acesso é sempre por e-mail e senha. O banco começa com três contas, uma de cada perfil; a senha inicial das três é `vetcare123`.

| Perfil | E-mail | O que pode fazer nesta etapa |
| --- | --- | --- |
| Administrador | `beatriz.santos@clinica.com.br` | Gestão de usuários e veterinários, cadastros, agendamento, cancelamento e agenda completa, com leitura clínica |
| Recepcionista | `marina.lopes@clinica.com.br` | Cadastros de tutores e animais, consulta à equipe, agendamento, cancelamento e agenda completa |
| Veterinário | `paulo.reis@clinica.com.br` | Atende na própria agenda, consulta prontuários, registra vacinas e emite prescrições |

Os demais usuários são criados pelo administrador em **Usuários e perfis**. Cada usuário novo recebe uma senha provisória e define a própria senha no primeiro acesso. Em **Veterinários**, a administração cadastra os dados profissionais e o sistema cria a conta vinculada com perfil Veterinário e senha provisória.

### Roteiro de demonstração

1. Entre como **Administrador**. Em **Usuários e perfis**, clique em **+ Novo usuário**, escolha o perfil Recepcionista e cadastre. Abra a caixa Mailpit e leia a mensagem de acesso provisório.
2. Saia e entre com o usuário novo: o sistema pede a definição da senha antes de abrir qualquer tela.
3. Em **Tutores e animais**, clique em **+ Novo tutor**, preencha e salve. O formulário de animal abre em seguida; cadastre um animal.
4. No cartão do animal, clique em **Agendar**. Escolha veterinário, data e um horário livre e confirme. Clicar em um horário riscado mostra o aviso de conflito.
5. Clique em **Ver na agenda** e alterne entre **Dia**, **Semana** e **Por profissional**.
6. Como **Recepcionista** ou **Administrador**, abra a consulta futura e confirme **Cancelar consulta**. Em **Por profissional**, consulte o registro cancelado na data e verifique que o horário pode ser agendado novamente.
7. Como **Administrador**, abra **Veterinários**, cadastre um profissional com CRMV, especialidade, jornada e e-mail próprios e consulte a senha provisória na caixa Mailpit. Entre com a nova conta, defina a senha e confira a agenda restrita. Para editar ou remover o cadastro, volte ao perfil **Administrador**. A remoção exige resolver consultas futuras e atendimentos em andamento.
8. Na lista **Veterinários**, localize o cadastro **Inativo**, escolha **Reativar** e marque a restauração de acesso se também quiser habilitar a conta vinculada. Consultas canceladas continuam no histórico.

9. Em **Início**, como recepcionista ou administrador, use **Fazer check-in** em uma consulta agendada ou confirmada do dia. Confira **Aguardando** na agenda e o indicador **Na sala de espera**. O check-in é opcional. Como **Veterinário**, abra uma consulta ativa do dia na sua **Agenda**, selecione **Ficha de atendimento** e **Iniciar atendimento**. Preencha queixa, diagnóstico e os demais dados clínicos disponíveis. Use **Salvar rascunho** para continuar depois.
10. Adicione procedimentos e, se houver prescrição, preencha medicamento, dosagem, frequência e duração. Clique em **Salvar e finalizar**. Confira a consulta concluída na agenda e baixe o PDF na ficha.
11. Abra **Prontuário** pelo cartão do animal ou pela consulta. Expanda o **Histórico**, consulte **Prescrições** e registre uma aplicação em **Vacinas**, com lote, data e eventual previsão da próxima dose. Como **Administrador**, consulte o mesmo registro em modo leitura.
12. Como **Administrador**, abra **Financeiro** e configure a tarifa da consulta. Como **Recepcionista**, abra **Pagamentos**, selecione a cobrança do atendimento finalizado e complete os procedimentos sem preço. Confira o total, selecione a forma utilizada e confirme o recebimento externo. Baixe o recibo em PDF e confira o indicador de pendências no Início.
13. Como **Administrador**, compare Hoje, Semana e Mês no **Financeiro**. O gráfico usa a data de recebimento. Consulte as fórmulas no [documento de requisitos](docs/requisitos.md#req-15--dashboard-financeiro).

O Início do veterinário adapta os cartões e a lista da Home do protótipo à própria agenda. Após o login, mostra as consultas do dia, pacientes aguardando e atendimentos em andamento ou concluídos. Consultas canceladas aparecem na lista e ficam fora do total. As fichas em andamento e as chegadas têm prioridade visual. O painel permite iniciar ou retomar o atendimento, consultar a ficha concluída e abrir a agenda completa.

### Outros comandos

| Comando | O que faz |
| --- | --- |
| `npm run build` e `npm start` | Gera e executa a versão de produção |
| `npm test` | Testes automatizados dos serviços (banco em memória) |
| `npm run lint` e `npm run typecheck` | ESLint e verificação de tipos |
| `npm run db:reset` | Apaga o banco local; ele é recriado com os dados de demonstração na próxima execução |

Configurações opcionais (segredo JWT, caminho do banco, fuso horário, banco sem dados de demonstração) estão em [.env.example](.env.example).

## E-mail e recuperação de senha no WSL

Em Linux x86-64, instale o binário publicado pelo projeto Mailpit em um diretório do usuário e inicie o serviço em um terminal próprio:

```bash
mkdir -p ~/.local/bin
curl -fL https://github.com/axllent/mailpit/releases/latest/download/mailpit-linux-amd64.tar.gz -o /tmp/mailpit-linux-amd64.tar.gz
tar -xzf /tmp/mailpit-linux-amd64.tar.gz -C ~/.local/bin mailpit
~/.local/bin/mailpit --smtp 127.0.0.1:1025 --listen 127.0.0.1:8025
```

Em outro terminal, execute `npm run dev`. Após o envio, a administração vê uma confirmação com o perfil do destinatário. A senha provisória é entregue somente por e-mail. A caixa de demonstração fica em http://127.0.0.1:8025. Para alterar os padrões, configure `SMTP_HOST` (loopback), `SMTP_PORT`, `SMTP_FROM` e `APP_BASE_URL` em `.env.local`, conforme [.env.example](.env.example). A URL base precisa ser acessível ao navegador que abrir o link. O Mailpit captura mensagens de todos os destinatários da demonstração na mesma caixa local.

Para demonstrar a recuperação, saia do VetCare, selecione **Esqueci minha senha**, informe o e-mail e abra a mensagem mais recente no Mailpit. Defina a nova senha pelo link e entre novamente. Se o SMTP falhar durante um cadastro, restabeleça o Mailpit e use **Gerar nova senha provisória** no cadastro existente.

## Notificações e confirmação de consultas

Inicie o Mailpit separadamente e execute `npm run dev`. Esse comando inicia o Next.js e a rotina de notificações no mesmo terminal. Use **Ctrl+C** para encerrar ambos. Os processos compartilham o `VETCARE_DB`, o `APP_BASE_URL` e a configuração SMTP da aplicação.

Para trabalhar com a rotina separada, execute `npm run notificacoes`. Para processar a fila uma vez, execute `npm run notificacoes -- --uma-vez`. A rotina verifica a fila ao iniciar e a cada 30 segundos. Em **Notificações**, um aviso em **Na fila** aguarda processamento. **Enviada** indica aceite SMTP.

O lembrete de consulta entra na fila quando faltam até 24 horas. O de vacina entra nos sete dias anteriores à próxima dose, incluindo o dia previsto. Após a primeira falha, a rotina aguarda um minuto. Após a segunda, aguarda cinco minutos. A terceira falha requer reenvio manual. Uma reserva abandonada por cinco minutos fica com falha e requer revisão. A fila registra o aceite SMTP no Mailpit local. Esse ambiente captura os e-mails para demonstração.

Para demonstrar o fluxo, use um tutor com e-mail preenchido. Agendamento com link de confirmação e cancelamento são avisos operacionais. Somente os lembretes dependem do checkbox no cadastro do tutor. As quatro regras globais começam ativas quando criadas no banco. Alterações administrativas são preservadas nas reinicializações. Agende uma consulta futura, aguarde a rotina e abra a mensagem no Mailpit. Abra o link numa janela sem login e clique em **Confirmar consulta**. Confira o estado na agenda e faça o check-in no dia. Cancele outra consulta futura para conferir o respectivo aviso. Registre uma vacina com próxima dose em sete dias para conferir seu lembrete. A administração configura os tipos em **Notificações** e a recepção consulta ou reenvia falhas. O escopo acadêmico usa somente e-mail, conforme a [ADR-016](docs/adrs/ADR-016-notificacoes-por-email.md).

## Relatórios gerenciais

Entre como administrador e abra **Relatórios**. Selecione Atendimentos, Animais cadastrados, Consultas ou Financeiro. Informe as datas de início e fim e aplique os filtros de espécie e, quando disponível, veterinário. Gere a prévia e baixe PDF ou CSV. Os arquivos usam o resultado que aparece na prévia, incluindo filtros e totais. **Gerados recentemente** mostra as últimas oito prévias com autor, período e último formato exportado.

Para demonstrar com resultados preenchidos, cadastre um animal, finalize um atendimento e registre seu pagamento. Gere os relatórios para as datas desses eventos. Compare as consultas com o período anterior. Consulte as [fórmulas e adaptações do protótipo](docs/requisitos.md#req-17--gerar-relatórios-gerenciais).

## Arquitetura

Monolito modular em camadas ([ADR-005](docs/adrs/ADR-005-monolito-modular.md)), implementado como uma única aplicação Next.js em TypeScript com banco relacional SQLite ([ADR-009](docs/adrs/ADR-009-tecnologias-de-implementacao.md)).

| Camada (Etapa 1) | Onde está | Conteúdo |
| --- | --- | --- |
| Apresentação (`ui`) | `src/app`, `src/ui`, `src/server/http` | Páginas, componentes React e rotas HTTP (`/api/*`), que só chamam serviços de Aplicação |
| Aplicação (`app`) | `src/server/app` | `auth` (`AuthService`, `UsuarioService`, `RBACManager`, `TokenSessionService`), `cadastros` (`TutorService`, `AnimalService`, `ProfissionalService`), `agendamento` (`AgendamentoService`, `SlotConflictManager`, `AgendaQueryEngine`), `financeiro` (`FaturamentoService`, `DashboardService`) e `prontuario` (`ClinicalRecordService`, `VaccineManager`, `PrescriptionEngine`) |
| Domínio (`domain`) | `src/server/domain` | Entidades, erros de negócio e interfaces de repositório |
| Infraestrutura (`infra`) | `src/server/infra` | Repositórios SQLite, hash de senha (scrypt), tokens JWT, relógio e geração de documentos PDF (PDFKit) |

As dependências seguem Apresentação → Aplicação → Domínio; a Infraestrutura implementa as interfaces do Domínio e é ligada aos serviços em um único ponto, `src/server/app/container.ts`.

Segurança ([ADR-006](docs/adrs/ADR-006-autenticacao-jwt-rbac.md) e [ADR-010](docs/adrs/ADR-010-detalhamento-da-autenticacao.md)): senha com hash scrypt, token JWT em cookie `httpOnly`, bloqueio temporário após 5 tentativas incorretas, senha provisória com troca obrigatória no primeiro acesso, trilha de auditoria das ações de gestão de acesso e permissões por perfil verificadas no servidor a cada operação, conforme a matriz do Quadro 4.

### API

Todas as rotas, exceto o login, exigem sessão válida.

| Método e rota | Requisito | Descrição |
| --- | --- | --- |
| `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/sessao` | REQ 02 | Entrar, sair e consultar a sessão |
| `POST /api/auth/senha` | REQ 02 | O próprio usuário define ou altera a senha |
| `GET /api/usuarios?busca=` · `POST /api/usuarios` | REQ 01 | Listar/buscar e cadastrar usuários (gera senha provisória) |
| `PUT /api/usuarios/:id` · `PUT /api/usuarios/:id/ativo` · `POST /api/usuarios/:id/senha` | REQ 01 | Alterar, excluir ou reativar o acesso e gerar nova senha provisória |
| `GET /api/tutores?busca=` · `POST /api/tutores` | REQ 04 | Listar/buscar e cadastrar tutores |
| `GET` · `PUT` · `DELETE /api/tutores/:id` | REQ 04 | Consultar, alterar e excluir tutor |
| `POST /api/tutores/:id/animais` | REQ 05 | Cadastrar animal vinculado ao tutor |
| `PUT` · `DELETE /api/animais/:id` | REQ 05 | Alterar e excluir animal |
| `GET /api/profissionais` | REQ 06 | Listar ativos para leitura e agendamento. Administradores podem usar `?incluirInativos=1` |
| `POST /api/profissionais` · `PUT /api/profissionais/:id` · `DELETE /api/profissionais/:id` | REQ 06 | Cadastrar com conta vinculada, editar e desativar cadastro e acesso |
| `PATCH /api/profissionais/:id` | REQ 06 | Reativar. O campo booleano `restaurarAcesso` define se a conta vinculada também será restaurada |
| `GET /api/agenda/horarios?profissional=&data=&animal=` | REQ 07 | Horários livres e ocupados. O parâmetro `animal` é opcional |
| `POST /api/consultas` | REQ 07 | Agendar consulta (409 em caso de conflito) |
| `DELETE /api/consultas?id=` | REQ 08 | Cancelar consulta futura sem remover o histórico |
| `GET /api/agenda?de=&ate=&profissional=` | REQ 09 | Consultas do período |
| `POST /api/consultas/:id/check-in` | REQ 09 | Registrar a chegada de uma consulta do dia |
| `GET /api/inicio/veterinario` | REQs 09–10 | Indicadores e consultas de hoje do profissional autenticado |
| `GET /api/inicio` | REQ 09 | Resumo do dia da recepção |
| `GET` · `POST` · `PUT /api/atendimentos/:id` | REQ 10 | Ler, abrir e atualizar a ficha da consulta. PUT recebe a versão lida e o indicador de finalização |
| `GET /api/prontuarios/:id` | REQ 11 | Histórico do animal, vacinações e prescrições |
| `POST /api/prontuarios/:id/vacinas` | REQ 12 | Registrar vacina, lote, data da aplicação e previsão opcional |
| `GET /api/atendimentos/:id/prescricao` | REQ 13 | Baixar o PDF de uma prescrição finalizada |
| `GET /api/financeiro/cobrancas` | REQ 14 | Listar cobranças e tarifa vigente |
| `PATCH` · `POST /api/financeiro/cobrancas/:id` | REQ 14 | Completar valores ausentes ou registrar recebimento integral |
| `GET /api/financeiro/cobrancas/:id/recibo` | REQ 14 | Baixar recibo em PDF |
| `PUT /api/financeiro/tarifa` | REQ 14 | Configurar a tarifa como administrador |
| `GET /api/financeiro/dashboard?periodo=` | REQ 15 | Indicadores e cobranças para Hoje, Semana ou Mês |

A finalização grava a cobrança na mesma transação do atendimento. Tarifa e procedimentos são persistidos em centavos, com valor nulo enquanto houver preço a definir. A recepção acessa os itens cobrados e o recibo. Diagnóstico, observações e prescrição permanecem na área clínica.

## Documentação

- [Requisitos gerais e rastreabilidade da Etapa Final](docs/requisitos.md)
- [Registro histórico dos requisitos da Sprint da Etapa 2](docs/requisitos-sprint.md)
- [Registros de decisão de arquitetura (ADRs)](docs/adrs/README.md) — decisões da Etapa 1 (001–007), da Etapa 2 (008–011) e da Etapa Final (012–016)
- [Protótipo de interface](docs/prototipo/index.html) — abra o arquivo no navegador; as telas do sistema reproduzem o protótipo em desktop e em celular
