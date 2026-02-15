import {
    pgTable,
    uuid,
    varchar,
    text,
    timestamp,
    boolean,
    integer,
    pgEnum,
    date,
    jsonb,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// =============================================
// ENUMS (derivados da legislação PGD)
// =============================================

export const tipoVinculoEnum = pgEnum("tipo_vinculo", [
    "EFETIVO",
    "COMISSIONADO",
    "EMPREGADO_PUBLICO",
    "TEMPORARIO",
    "ESTAGIARIO",
]);

export const modalidadePgdEnum = pgEnum("modalidade_pgd", [
    "PRESENCIAL",
    "TELETRABALHO_PARCIAL",
    "TELETRABALHO_INTEGRAL",
]);

export const statusPlanoEnum = pgEnum("status_plano", [
    "RASCUNHO",
    "ATIVO",
    "CONCLUIDO",
    "CANCELADO",
]);

export const notaAvaliacaoEnum = pgEnum("nota_avaliacao", [
    "EXCEPCIONAL",
    "ALTO_DESEMPENHO",
    "ADEQUADO",
    "INADEQUADO",
    "NAO_EXECUTADO",
]);

export const tipoConsequenciaEnum = pgEnum("tipo_consequencia", [
    "PLANO_MELHORIA",
    "COMPENSACAO_HORAS",
    "DESCONTO_FOLHA",
    "DESLIGAMENTO_PGD",
    "PROCESSO_DISCIPLINAR",
]);

export const statusConsequenciaEnum = pgEnum("status_consequencia", [
    "PENDENTE",
    "EM_ANDAMENTO",
    "RESOLVIDO",
    "CANCELADO",
]);

export const userRoleEnum = pgEnum("user_role", [
    "ADMIN",
    "GESTOR",
    "PARTICIPANTE",
]);

// =============================================
// TABELAS DE AUTENTICAÇÃO
// =============================================

export const users = pgTable("users", {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 255 }),
    email: varchar("email", { length: 255 }).notNull().unique(),
    emailVerified: timestamp("email_verified", { mode: "date" }),
    image: text("image"),
    passwordHash: text("password_hash"),
    role: userRoleEnum("role").notNull().default("PARTICIPANTE"),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
});

export const accounts = pgTable("accounts", {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
        .notNull()
        .references(() => users.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 255 }).notNull(),
    provider: varchar("provider", { length: 255 }).notNull(),
    providerAccountId: varchar("provider_account_id", { length: 255 }).notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: varchar("token_type", { length: 255 }),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
});

export const sessions = pgTable("sessions", {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionToken: varchar("session_token", { length: 255 }).notNull().unique(),
    userId: uuid("user_id")
        .notNull()
        .references(() => users.id, { onDelete: "cascade" }),
    expires: timestamp("expires", { mode: "date" }).notNull(),
});

// =============================================
// TABELAS DE DOMÍNIO PGD
// =============================================

/** Órgão da administração pública federal */
export const orgaos = pgTable("orgaos", {
    id: uuid("id").primaryKey().defaultRandom(),
    nome: varchar("nome", { length: 255 }).notNull(),
    sigla: varchar("sigla", { length: 20 }).notNull(),
    codigoSiorg: varchar("codigo_siorg", { length: 50 }),
    ativo: boolean("ativo").notNull().default(true),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
});

/** Unidade organizacional dentro de um órgão (hierarquia 5+ níveis) */
export const unidades = pgTable("unidades", {
    id: uuid("id").primaryKey().defaultRandom(),
    orgaoId: uuid("orgao_id")
        .notNull()
        .references(() => orgaos.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id"),
    codigoSiorg: varchar("codigo_siorg", { length: 20 }),
    nivel: integer("nivel").notNull().default(1),
    nome: varchar("nome", { length: 255 }).notNull(),
    sigla: varchar("sigla", { length: 20 }).notNull(),
    gestorId: uuid("gestor_id").references(() => users.id),
    m365GroupId: varchar("m365_group_id", { length: 255 }),
    ativo: boolean("ativo").notNull().default(true),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
});

/** Participante do PGD (vinculado a um user e uma unidade) */
export const participantes = pgTable("participantes", {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
        .notNull()
        .references(() => users.id, { onDelete: "cascade" }),
    unidadeId: uuid("unidade_id")
        .notNull()
        .references(() => unidades.id, { onDelete: "cascade" }),
    matricula: varchar("matricula", { length: 50 }).notNull(),
    tipoVinculo: tipoVinculoEnum("tipo_vinculo").notNull(),
    modalidadePgd: modalidadePgdEnum("modalidade_pgd").notNull().default("PRESENCIAL"),
    cargo: varchar("cargo", { length: 255 }),
    dataIngressoOrgao: date("data_ingresso_orgao", { mode: "date" }).notNull(),
    dataInicioEstagioProbatorio: date("data_inicio_estagio_probatorio", { mode: "date" }),
    teletrabalhoExterior: boolean("teletrabalho_exterior").notNull().default(false),
    microsoftUserId: varchar("microsoft_user_id", { length: 255 }),
    ativo: boolean("ativo").notNull().default(true),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
});

/** Plano de Entregas da Unidade (PEU) - Art. 3, IN 24/2023 */
export const planoEntregas = pgTable("plano_entregas", {
    id: uuid("id").primaryKey().defaultRandom(),
    unidadeId: uuid("unidade_id")
        .notNull()
        .references(() => unidades.id, { onDelete: "cascade" }),
    titulo: varchar("titulo", { length: 255 }).notNull(),
    descricao: text("descricao"),
    dataInicio: date("data_inicio", { mode: "date" }).notNull(),
    dataFim: date("data_fim", { mode: "date" }).notNull(),
    status: statusPlanoEnum("status").notNull().default("RASCUNHO"),
    plannerPlanId: varchar("planner_plan_id", { length: 255 }),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
});

/** Entregas individuais dentro de um PEU */
export const entregas = pgTable("entregas", {
    id: uuid("id").primaryKey().defaultRandom(),
    planoEntregasId: uuid("plano_entregas_id")
        .notNull()
        .references(() => planoEntregas.id, { onDelete: "cascade" }),
    titulo: varchar("titulo", { length: 255 }).notNull(),
    descricao: text("descricao"),
    meta: text("meta"),
    plannerBucketId: varchar("planner_bucket_id", { length: 255 }),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
});

/** Plano de Trabalho do Participante (PTP) - Art. 3, IN 24/2023 */
export const planoTrabalho = pgTable("plano_trabalho", {
    id: uuid("id").primaryKey().defaultRandom(),
    participanteId: uuid("participante_id")
        .notNull()
        .references(() => participantes.id, { onDelete: "cascade" }),
    planoEntregasId: uuid("plano_entregas_id")
        .notNull()
        .references(() => planoEntregas.id, { onDelete: "cascade" }),
    percentualDedicacao: integer("percentual_dedicacao").notNull().default(100),
    dataInicio: date("data_inicio", { mode: "date" }).notNull(),
    dataFim: date("data_fim", { mode: "date" }).notNull(),
    status: statusPlanoEnum("status").notNull().default("RASCUNHO"),
    observacoes: text("observacoes"),
    plannerPlanId: varchar("planner_plan_id", { length: 255 }),
    plannerTaskIds: jsonb("planner_task_ids").$type<string[]>().default([]),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
});

/** TCR - Termo de Ciência e Responsabilidade */
export const tcr = pgTable("tcr", {
    id: uuid("id").primaryKey().defaultRandom(),
    participanteId: uuid("participante_id")
        .notNull()
        .references(() => participantes.id, { onDelete: "cascade" }),
    planoTrabalhoId: uuid("plano_trabalho_id")
        .notNull()
        .references(() => planoTrabalho.id, { onDelete: "cascade" }),
    modalidade: modalidadePgdEnum("modalidade").notNull(),
    aceito: boolean("aceito").notNull().default(false),
    dataAceite: timestamp("data_aceite", { mode: "date" }),
    termoTexto: text("termo_texto"),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
});

/** Avaliação de Desempenho - Art. 21, IN 24/2023 (escala de 5 níveis) */
export const avaliacoes = pgTable("avaliacoes", {
    id: uuid("id").primaryKey().defaultRandom(),
    planoTrabalhoId: uuid("plano_trabalho_id")
        .notNull()
        .references(() => planoTrabalho.id, { onDelete: "cascade" }),
    participanteId: uuid("participante_id")
        .notNull()
        .references(() => participantes.id, { onDelete: "cascade" }),
    avaliadorId: uuid("avaliador_id")
        .notNull()
        .references(() => users.id),
    nota: notaAvaliacaoEnum("nota").notNull(),
    justificativa: text("justificativa"),
    periodoInicio: date("periodo_inicio", { mode: "date" }).notNull(),
    periodoFim: date("periodo_fim", { mode: "date" }).notNull(),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
});

/** Política de Consequências - IN 52/2023 */
export const consequencias = pgTable("consequencias", {
    id: uuid("id").primaryKey().defaultRandom(),
    avaliacaoId: uuid("avaliacao_id")
        .notNull()
        .references(() => avaliacoes.id, { onDelete: "cascade" }),
    participanteId: uuid("participante_id")
        .notNull()
        .references(() => participantes.id, { onDelete: "cascade" }),
    tipo: tipoConsequenciaEnum("tipo").notNull(),
    descricao: text("descricao"),
    status: statusConsequenciaEnum("status").notNull().default("PENDENTE"),
    prazoResolucao: date("prazo_resolucao", { mode: "date" }),
    resolvidoEm: timestamp("resolvido_em", { mode: "date" }),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
});

// =============================================
// RELATIONS
// =============================================

export const orgaosRelations = relations(orgaos, ({ many }) => ({
    unidades: many(unidades),
}));

export const unidadesRelations = relations(unidades, ({ one, many }) => ({
    orgao: one(orgaos, { fields: [unidades.orgaoId], references: [orgaos.id] }),
    parent: one(unidades, { fields: [unidades.parentId], references: [unidades.id], relationName: "parentChild" }),
    children: many(unidades, { relationName: "parentChild" }),
    gestor: one(users, { fields: [unidades.gestorId], references: [users.id] }),
    participantes: many(participantes),
    planosEntregas: many(planoEntregas),
}));

export const participantesRelations = relations(participantes, ({ one, many }) => ({
    user: one(users, { fields: [participantes.userId], references: [users.id] }),
    unidade: one(unidades, { fields: [participantes.unidadeId], references: [unidades.id] }),
    planosTrabalho: many(planoTrabalho),
    avaliacoes: many(avaliacoes),
    consequencias: many(consequencias),
    tcrs: many(tcr),
}));

export const planoEntregasRelations = relations(planoEntregas, ({ one, many }) => ({
    unidade: one(unidades, { fields: [planoEntregas.unidadeId], references: [unidades.id] }),
    entregas: many(entregas),
    planosTrabalho: many(planoTrabalho),
}));

export const entregasRelations = relations(entregas, ({ one }) => ({
    planoEntregas: one(planoEntregas, { fields: [entregas.planoEntregasId], references: [planoEntregas.id] }),
}));

export const planoTrabalhoRelations = relations(planoTrabalho, ({ one, many }) => ({
    participante: one(participantes, { fields: [planoTrabalho.participanteId], references: [participantes.id] }),
    planoEntregas: one(planoEntregas, { fields: [planoTrabalho.planoEntregasId], references: [planoEntregas.id] }),
    avaliacoes: many(avaliacoes),
    tcrs: many(tcr),
}));

export const tcrRelations = relations(tcr, ({ one }) => ({
    participante: one(participantes, { fields: [tcr.participanteId], references: [participantes.id] }),
    planoTrabalho: one(planoTrabalho, { fields: [tcr.planoTrabalhoId], references: [planoTrabalho.id] }),
}));

export const avaliacoesRelations = relations(avaliacoes, ({ one, many }) => ({
    planoTrabalho: one(planoTrabalho, { fields: [avaliacoes.planoTrabalhoId], references: [planoTrabalho.id] }),
    participante: one(participantes, { fields: [avaliacoes.participanteId], references: [participantes.id] }),
    avaliador: one(users, { fields: [avaliacoes.avaliadorId], references: [users.id] }),
    consequencias: many(consequencias),
}));

export const consequenciasRelations = relations(consequencias, ({ one }) => ({
    avaliacao: one(avaliacoes, { fields: [consequencias.avaliacaoId], references: [avaliacoes.id] }),
    participante: one(participantes, { fields: [consequencias.participanteId], references: [participantes.id] }),
}));
