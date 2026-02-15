import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const databaseUrl = process.env.DATABASE_URL;

function createDb() {
    if (!databaseUrl || databaseUrl.includes("user:password@localhost")) {
        console.warn(
            "[DB] DATABASE_URL não configurado. Operações de banco retornarão erros."
        );
        // Fallback: create a connection that will fail gracefully on queries
        const sql = postgres("postgresql://noop:noop@localhost:5432/noop", {
            max: 1,
            idle_timeout: 1,
        });
        return drizzle(sql, { schema });
    }
    const sql = postgres(databaseUrl);
    return drizzle(sql, { schema });
}

export const db = createDb();
