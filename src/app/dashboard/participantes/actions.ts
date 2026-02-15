"use server";

import { db } from "@/lib/db";
import { participantes, users, unidades } from "@/lib/db/schema";
import { eq, and, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { validarModalidade } from "@/services/vedacoes.service";

const participanteSchema = z.object({
    email: z.string().email("E-mail inválido"),
    nome: z.string().min(2, "Nome deve ter pelo menos 2 caracteres"),
    unidadeId: z.string().uuid("Selecione uma unidade"),
    matricula: z.string().min(1, "Matrícula é obrigatória"),
    tipoVinculo: z.enum([
        "EFETIVO",
        "COMISSIONADO",
        "EMPREGADO_PUBLICO",
        "TEMPORARIO",
        "ESTAGIARIO",
    ]),
    modalidadePgd: z.enum([
        "PRESENCIAL",
        "TELETRABALHO_PARCIAL",
        "TELETRABALHO_INTEGRAL",
    ]),
    cargo: z.string().optional(),
    dataIngressoOrgao: z.string().min(1, "Data de ingresso é obrigatória"),
    dataInicioEstagioProbatorio: z.string().optional(),
    teletrabalhoExterior: z.boolean().default(false),
});

export type ParticipanteFormState = {
    success: boolean;
    message: string;
    errors?: Record<string, string[]>;
    vedacao?: { motivo: string; artigo: string };
};

export async function getParticipantes() {
    try {
        return await db
            .select({
                id: participantes.id,
                matricula: participantes.matricula,
                tipoVinculo: participantes.tipoVinculo,
                modalidadePgd: participantes.modalidadePgd,
                cargo: participantes.cargo,
                dataIngressoOrgao: participantes.dataIngressoOrgao,
                teletrabalhoExterior: participantes.teletrabalhoExterior,
                ativo: participantes.ativo,
                userName: users.name,
                userEmail: users.email,
                unidadeNome: unidades.nome,
                unidadeSigla: unidades.sigla,
            })
            .from(participantes)
            .innerJoin(users, eq(participantes.userId, users.id))
            .innerJoin(unidades, eq(participantes.unidadeId, unidades.id))
            .where(eq(participantes.ativo, true));
    } catch {
        return [];
    }
}

export async function createParticipante(
    _prevState: ParticipanteFormState,
    formData: FormData
): Promise<ParticipanteFormState> {
    const teletrabalhoExteriorRaw = formData.get("teletrabalhoExterior");
    const parsed = participanteSchema.safeParse({
        email: formData.get("email"),
        nome: formData.get("nome"),
        unidadeId: formData.get("unidadeId"),
        matricula: formData.get("matricula"),
        tipoVinculo: formData.get("tipoVinculo"),
        modalidadePgd: formData.get("modalidadePgd"),
        cargo: formData.get("cargo") || undefined,
        dataIngressoOrgao: formData.get("dataIngressoOrgao"),
        dataInicioEstagioProbatorio: formData.get("dataInicioEstagioProbatorio") || undefined,
        teletrabalhoExterior: teletrabalhoExteriorRaw === "true" || teletrabalhoExteriorRaw === "on",
    });

    if (!parsed.success) {
        return {
            success: false,
            message: "Erro de validação.",
            errors: parsed.error.flatten().fieldErrors,
        };
    }

    // =============================================
    // VALIDAÇÃO DE VEDAÇÕES (Regras de Negócio PGD)
    // =============================================
    try {
        const totalPgd = await db
            .select({ count: sql<number>`count(*)` })
            .from(participantes)
            .where(eq(participantes.ativo, true));

        const totalExterior = await db
            .select({ count: sql<number>`count(*)` })
            .from(participantes)
            .where(
                and(
                    eq(participantes.ativo, true),
                    eq(participantes.teletrabalhoExterior, true)
                )
            );

        const vedacao = validarModalidade({
            modalidadeSolicitada: parsed.data.modalidadePgd,
            tipoVinculo: parsed.data.tipoVinculo,
            dataIngressoOrgao: new Date(parsed.data.dataIngressoOrgao),
            dataInicioEstagioProbatorio: parsed.data.dataInicioEstagioProbatorio
                ? new Date(parsed.data.dataInicioEstagioProbatorio)
                : null,
            teletrabalhoExterior: parsed.data.teletrabalhoExterior,
            totalParticipantesPgd: Number(totalPgd[0]?.count || 0),
            totalParticipantesExterior: Number(totalExterior[0]?.count || 0),
        });

        if (!vedacao.permitido) {
            return {
                success: false,
                message: "Modalidade bloqueada por vedação legal.",
                vedacao: {
                    motivo: vedacao.motivo!,
                    artigo: vedacao.artigo!,
                },
            };
        }
    } catch (error) {
        // If DB is not available, skip vedação check (dev mode)
        console.warn("[Vedações] Não foi possível verificar vedações:", error);
    }

    try {
        // Create or find user
        const existingUsers = await db
            .select()
            .from(users)
            .where(eq(users.email, parsed.data.email));

        let userId: string;

        if (existingUsers.length > 0) {
            userId = existingUsers[0].id;
        } else {
            const newUsers = await db
                .insert(users)
                .values({
                    name: parsed.data.nome,
                    email: parsed.data.email,
                    role: "PARTICIPANTE",
                })
                .returning();
            userId = newUsers[0].id;
        }

        // Create participante
        await db.insert(participantes).values({
            userId,
            unidadeId: parsed.data.unidadeId,
            matricula: parsed.data.matricula,
            tipoVinculo: parsed.data.tipoVinculo,
            modalidadePgd: parsed.data.modalidadePgd,
            cargo: parsed.data.cargo || null,
            dataIngressoOrgao: new Date(parsed.data.dataIngressoOrgao),
            dataInicioEstagioProbatorio: parsed.data.dataInicioEstagioProbatorio
                ? new Date(parsed.data.dataInicioEstagioProbatorio)
                : null,
            teletrabalhoExterior: parsed.data.teletrabalhoExterior,
        });

        revalidatePath("/dashboard/participantes");
        return { success: true, message: "Participante cadastrado com sucesso!" };
    } catch (error) {
        return {
            success: false,
            message: `Erro ao criar participante: ${error instanceof Error ? error.message : "Erro desconhecido"}`,
        };
    }
}
