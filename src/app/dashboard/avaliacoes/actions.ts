"use server";

import { db } from "@/lib/db";
import { avaliacoes, planoTrabalho, participantes, users, consequencias } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/lib/auth";

/** Ensure the dev user exists in the DB (auto-provision for dev mode) */
async function ensureDevUser(userId: string, userName: string, userEmail: string) {
    const existing = await db.select({ id: users.id }).from(users).where(eq(users.id, userId));
    if (existing.length === 0) {
        await db.insert(users).values({
            id: userId,
            name: userName,
            email: userEmail,
            role: "ADMIN",
        });
    }
    return userId;
}

const avaliacaoSchema = z.object({
    planoTrabalhoId: z.string().uuid("Selecione um Plano de Trabalho"),
    participanteId: z.string().uuid("Selecione um participante"),
    nota: z.enum([
        "EXCEPCIONAL",
        "ALTO_DESEMPENHO",
        "ADEQUADO",
        "INADEQUADO",
        "NAO_EXECUTADO",
    ]),
    justificativa: z.string().optional(),
    periodoInicio: z.string().min(1, "Período início é obrigatório"),
    periodoFim: z.string().min(1, "Período fim é obrigatório"),
});

export type AvaliacaoFormState = {
    success: boolean;
    message: string;
    errors?: Record<string, string[]>;
    consequenciaGerada?: string;
};

export async function getAvaliacoes() {
    try {
        return await db
            .select({
                id: avaliacoes.id,
                nota: avaliacoes.nota,
                justificativa: avaliacoes.justificativa,
                periodoInicio: avaliacoes.periodoInicio,
                periodoFim: avaliacoes.periodoFim,
                createdAt: avaliacoes.createdAt,
                participanteNome: users.name,
            })
            .from(avaliacoes)
            .innerJoin(participantes, eq(avaliacoes.participanteId, participantes.id))
            .innerJoin(users, eq(participantes.userId, users.id));
    } catch {
        return [];
    }
}

export async function createAvaliacao(
    _prevState: AvaliacaoFormState,
    formData: FormData
): Promise<AvaliacaoFormState> {
    const parsed = avaliacaoSchema.safeParse({
        planoTrabalhoId: formData.get("planoTrabalhoId"),
        participanteId: formData.get("participanteId"),
        nota: formData.get("nota"),
        justificativa: formData.get("justificativa") || undefined,
        periodoInicio: formData.get("periodoInicio"),
        periodoFim: formData.get("periodoFim"),
    });

    if (!parsed.success) {
        return {
            success: false,
            message: "Erro de validação.",
            errors: parsed.error.flatten().fieldErrors,
        };
    }

    try {
        // Get avaliador from session
        const session = await auth();
        if (!session?.user?.id) {
            return { success: false, message: "Sessão não encontrada. Faça login novamente." };
        }

        // Ensure the user exists in DB (auto-provision for dev mode)
        const avaliadorId = await ensureDevUser(
            session.user.id,
            session.user.name || "Servidor",
            session.user.email || "dev@gov.br"
        );

        const newAvaliacao = await db
            .insert(avaliacoes)
            .values({
                planoTrabalhoId: parsed.data.planoTrabalhoId,
                participanteId: parsed.data.participanteId,
                avaliadorId,
                nota: parsed.data.nota,
                justificativa: parsed.data.justificativa || null,
                periodoInicio: new Date(parsed.data.periodoInicio),
                periodoFim: new Date(parsed.data.periodoFim),
            })
            .returning();

        // =============================================
        // POLÍTICA DE CONSEQUÊNCIAS AUTOMÁTICA (IN 52/2023)
        // =============================================
        let consequenciaGerada: string | undefined;

        if (
            parsed.data.nota === "INADEQUADO" ||
            parsed.data.nota === "NAO_EXECUTADO"
        ) {
            const tipoConsequencia =
                parsed.data.nota === "NAO_EXECUTADO"
                    ? "COMPENSACAO_HORAS"
                    : "PLANO_MELHORIA";

            const descConsequencia =
                parsed.data.nota === "NAO_EXECUTADO"
                    ? "Inexecução total. Compensação de horas obrigatória no próximo ciclo (Art. 4º, IN 52/2023)."
                    : "Desempenho inadequado. Plano de melhoria obrigatório registrado no TCR (Art. 3º, IN 52/2023).";

            await db.insert(consequencias).values({
                avaliacaoId: newAvaliacao[0].id,
                participanteId: parsed.data.participanteId,
                tipo: tipoConsequencia,
                descricao: descConsequencia,
                status: "PENDENTE",
            });

            consequenciaGerada = `Consequência gerada automaticamente: ${tipoConsequencia.replace("_", " ")}`;
        }

        revalidatePath("/dashboard/avaliacoes");
        revalidatePath("/dashboard/consequencias");

        return {
            success: true,
            message: `Avaliação registrada: ${parsed.data.nota}`,
            consequenciaGerada,
        };
    } catch (error) {
        return {
            success: false,
            message: `Erro ao criar avaliação: ${error instanceof Error ? error.message : "Erro desconhecido"}`,
        };
    }
}
