import postgres from "postgres";
import * as dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

const sql = postgres(process.env.DATABASE_URL || "postgresql://postgres:pgd123@localhost:5432/pgd");

async function verify() {
    console.log("=== DATABASE VERIFICATION ===\n");

    const counts = await sql.unsafe(`
        SELECT 'orgaos' as table_name, count(*)::int as cnt FROM orgaos
        UNION ALL SELECT 'users', count(*)::int FROM users
        UNION ALL SELECT 'unidades', count(*)::int FROM unidades
        UNION ALL SELECT 'participantes', count(*)::int FROM participantes
        UNION ALL SELECT 'plano_entregas', count(*)::int FROM plano_entregas
        UNION ALL SELECT 'entregas', count(*)::int FROM entregas
        UNION ALL SELECT 'plano_trabalho', count(*)::int FROM plano_trabalho
        ORDER BY table_name
    `);

    console.log("Table counts:");
    for (const row of counts) {
        console.log(`  ${row.table_name.padEnd(20)} ${row.cnt}`);
    }

    const hierarchy = await sql.unsafe(`
        SELECT nivel, count(*)::int as cnt
        FROM unidades
        GROUP BY nivel
        ORDER BY nivel
    `);

    console.log("\nHierarchy levels:");
    for (const row of hierarchy) {
        console.log(`  Level ${row.nivel}: ${row.cnt} units`);
    }

    const topUnits = await sql.unsafe(`
        SELECT u.sigla, u.nome, u.nivel, u.parent_id IS NOT NULL as has_parent,
               (SELECT count(*) FROM unidades c WHERE c.parent_id = u.id)::int as children_count
        FROM unidades u
        WHERE u.nivel <= 2 AND u.parent_id IS NULL
        ORDER BY u.sigla
        LIMIT 15
    `);

    console.log("\nRoot units (level 1, no parent):");
    for (const row of topUnits) {
        console.log(`  ${row.sigla.padEnd(12)} ${row.nome.substring(0, 50).padEnd(52)} children: ${row.children_count}`);
    }

    const statusDist = await sql.unsafe(`
        SELECT status, count(*)::int as cnt
        FROM plano_entregas
        GROUP BY status ORDER BY cnt DESC
    `);

    console.log("\nPEU status distribution:");
    for (const row of statusDist) {
        console.log(`  ${row.status.padEnd(15)} ${row.cnt}`);
    }

    await sql.end();
}

verify().catch(console.error);
