/**
 * ETL Seed Script — Import MySQL dump into PGD PostgreSQL
 *
 * Parses the production dump and inserts data into the PGD app database.
 * Handles: entidades→orgaos, usuarios→users, unidades (hierarchy),
 * unidades_integrantes→participantes, planos_entregas→PEU, planos_trabalhos→PTP
 *
 * Usage: npx tsx scripts/seed-from-dump.ts
 */

import * as fs from "fs";
import * as readline from "readline";
import postgres from "postgres";
import * as dotenv from "dotenv";
import * as crypto from "crypto";

// Load env from .env.local
dotenv.config({ path: ".env.local" });

const DATABASE_URL = process.env.DATABASE_URL || "postgresql://postgres:pgd123@localhost:5432/pgd";
const DUMP_PATH = "E:\\Diego\\Downloads\\dump-bkp_prod-202501141428 (1).sql";

const sql = postgres(DATABASE_URL, { max: 5, idle_timeout: 30 });

// =============================================
// MySQL VALUES parser
// =============================================

/**
 * Parse MySQL VALUES tuple like ('val1','val2',NULL,3)
 * Handles escaped quotes, NULL, numbers, and nested parentheses
 */
function parseMySQLValues(line: string): string[][] {
    const rows: string[][] = [];
    let i = 0;

    while (i < line.length) {
        // Find start of tuple
        if (line[i] === "(") {
            i++;
            const values: string[] = [];
            while (i < line.length && line[i] !== ")") {
                if (line[i] === "'") {
                    // String value
                    i++; // skip opening quote
                    let val = "";
                    while (i < line.length) {
                        if (line[i] === "\\" && i + 1 < line.length) {
                            val += line[i + 1];
                            i += 2;
                        } else if (line[i] === "'") {
                            // Check for escaped '' (double single quote)
                            if (i + 1 < line.length && line[i + 1] === "'") {
                                val += "'";
                                i += 2;
                            } else {
                                i++; // skip closing quote
                                break;
                            }
                        } else {
                            val += line[i];
                            i++;
                        }
                    }
                    values.push(val);
                } else if (line.substring(i, i + 4) === "NULL") {
                    values.push("__NULL__");
                    i += 4;
                } else if (line[i] === "," || line[i] === " ") {
                    i++;
                } else {
                    // Number or other literal
                    let val = "";
                    while (i < line.length && line[i] !== "," && line[i] !== ")") {
                        val += line[i];
                        i++;
                    }
                    values.push(val.trim());
                }
            }
            rows.push(values);
            i++; // skip closing )
        } else {
            i++;
        }
    }

    return rows;
}

function isNull(v: string): boolean {
    return v === "__NULL__" || v === "NULL" || v === "";
}

function nullOrStr(v: string): string | null {
    return isNull(v) ? null : v;
}

function nullOrDate(v: string): string | null {
    if (isNull(v)) return null;
    // MySQL datetime: "2024-06-13 20:25:24" → ISO
    try {
        return new Date(v.replace(" ", "T") + "Z").toISOString();
    } catch {
        return null;
    }
}

function calcNivel(path: string | null): number {
    if (!path || path === "" || path === "/") return 1;
    // path = "/uuid1/uuid2/uuid3" → count non-empty segments + 1
    const segments = path.split("/").filter((s) => s.length > 0);
    return segments.length + 1;
}

// =============================================
// Extract INSERT line for a given table
// =============================================

async function extractInsertLine(tableName: string): Promise<string | null> {
    const stream = fs.createReadStream(DUMP_PATH, { encoding: "utf-8" });
    const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
    const prefix = `INSERT INTO \`${tableName}\` VALUES `;

    for await (const line of rl) {
        if (line.startsWith(prefix)) {
            rl.close();
            stream.destroy();
            return line.substring(prefix.length);
        }
    }
    return null;
}

// =============================================
// Enum mapping (MySQL → PGD PostgreSQL)
// =============================================

const STATUS_PEU_MAP: Record<string, string> = {
    INCLUIDO: "RASCUNHO",
    HOMOLOGANDO: "ATIVO",
    ATIVO: "ATIVO",
    CONCLUIDO: "CONCLUIDO",
    AVALIADO: "CONCLUIDO",
    SUSPENSO: "CANCELADO",
    CANCELADO: "CANCELADO",
};

const STATUS_PTP_MAP: Record<string, string> = {
    INCLUIDO: "RASCUNHO",
    AGUARDANDO_ASSINATURA: "RASCUNHO",
    ATIVO: "ATIVO",
    CONCLUIDO: "CONCLUIDO",
    AVALIADO: "CONCLUIDO",
    SUSPENSO: "CANCELADO",
    CANCELADO: "CANCELADO",
};

// =============================================
// Main ETL
// =============================================

async function main() {
    console.log("🚀 Starting ETL import from MySQL dump...\n");

    // =========================================
    // 1. ENTIDADES → ORGAOS
    // =========================================
    console.log("📦 [1/7] Importing entidades → orgaos...");
    const entidadesLine = await extractInsertLine("entidades");
    if (!entidadesLine) throw new Error("No entidades data found in dump");

    const entidadesRows = parseMySQLValues(entidadesLine);
    const orgaoMap = new Map<string, string>(); // entidade_id → orgao_id

    for (const row of entidadesRows) {
        // entidades: id, created_at, updated_at, deleted_at, sigla, nome, ...
        const id = row[0];
        const sigla = row[4] || "MGI";
        const nome = row[5] || "Ministério de Gestão e Inovação";
        const createdAt = nullOrDate(row[1]) || new Date().toISOString();

        await sql`
            INSERT INTO orgaos (id, sigla, nome, created_at, updated_at)
            VALUES (${id}, ${sigla}, ${nome}, ${createdAt}, ${createdAt})
            ON CONFLICT (id) DO UPDATE SET nome = ${nome}, sigla = ${sigla}
        `;
        orgaoMap.set(id, id);
    }
    console.log(`   ✅ ${entidadesRows.length} órgãos importados\n`);

    // =========================================
    // 2. USUARIOS → USERS
    // =========================================
    console.log("👤 [2/7] Importing usuarios → users...");
    const usuariosLine = await extractInsertLine("usuarios");
    if (!usuariosLine) throw new Error("No usuarios data found in dump");

    const usuariosRows = parseMySQLValues(usuariosLine);
    let usersImported = 0;
    let usersSkipped = 0;

    // usuarios columns (from schema):
    // id(0), created_at(1), updated_at(2), deleted_at(3), nome(4), cpf(5), email(6),
    // ...many more fields
    // We need to find the exact column positions. Let me parse carefully.
    // Actually from the schema: id, created_at, updated_at, deleted_at, nome, cpf, email, ...

    for (const row of usuariosRows) {
        if (row.length < 7) continue;

        const id = row[0];
        const deleted = !isNull(row[3]);
        if (deleted) { usersSkipped++; continue; }

        const nome = isNull(row[4]) ? "Servidor" : row[4];
        const cpf = nullOrStr(row[5]);
        const email = nullOrStr(row[6]);

        if (!email) { usersSkipped++; continue; }

        const createdAt = nullOrDate(row[1]) || new Date().toISOString();

        try {
            await sql`
                INSERT INTO users (id, name, email, role, created_at, updated_at)
                VALUES (${id}, ${nome}, ${email}, 'PARTICIPANTE', ${createdAt}, ${createdAt})
                ON CONFLICT (id) DO UPDATE SET name = ${nome}
            `;
            usersImported++;
        } catch (e: any) {
            if (e.message?.includes("unique") || e.message?.includes("duplicate")) {
                usersSkipped++;
            } else {
                console.error(`   ⚠️ Error importing user ${id}: ${e.message}`);
                usersSkipped++;
            }
        }
    }
    console.log(`   ✅ ${usersImported} usuários importados (${usersSkipped} skipped)\n`);

    // =========================================
    // 3. UNIDADES → UNIDADES (with hierarchy)
    // =========================================
    console.log("🏢 [3/7] Importing unidades...");
    const unidadesLine = await extractInsertLine("unidades");
    if (!unidadesLine) throw new Error("No unidades data found in dump");

    const unidadesRows = parseMySQLValues(unidadesLine);
    let unidadesImported = 0;
    let unidadesSkipped = 0;

    // unidades columns:
    // id(0), created_at(1), updated_at(2), deleted_at(3), codigo(4), sigla(5), nome(6),
    // instituidora(7), path(8), texto_complementar_plano(9),
    // atividades_arquivamento_automatico(10), atividades_avaliacao_automatico(11),
    // planos_prazo_comparecimento(12), planos_tipo_prazo_comparecimento(13),
    // data_inativacao(14), distribuicao_forma_contagem_prazos(15),
    // entrega_forma_contagem_prazos(16), autoedicao_subordinadas(17),
    // etiquetas(18), checklist(19), notificacoes(20), expediente(21),
    // cidade_id(22), unidade_pai_id(23), entidade_id(24), informal(25), data_modificacao(26)

    // First pass: insert all units without parentId
    for (const row of unidadesRows) {
        if (row.length < 25) continue;

        const id = row[0];
        const deleted = !isNull(row[3]);
        if (deleted) { unidadesSkipped++; continue; }

        const codigo = nullOrStr(row[4]);
        const sigla = row[5] || "???";
        const nome = row[6] || "Sem nome";
        const path = nullOrStr(row[8]);
        const entidadeId = row[24];
        const dataInativacao = nullOrStr(row[14]);
        const nivel = calcNivel(path);
        const ativo = !dataInativacao;
        const createdAt = nullOrDate(row[1]) || new Date().toISOString();
        const updatedAt = nullOrDate(row[2]) || createdAt;

        try {
            await sql`
                INSERT INTO unidades (id, orgao_id, codigo_siorg, sigla, nome, nivel, ativo, created_at, updated_at)
                VALUES (${id}, ${entidadeId}, ${codigo}, ${sigla}, ${nome}, ${nivel}, ${ativo}, ${createdAt}, ${updatedAt})
                ON CONFLICT (id) DO UPDATE SET nome = ${nome}, sigla = ${sigla}, nivel = ${nivel}, codigo_siorg = ${codigo}
            `;
            unidadesImported++;
        } catch (e: any) {
            console.error(`   ⚠️ Error importing unidade ${id} (${sigla}): ${e.message}`);
            unidadesSkipped++;
        }
    }

    // Second pass: set parentId
    console.log("   🔗 Setting parent relationships...");
    let parentsSet = 0;
    for (const row of unidadesRows) {
        if (row.length < 25) continue;
        const id = row[0];
        const parentId = nullOrStr(row[23]);
        const deleted = !isNull(row[3]);
        if (deleted || !parentId) continue;

        try {
            await sql`UPDATE unidades SET parent_id = ${parentId} WHERE id = ${id}`;
            parentsSet++;
        } catch (e: any) {
            // Parent might not exist (deleted), skip silently
        }
    }
    console.log(`   ✅ ${unidadesImported} unidades importadas (${parentsSet} com pai, ${unidadesSkipped} skipped)\n`);

    // =========================================
    // 4. UNIDADES_INTEGRANTES → PARTICIPANTES
    // =========================================
    console.log("👥 [4/7] Importing unidades_integrantes → participantes...");
    const integrantesLine = await extractInsertLine("unidades_integrantes");
    if (!integrantesLine) throw new Error("No unidades_integrantes data found");

    const integrantesRows = parseMySQLValues(integrantesLine);
    let participantesImported = 0;
    let participantesSkipped = 0;

    // unidades_integrantes: id(0), created_at(1), updated_at(2), deleted_at(3),
    // unidade_id(4), usuario_id(5)

    // Track unique user+unidade pairs to avoid duplicates
    const participanteMap = new Map<string, string>(); // `${userId}-${unidadeId}` → participanteId

    for (const row of integrantesRows) {
        if (row.length < 6) continue;

        const id = row[0];
        const deleted = !isNull(row[3]);
        if (deleted) { participantesSkipped++; continue; }

        const unidadeId = row[4];
        const userId = row[5];
        const key = `${userId}-${unidadeId}`;
        const createdAt = nullOrDate(row[1]) || new Date().toISOString();

        if (participanteMap.has(key)) {
            participantesSkipped++;
            continue;
        }

        try {
            await sql`
                INSERT INTO participantes (
                    id, user_id, unidade_id, matricula, tipo_vinculo,
                    modalidade_pgd, data_ingresso_orgao, ativo, created_at, updated_at
                ) VALUES (
                    ${id}, ${userId}, ${unidadeId}, ${`SIAPE-${userId.substring(0, 8)}`},
                    'EFETIVO', 'PRESENCIAL', ${createdAt}, true, ${createdAt}, ${createdAt}
                )
                ON CONFLICT (id) DO NOTHING
            `;
            participanteMap.set(key, id);
            participantesImported++;
        } catch (e: any) {
            if (!e.message?.includes("duplicate")) {
                // Foreign key failure = user or unidade doesn't exist
            }
            participantesSkipped++;
        }
    }
    console.log(`   ✅ ${participantesImported} participantes importados (${participantesSkipped} skipped)\n`);

    // =========================================
    // 5. PLANOS_ENTREGAS → PLANO_ENTREGAS (PEU)
    // =========================================
    console.log("📋 [5/7] Importing planos_entregas → plano_entregas (PEU)...");
    const peusLine = await extractInsertLine("planos_entregas");
    if (!peusLine) throw new Error("No planos_entregas data found");

    const peusRows = parseMySQLValues(peusLine);
    let peusImported = 0;
    let peusSkipped = 0;

    // planos_entregas: id(0), created_at(1), updated_at(2), deleted_at(3),
    // numero(4), data_inicio(5), data_fim(6), data_arquivamento(7),
    // nome(8), status(9), planejamento_id(10), cadeia_valor_id(11),
    // unidade_id(12), plano_entrega_id(13), programa_id(14),
    // criacao_usuario_id(15), avaliacao_id(16), okr_id(17), data_envio_api_pgd(18)

    for (const row of peusRows) {
        if (row.length < 15) continue;

        const id = row[0];
        const deleted = !isNull(row[3]);
        if (deleted) { peusSkipped++; continue; }

        const titulo = row[8] || `PEU #${row[4]}`;
        const dataInicio = nullOrDate(row[5]);
        const dataFim = nullOrDate(row[6]);
        const statusRaw = row[9] || "INCLUIDO";
        const status = STATUS_PEU_MAP[statusRaw] || "RASCUNHO";
        const unidadeId = row[12];
        const createdAt = nullOrDate(row[1]) || new Date().toISOString();

        if (!dataInicio || !dataFim) { peusSkipped++; continue; }

        try {
            await sql`
                INSERT INTO plano_entregas (id, unidade_id, titulo, data_inicio, data_fim, status, created_at, updated_at)
                VALUES (${id}, ${unidadeId}, ${titulo}, ${dataInicio}, ${dataFim}, ${status}, ${createdAt}, ${createdAt})
                ON CONFLICT (id) DO UPDATE SET titulo = ${titulo}, status = ${status}
            `;
            peusImported++;
        } catch (e: any) {
            if (!e.message?.includes("duplicate")) {
                console.error(`   ⚠️ PEU ${id}: ${e.message?.substring(0, 100)}`);
            }
            peusSkipped++;
        }
    }
    console.log(`   ✅ ${peusImported} PEUs importados (${peusSkipped} skipped)\n`);

    // =========================================
    // 6. PLANOS_ENTREGAS_ENTREGAS → ENTREGAS
    // =========================================
    console.log("📦 [6/7] Importing planos_entregas_entregas → entregas...");
    const entregasLine = await extractInsertLine("planos_entregas_entregas");
    if (!entregasLine) throw new Error("No planos_entregas_entregas data found");

    const entregasRows = parseMySQLValues(entregasLine);
    let entregasImported = 0;
    let entregasSkipped = 0;

    // planos_entregas_entregas: id(0), created_at(1), updated_at(2), deleted_at(3),
    // homologado(4), progresso_esperado(5), progresso_realizado(6),
    // data_inicio(7), data_fim(8), descricao(9), destinatario(10),
    // meta(11), realizado(12), plano_entrega_id(13), entrega_id(14),
    // entrega_pai_id(15), unidade_id(16), checklist(17), etiquetas(18),
    // descricao_meta(19), ...

    for (const row of entregasRows) {
        if (row.length < 14) continue;

        const id = row[0];
        const deleted = !isNull(row[3]);
        if (deleted) { entregasSkipped++; continue; }

        const descricao = row[9] || "Entrega";
        const titulo = descricao.length > 250 ? descricao.substring(0, 250) : descricao;
        const metaStr = nullOrStr(row[11]);
        const planoEntregaId = row[13];
        const createdAt = nullOrDate(row[1]) || new Date().toISOString();

        try {
            await sql`
                INSERT INTO entregas (id, plano_entregas_id, titulo, descricao, meta, created_at)
                VALUES (${id}, ${planoEntregaId}, ${titulo}, ${descricao}, ${metaStr}, ${createdAt})
                ON CONFLICT (id) DO NOTHING
            `;
            entregasImported++;
        } catch (e: any) {
            if (!e.message?.includes("duplicate")) {
                // FK missing = plano_entregas was deleted/skipped
            }
            entregasSkipped++;
        }
    }
    console.log(`   ✅ ${entregasImported} entregas importadas (${entregasSkipped} skipped)\n`);

    // =========================================
    // 7. PLANOS_TRABALHOS → PLANO_TRABALHO (PTP)
    // =========================================
    console.log("📝 [7/7] Importing planos_trabalhos → plano_trabalho (PTP)...");
    const ptpsLine = await extractInsertLine("planos_trabalhos");
    if (!ptpsLine) throw new Error("No planos_trabalhos data found");

    const ptpsRows = parseMySQLValues(ptpsLine);
    let ptpsImported = 0;
    let ptpsSkipped = 0;

    // planos_trabalhos: id(0), created_at(1), updated_at(2), deleted_at(3),
    // carga_horaria(4), tempo_total(5), tempo_proporcional(6),
    // numero(7), data_inicio(8), data_fim(9), data_arquivamento(10),
    // forma_contagem_carga_horaria(11), status(12),
    // programa_id(13), usuario_id(14), unidade_id(15),
    // tipo_modalidade_id(16), criacao_usuario_id(17), documento_id(18), ...

    // We need to find the participanteId for each (usuario_id, unidade_id)
    // First, find a matching PEU for the PTP's unidade + date range
    // We create a lookup: unidade_id → array of PEU ids

    const peuByUnidade = new Map<string, string[]>();
    for (const row of peusRows) {
        if (row.length < 15 || !isNull(row[3])) continue; // skip deleted
        const unidadeId = row[12];
        const peuId = row[0];
        if (!peuByUnidade.has(unidadeId)) peuByUnidade.set(unidadeId, []);
        peuByUnidade.get(unidadeId)!.push(peuId);
    }

    for (const row of ptpsRows) {
        if (row.length < 16) continue;

        const id = row[0];
        const deleted = !isNull(row[3]);
        if (deleted) { ptpsSkipped++; continue; }

        const dataInicio = nullOrDate(row[8]);
        const dataFim = nullOrDate(row[9]);
        const statusRaw = row[12] || "INCLUIDO";
        const status = STATUS_PTP_MAP[statusRaw] || "RASCUNHO";
        const userId = row[14];
        const unidadeId = row[15];
        const cargaHoraria = parseFloat(row[4]) || 8;
        const dedicacao = Math.round((cargaHoraria / 8) * 100);
        const createdAt = nullOrDate(row[1]) || new Date().toISOString();

        if (!dataInicio || !dataFim) { ptpsSkipped++; continue; }

        // Find participanteId
        const partKey = `${userId}-${unidadeId}`;
        const participanteId = participanteMap.get(partKey);
        if (!participanteId) { ptpsSkipped++; continue; }

        // Find a PEU for this unidade
        const peuIds = peuByUnidade.get(unidadeId);
        if (!peuIds || peuIds.length === 0) { ptpsSkipped++; continue; }
        const planoEntregasId = peuIds[0]; // Use first PEU

        try {
            await sql`
                INSERT INTO plano_trabalho (
                    id, participante_id, plano_entregas_id,
                    percentual_dedicacao, data_inicio, data_fim,
                    status, created_at, updated_at
                ) VALUES (
                    ${id}, ${participanteId}, ${planoEntregasId},
                    ${dedicacao}, ${dataInicio}, ${dataFim},
                    ${status}, ${createdAt}, ${createdAt}
                )
                ON CONFLICT (id) DO UPDATE SET status = ${status}
            `;
            ptpsImported++;
        } catch (e: any) {
            if (!e.message?.includes("duplicate")) {
                console.error(`   ⚠️ PTP ${id}: ${e.message?.substring(0, 100)}`);
            }
            ptpsSkipped++;
        }
    }
    console.log(`   ✅ ${ptpsImported} PTPs importados (${ptpsSkipped} skipped)\n`);

    // =========================================
    // Summary
    // =========================================
    console.log("═══════════════════════════════════════");
    console.log("✅ ETL IMPORT COMPLETE");
    console.log("═══════════════════════════════════════");
    console.log(`   Órgãos:        ${entidadesRows.length}`);
    console.log(`   Usuários:      ${usersImported}`);
    console.log(`   Unidades:      ${unidadesImported} (${parentsSet} hierárquicas)`);
    console.log(`   Participantes: ${participantesImported}`);
    console.log(`   PEUs:          ${peusImported}`);
    console.log(`   Entregas:      ${entregasImported}`);
    console.log(`   PTPs:          ${ptpsImported}`);
    console.log("═══════════════════════════════════════\n");

    await sql.end();
}

main().catch((e) => {
    console.error("❌ FATAL:", e);
    process.exit(1);
});
