# VetCare

Sistema de gestão para clínica veterinária com a **Etapa Final concluída**.
Disciplina Engenharia de Software I · Instituto de Computação · UFBA · Profa. Dra. Larissa Barbosa Leôncio Pinheiro.

A Etapa 2 entregou **6 de 17 requisitos (35,3%)**. O primeiro incremento da Etapa Final chegou a oito requisitos. O módulo clínico elevou a cobertura a 12 requisitos. Com o financeiro, chegou a 14 requisitos. A recuperação de senha elevou a cobertura a 15 requisitos. As notificações por e-mail elevaram a cobertura a 16 requisitos. Com os relatórios gerenciais, são **17 de 17 requisitos (100%) no escopo acadêmico**, com notificações restritas ao e-mail local da demonstração, conforme documentado na [ADR-016](docs/adrs/ADR-016-notificacoes-por-email.md).

| Requisito | Funcionalidade | Tela | Situação |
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
| REQ 14 | Registrar pagamento e emitir recibo | `/financeiro` | Implementado |
| REQ 15 | Dashboard financeiro | `/financeiro` (administrador) | Implementado |
| REQ 16 | Notificar tutor por e-mail e confirmar consulta | `/notificacoes` e `/confirmar-consulta` | Implementado no escopo acadêmico |
| REQ 17 | Gerar relatórios gerenciais | `/relatorios` | Implementado |

Acompanhe os 17 requisitos, os critérios de aceite e a rastreabilidade no [documento geral da Etapa Final](docs/requisitos.md). O [registro da Sprint](docs/requisitos-sprint.md) documenta a entrega histórica da Etapa 2.

## Como rodar

### Pré-requisitos

- WSL com uma distribuição Linux para seguir os comandos abaixo.
- Git, **Node.js 22.13 ou mais recente** e npm. O SQLite vem com o Node.js.
- Mailpit para receber os e-mails da demonstração. A instalação no WSL usa também `curl` e `tar`.

### Instalar o VetCare

```bash
git clone https://github.com/0xRGomes/vetcare
cd vetcare
npm ci
```

O `npm ci` instala as dependências nas versões registradas no `package-lock.json`.

### Instalar o Mailpit no WSL

Execute uma vez no WSL para instalar o binário oficial em `~/.local/bin`. O exemplo usa Linux x86-64. Para Linux ARM64, substitua `amd64` por `arm64` na URL. [Instalação oficial do Mailpit](https://mailpit.axllent.org/docs/install/)

```bash
mkdir -p ~/.local/bin
curl -fL https://github.com/axllent/mailpit/releases/latest/download/mailpit-linux-amd64.tar.gz -o /tmp/vetcare-mailpit.tar.gz &&
  tar -xzf /tmp/vetcare-mailpit.tar.gz -C ~/.local/bin mailpit
~/.local/bin/mailpit version --no-release-check
```

### Iniciar em dois terminais

No **terminal 1**, inicie o Mailpit com SMTP e interface web restritos ao loopback. [Opções de execução do Mailpit](https://mailpit.axllent.org/docs/configuration/runtime-options/)

```bash
~/.local/bin/mailpit --smtp 127.0.0.1:1025 --listen 127.0.0.1:8025
```

No **terminal 2**, dentro do repositório, inicie o VetCare.

```bash
npm run dev
```

O comando inicia o Next.js e a rotina de notificações. **Ctrl+C** encerra os dois processos do VetCare. O Mailpit roda no terminal 1.

| Serviço | Endereço |
| --- | --- |
| VetCare | <http://localhost:3000> |
| Caixa de entrada do Mailpit | <http://127.0.0.1:8025> |

Na primeira execução, o VetCare cria `data/vetcare.db` automaticamente e carrega usuários, veterinários, tutores, animais e consultas de demonstração a partir do dia atual. As consultas iniciais aparecem como **Agendada** ou **Confirmada**. O Mailpit captura os e-mails em uma caixa local de demonstração, incluindo senhas provisórias e links de recuperação e confirmação.

### Contas iniciais

A senha de demonstração das três contas é `vetcare123`.

| Perfil | E-mail | Acesso |
| --- | --- | --- |
| Administrador | `beatriz.santos@clinica.com.br` | Gestão de usuários e veterinários, cadastros, agenda, leitura clínica, financeiro, notificações e relatórios |
| Recepcionista | `marina.lopes@clinica.com.br` | Cadastros de tutores e animais, consulta à equipe, agenda, pagamentos e consulta ou reenvio de notificações |
| Veterinário | `paulo.reis@clinica.com.br` | Própria agenda, atendimentos, prontuários, vacinação e prescrições |

### Configurações opcionais

Use o [arquivo de exemplo](.env.example) como referência para criar `.env.local`.

| Variável | Uso |
| --- | --- |
| `VETCARE_DB` | Caminho do SQLite. Padrão `data/vetcare.db`. |
| `VETCARE_SEED` | Use `0` para criar um banco sem dados de demonstração. |
| `VETCARE_TZ` | Fuso da clínica. Padrão `America/Bahia`. |
| `JWT_SECRET` | Segredo JWT de pelo menos 32 caracteres. Por padrão, o VetCare gera um segredo em `data/jwt-secret`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` | Host de loopback, porta e remetente. Os padrões são `127.0.0.1`, `1025` e `vetcare@localhost.test`. |
| `APP_BASE_URL` | Endereço usado nos links dos e-mails. Padrão `http://localhost:3000`. Deve ser acessível pelo navegador da demonstração. |

### Outros comandos

| Comando | Uso |
| --- | --- |
| `npm run build` e `npm start` | Compilar e executar a versão de produção. Para processar a fila nesse modo, inicie a rotina em outro terminal. |
| `npm run notificacoes` | Executar a rotina separadamente. Use `npm run notificacoes -- --uma-vez` para um único ciclo. |
| `npm test` | Rodar os testes automatizados com bancos SQLite isolados. |
| `npm run lint` e `npm run typecheck` | Verificar lint e tipos. |

**Atenção:** `npm run db:reset` apaga os dados locais do SQLite. Pare o VetCare e a rotina de notificações antes de executar. O script usa `data/vetcare.db` por padrão e lê `VETCARE_DB` do ambiente do terminal. Se você personalizou o caminho apenas em `.env.local`, passe `VETCARE_DB` explicitamente ao comando. Na próxima execução, o VetCare recria o esquema e, com a carga inicial habilitada, os dados de demonstração.

## Roteiro da demonstração final

Use um tutor com e-mail e um animal da carga inicial. Escolha um horário livre no dia da demonstração, com tempo para confirmar antes do horário marcado. Confira se a regra global de agendamento está ativa em **Notificações**.

1. Como **Administrador**, abra **Financeiro** e configure a tarifa padrão da consulta.
2. Em **Veterinários**, cadastre um profissional com CRMV e e-mail próprios e jornada compatível com o dia e horário da demonstração.
3. No **Mailpit**, abra a mensagem de acesso provisório enviada ao novo veterinário.
4. Como **Recepcionista**, agende uma consulta para um animal já cadastrado e selecione o novo veterinário.
5. No **Mailpit**, abra o aviso de agendamento destinado ao tutor. Em uma janela sem sessão do VetCare, abra o link e clique em **Confirmar consulta**.
6. Como **Recepcionista**, confira o estado **Confirmada** na agenda. Em **Início**, selecione **Fazer check-in** e confira o estado **Aguardando**.
7. Entre como **Veterinário** com a senha provisória do e-mail e defina a senha pessoal.
8. Na própria agenda, abra a ficha da consulta e clique em **Iniciar atendimento**. Registre queixa, diagnóstico, procedimentos e, para gerar uma prescrição, medicamento, dosagem, frequência e duração. Salve o rascunho. Em **Prontuário → Vacinas**, registre a aplicação com lote, data e eventual previsão da próxima dose.
9. Volte à ficha e clique em **Salvar e finalizar**. Confira o atendimento no histórico do prontuário e baixe o PDF da prescrição.
10. Como **Recepcionista**, abra **Pagamentos**, complete eventuais valores ausentes, registre o recebimento integral e baixe o recibo em PDF.
11. Como **Administrador**, abra **Financeiro**, selecione um período que inclua o recebimento e confira o dashboard atualizado.
12. Em **Relatórios**, selecione um tipo e período que inclua os eventos da demonstração. Gere a prévia e exporte o mesmo relatório em PDF e CSV. Confira a entrada em **Gerados recentemente**. [Fórmulas e adaptações dos relatórios](docs/requisitos.md#req-17--gerar-relatórios-gerenciais)

## Arquitetura

Monolito modular em camadas ([ADR-005](docs/adrs/ADR-005-monolito-modular.md)), implementado como uma única aplicação Next.js em TypeScript com banco relacional SQLite ([ADR-009](docs/adrs/ADR-009-tecnologias-de-implementacao.md)).

| Camada (Etapa 1) | Onde está | Conteúdo |
| --- | --- | --- |
| Apresentação (`ui`) | `src/app`, `src/ui`, `src/server/http` | Páginas, componentes React e rotas HTTP (`/api/*`), que validam requisições e coordenam serviços e respostas HTTP |
| Aplicação (`app`) | `src/server/app` | `auth` (`AuthService`, `UsuarioService`, `RBACManager`, `TokenSessionService`, `RecuperacaoService`), `cadastros` (`TutorService`, `AnimalService`, `ProfissionalService`), `agendamento` (`AgendamentoService`, `SlotConflictManager`, `AgendaQueryEngine`), `financeiro` (`FaturamentoService`, `DashboardService`), `notificacoes` (`NotificationService`), `relatorios` (`ReportEngine`) e `prontuario` (`ClinicalRecordService`, `VaccineManager`, `PrescriptionEngine`) |
| Domínio (`domain`) | `src/server/domain` | Entidades, erros de negócio e interfaces de repositório |
| Infraestrutura (`infra`) | `src/server/infra` | Repositórios SQLite, hash de senha (scrypt), tokens JWT, relógio, SMTP para Mailpit e exportação de relatórios em PDF e CSV |

As dependências seguem Apresentação → Aplicação → Domínio. A Infraestrutura implementa os adaptadores ligados em `src/server/app/container.ts`. A rotina em `scripts/notificacoes.ts` processa a fila persistida no SQLite a cada 30 segundos. A configuração global controla os tipos de aviso, e a preferência individual do tutor controla somente os lembretes. O estado **Enviada** indica aceite pelo SMTP local do Mailpit. WhatsApp e entrega a caixas de e-mail externas ficam fora do escopo acadêmico. [ADR-007](docs/adrs/ADR-007-notificacoes-assincronas.md) · [ADR-016](docs/adrs/ADR-016-notificacoes-por-email.md)

Segurança ([ADR-006](docs/adrs/ADR-006-autenticacao-jwt-rbac.md) e [ADR-010](docs/adrs/ADR-010-detalhamento-da-autenticacao.md)): senha com hash scrypt, token JWT em cookie `httpOnly`, bloqueio temporário após 5 tentativas incorretas, senha provisória com troca obrigatória no primeiro acesso, trilha de auditoria das ações de gestão de acesso e permissões por perfil verificadas no servidor a cada operação, conforme a matriz do Quadro 4.

### API

As páginas `/login`, `/recuperar`, `/redefinir` e `/confirmar-consulta` são públicas. A raiz `/` redireciona conforme a sessão. As telas internas e `/senha` exigem autenticação. Quando a senha é provisória, o sistema direciona o usuário para `/senha` antes de liberar as telas internas.

| API pública | Finalidade |
| --- | --- |
| `POST /api/auth/login` | Autenticar e estabelecer a sessão |
| `POST /api/auth/logout` | Limpar o cookie de sessão |
| `POST /api/auth/recuperar` | Solicitar um link pelo e-mail cadastrado |
| `POST /api/auth/redefinir` | Definir nova senha com token válido de uso único |
| `POST /api/confirmar-consulta` | Consultar a consulta pelo token. O campo `confirmar: true` solicita a confirmação explícita |

Na tela de login, **Esqueci minha senha** inicia a recuperação. O link recebido no Mailpit expira em 30 minutos. Se o SMTP falhar após um cadastro, a administração pode usar **Gerar nova senha provisória** na conta já criada.

As APIs abaixo exigem sessão válida e as permissões do perfil. `GET /api/auth/sessao` e `POST /api/auth/senha` também estão disponíveis durante o acesso provisório.

| Método e rota | Requisito | Descrição |
| --- | --- | --- |
| `GET /api/auth/sessao` | REQ 02 | Consultar a sessão e as permissões |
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
| `GET /api/notificacoes` · `POST /api/notificacoes` · `PATCH /api/notificacoes` | REQ 16 | Consultar fila e regras, solicitar reenvio e configurar regras como administrador |
| `GET /api/relatorios` · `POST /api/relatorios` | REQ 17 | Consultar filtros e histórico e gerar prévia como administrador |
| `POST /api/relatorios/exportar` | REQ 17 | Exportar uma prévia persistida em PDF ou CSV como administrador |

A finalização grava a cobrança na mesma transação do atendimento. Tarifa e procedimentos são persistidos em centavos, com valor nulo enquanto houver preço a definir. A recepção acessa os itens cobrados e o recibo. Diagnóstico, observações e prescrição permanecem na área clínica.

## Documentação

- [Requisitos gerais e rastreabilidade da Etapa Final](docs/requisitos.md)
- [Registro histórico dos requisitos da Sprint da Etapa 2](docs/requisitos-sprint.md)
- [Registros de decisão de arquitetura (ADRs)](docs/adrs/README.md) — decisões da Etapa 1 (001–007), da Etapa 2 (008–011) e da Etapa Final (012–016)
- [Protótipo de interface](docs/prototipo/index.html) — abra o arquivo no navegador; as telas do sistema reproduzem o protótipo em desktop e em celular
