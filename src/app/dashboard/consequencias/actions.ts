"use server";

import { db } from "@/lib/db";
import { consequencias, participantes, avaliacoes, users } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export async function getConsequencias() {
    try {
        return await db
            .select({
                id: consequencias.id,
                tipo: consequencias.tipo,
                descricao: consequencias.descricao,
                status: consequencias.status,
                prazoResolucao: consequencias.prazoResolucao,
                resolvidoEm: consequencias.resolvidoEm,
                createdAt: consequencias.createdAt,
                participanteNome: users.name,
                avaliacaoNota: avaliacoes.nota,
            })
            .from(consequencias)
            .innerJoin(participantes, eq(consequencias.participanteId, participantes.id))
            .innerJoin(users, eq(participantes.userId, users.id))
            .innerJoin(avaliacoes, eq(consequencias.avaliacaoId, avaliacoes.id));
    } catch {
        return [];
    }
}

export async function resolverConsequencia(id: string) {
    try {
        await db
            .update(consequencias)
            .set({
                status: "RESOLVIDO",
                resolvidoEm: new Date(),
                updatedAt: new Date(),
            })
            .where(eq(consequencias.id, id));

        revalidatePath("/dashboard/consequencias");
        return { success: true, message: "Consequência resolvida." };
    } catch (error) {
        return {
            success: false,
            message: `Erro: ${error instanceof Error ? error.message : "Erro desconhecido"}`,
        };
    }
}
