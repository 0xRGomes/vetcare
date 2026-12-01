// Camada de Infraestrutura — esquema relacional do VetCare (SQLite).

export const ESQUEMA = `
CREATE TABLE IF NOT EXISTS profissionais (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  nome          TEXT NOT NULL,
  crmv          TEXT NOT NULL UNIQUE,
  especialidade TEXT NOT NULL,
  dias          TEXT NOT NULL,              -- ex.: "1,2,3,4,5" (0 = domingo)
  hora_inicio   TEXT NOT NULL,
  hora_fim      TEXT NOT NULL,
  ativo         INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS usuarios (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  nome              TEXT NOT NULL,
  email             TEXT NOT NULL UNIQUE COLLATE NOCASE,
  senha_hash        TEXT NOT NULL,
  perfil            TEXT NOT NULL CHECK (perfil IN ('ADMINISTRADOR','RECEPCIONISTA','VETERINARIO')),
  ativo             INTEGER NOT NULL DEFAULT 1,
  tentativas_falhas INTEGER NOT NULL DEFAULT 0,
  bloqueado_ate     TEXT,
  profissional_id   INTEGER REFERENCES profissionais(id),
  senha_provisoria  INTEGER NOT NULL DEFAULT 0,
  ultimo_acesso     TEXT
);

CREATE TABLE IF NOT EXISTS auditoria (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  quando    TEXT NOT NULL,
  descricao TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tutores (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  nome           TEXT NOT NULL,
  cpf            TEXT NOT NULL,
  telefone       TEXT NOT NULL,
  email          TEXT NOT NULL DEFAULT '',
  endereco       TEXT NOT NULL DEFAULT '',
  canal_whatsapp INTEGER NOT NULL DEFAULT 1,
  canal_email    INTEGER NOT NULL DEFAULT 1,
  criado_em      TEXT NOT NULL,
  ativo          INTEGER NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_tutores_cpf ON tutores(cpf) WHERE ativo = 1;

CREATE TABLE IF NOT EXISTS animais (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  tutor_id   INTEGER NOT NULL REFERENCES tutores(id),
  nome       TEXT NOT NULL,
  especie    TEXT NOT NULL CHECK (especie IN ('Canina','Felina','Outra')),
  raca       TEXT NOT NULL DEFAULT '',
  sexo       TEXT NOT NULL CHECK (sexo IN ('Fêmea','Macho')),
  nascimento TEXT NOT NULL,
  ativo      INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS ix_animais_tutor ON animais(tutor_id);

CREATE TABLE IF NOT EXISTS consultas (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  animal_id       INTEGER NOT NULL REFERENCES animais(id),
  profissional_id INTEGER NOT NULL REFERENCES profissionais(id),
  data            TEXT NOT NULL,            -- AAAA-MM-DD
  hora            TEXT NOT NULL,            -- HH:MM
  motivo          TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'Agendada',
  criado_por      INTEGER REFERENCES usuarios(id),
  criado_em       TEXT NOT NULL
);
-- Garante no banco que um profissional não tenha duas consultas ativas no mesmo horário (REQ 07).
CREATE UNIQUE INDEX IF NOT EXISTS ux_consultas_profissional_horario
  ON consultas(profissional_id, data, hora) WHERE status <> 'Cancelada';
CREATE UNIQUE INDEX IF NOT EXISTS ux_consultas_animal_horario
  ON consultas(animal_id, data, hora) WHERE status <> 'Cancelada';
CREATE INDEX IF NOT EXISTS ix_consultas_data ON consultas(data, hora);

CREATE TABLE IF NOT EXISTS atendimentos (
  consulta_id INTEGER PRIMARY KEY REFERENCES consultas(id),
  iniciado_em TEXT NOT NULL,
  finalizado_em TEXT,
  versao INTEGER NOT NULL DEFAULT 1,
  paciente TEXT NOT NULL,
  tutor TEXT NOT NULL,
  veterinario TEXT NOT NULL,
  crmv TEXT NOT NULL,
  registro TEXT NOT NULL CHECK(json_valid(registro))
);
CREATE TABLE IF NOT EXISTS vacinacoes (
  id INTEGER PRIMARY KEY,
  animal_id INTEGER NOT NULL REFERENCES animais(id),
  profissional_id INTEGER NOT NULL REFERENCES profissionais(id),
  veterinario TEXT NOT NULL,
  nome TEXT NOT NULL,
  aplicacao TEXT NOT NULL,
  lote TEXT NOT NULL,
  proxima_dose TEXT,
  UNIQUE(animal_id, nome COLLATE NOCASE, aplicacao, lote COLLATE NOCASE)
);
CREATE TABLE IF NOT EXISTS regras_notificacao (
  tipo TEXT PRIMARY KEY,
  ativa INTEGER NOT NULL CHECK (ativa IN (0,1))
);
INSERT OR IGNORE INTO regras_notificacao VALUES ('agendamento',1),('cancelamento',1),('consulta',1),('vacina',1);

CREATE TABLE IF NOT EXISTS notificacoes (
  id INTEGER PRIMARY KEY,
  tipo TEXT NOT NULL REFERENCES regras_notificacao(tipo),
  consulta_id INTEGER REFERENCES consultas(id),
  vacina_id INTEGER REFERENCES vacinacoes(id),
  estado TEXT NOT NULL DEFAULT 'Na fila',
  tentativas INTEGER NOT NULL DEFAULT 0,
  disponivel_em INTEGER NOT NULL DEFAULT 0,
  criada_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(tipo,consulta_id),
  UNIQUE(tipo,vacina_id)
);
CREATE INDEX IF NOT EXISTS ix_notificacoes_fila ON notificacoes(estado,disponivel_em);

CREATE TABLE IF NOT EXISTS confirmacoes (
  consulta_id INTEGER PRIMARY KEY REFERENCES consultas(id),
  hash TEXT NOT NULL UNIQUE,
  destino TEXT NOT NULL
);

DROP TRIGGER IF EXISTS notificar_nova_consulta;
DROP TRIGGER IF EXISTS notificar_cancelamento;

CREATE TRIGGER IF NOT EXISTS enfileirar_nova_consulta AFTER INSERT ON consultas
WHEN NEW.status='Agendada' AND NEW.criado_por IS NOT NULL AND length(NEW.criado_em)>10
BEGIN
  INSERT OR IGNORE INTO notificacoes(tipo,consulta_id)
  SELECT 'agendamento',NEW.id FROM animais a JOIN tutores t ON t.id=a.tutor_id
  WHERE a.id=NEW.animal_id AND t.ativo=1 AND trim(t.email)<>''
    AND (SELECT ativa FROM regras_notificacao WHERE tipo='agendamento')=1;
END;
CREATE TRIGGER IF NOT EXISTS enfileirar_cancelamento AFTER UPDATE OF status ON consultas
WHEN NEW.status='Cancelada' AND OLD.status<>'Cancelada'
BEGIN
  INSERT OR IGNORE INTO notificacoes(tipo,consulta_id)
  SELECT 'cancelamento',NEW.id FROM animais a JOIN tutores t ON t.id=a.tutor_id
  WHERE a.id=NEW.animal_id AND t.ativo=1 AND trim(t.email)<>''
    AND (SELECT ativa FROM regras_notificacao WHERE tipo='cancelamento')=1;
END;

CREATE TABLE IF NOT EXISTS recuperacao (usuario INTEGER PRIMARY KEY REFERENCES usuarios(id), hash TEXT UNIQUE NOT NULL, validade INTEGER NOT NULL, versao INTEGER NOT NULL);
CREATE TRIGGER IF NOT EXISTS invalidar_recuperacao AFTER UPDATE OF senha_hash,email ON usuarios WHEN OLD.senha_hash <> NEW.senha_hash OR OLD.email <> NEW.email BEGIN DELETE FROM recuperacao WHERE usuario=NEW.id; END;
CREATE TABLE IF NOT EXISTS pedidos_recuperacao (chave TEXT PRIMARY KEY, inicio INTEGER NOT NULL, quantidade INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS tarifa_consulta (
  id INTEGER PRIMARY KEY CHECK(id=1), valor INTEGER NOT NULL CHECK(valor >= 0)
) STRICT;
CREATE TABLE IF NOT EXISTS cobrancas (
  consulta_id INTEGER PRIMARY KEY REFERENCES atendimentos(consulta_id),
  animal TEXT NOT NULL, tutor TEXT NOT NULL, data TEXT NOT NULL,
  tarifa INTEGER CHECK(tarifa >= 0), itens TEXT NOT NULL CHECK(json_valid(itens))
) STRICT;
CREATE TABLE IF NOT EXISTS pagamentos (
  consulta_id INTEGER PRIMARY KEY REFERENCES cobrancas(consulta_id),
  valor INTEGER NOT NULL CHECK(valor >= 0), forma TEXT NOT NULL,
  data TEXT NOT NULL, instante TEXT NOT NULL,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id), responsavel TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS relatorios_gerados (
  id INTEGER PRIMARY KEY,
  gerado_em TEXT NOT NULL,
  autor TEXT NOT NULL,
  resultado TEXT NOT NULL CHECK(json_valid(resultado)),
  formato TEXT CHECK(formato IN ('PDF','CSV'))
);
CREATE INDEX IF NOT EXISTS ix_consultas_animal_data ON consultas(animal_id, data);
`;

/** Colunas acrescentadas depois da primeira versão: [tabela, coluna, definição]. */
export const COLUNAS_NOVAS: [string, string, string][] = [
  ["animais", "cadastrado_em", "TEXT"],
  ["usuarios", "senha_provisoria", "INTEGER NOT NULL DEFAULT 0"],
  ["usuarios", "ultimo_acesso", "TEXT"],
  ["usuarios", "versao_sessao", "INTEGER NOT NULL DEFAULT 0"],
];
