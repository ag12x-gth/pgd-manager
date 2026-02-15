"use server";

import { db } from "@/lib/db";
import { planoEntregas, entregas, unidades } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const planoEntregasSchema = z.object({
    unidadeId: z.string().uuid("Selecione uma unidade"),
    titulo: z.string().min(3, "Título deve ter pelo menos 3 caracteres"),
    descricao: z.string().optional(),
    dataInicio: z.string().min(1, "Data de início é obrigatória"),
    dataFim: z.string().min(1, "Data de fim é obrigatória"),
});

const entregaSchema = z.object({
    titulo: z.string().min(2, "Título da entrega é obrigatório"),
    descricao: z.string().optional(),
    meta: z.string().optional(),
});

export type PEUFormState = {
    success: boolean;
    message: string;
    errors?: Record<string, string[]>;
};

export async function getPlanosEntregas() {
    try {
        return await db
            .select({
                id: planoEntregas.id,
                titulo: planoEntregas.titulo,
                descricao: planoEntregas.descricao,
                dataInicio: planoEntregas.dataInicio,
                dataFim: planoEntregas.dataFim,
                status: planoEntregas.status,
                plannerPlanId: planoEntregas.plannerPlanId,
                unidadeId: planoEntregas.unidadeId,
                unidadeNome: unidades.nome,
                unidadeSigla: unidades.sigla,
            })
            .from(planoEntregas)
            .innerJoin(unidades, eq(planoEntregas.unidadeId, unidades.id));
    } catch {
        return [];
    }
}

export async function getEntregasByPlano(planoId: string) {
    try {
        return await db
            .select()
            .from(entregas)
            .where(eq(entregas.planoEntregasId, planoId));
    } catch {
        return [];
    }
}

/**
 * Get entregas from the parent unit's PEU (for referencing in sub-unit PEUs)
 */
export async function getEntregasUnidadeSuperior(unidadeId: string) {
    try {
        // Get parent unit
        const unit = await db
            .select({ parentId: unidades.parentId })
            .from(unidades)
            .where(eq(unidades.id, unidadeId))
            .limit(1);

        if (!unit[0]?.parentId) return [];

        // Get PEUs from parent unit
        const parentPEUs = await db
            .select({ id: planoEntregas.id, titulo: planoEntregas.titulo })
            .from(planoEntregas)
            .where(eq(planoEntregas.unidadeId, unit[0].parentId));

        if (parentPEUs.length === 0) return [];

        // Get all entregas from parent PEUs
        const parentEntregas = [];
        for (const peu of parentPEUs) {
            const e = await db
                .select({
                    id: entregas.id,
                    titulo: entregas.titulo,
                    descricao: entregas.descricao,
                    meta: entregas.meta,
                    peuTitulo: planoEntregas.titulo,
                })
                .from(entregas)
                .innerJoin(planoEntregas, eq(entregas.planoEntregasId, planoEntregas.id))
                .where(eq(entregas.planoEntregasId, peu.id));
            parentEntregas.push(...e);
        }

        return parentEntregas;
    } catch {
        return [];
    }
}

export async function createPlanoEntregas(
    _prevState: PEUFormState,
    formData: FormData
): Promise<PEUFormState> {
    const parsed = planoEntregasSchema.safeParse({
        unidadeId: formData.get("unidadeId"),
        titulo: formData.get("titulo"),
        descricao: formData.get("descricao") || undefined,
        dataInicio: formData.get("dataInicio"),
        dataFim: formData.get("dataFim"),
    });

    if (!parsed.success) {
        return {
            success: false,
            message: "Erro de validação.",
            errors: parsed.error.flatten().fieldErrors,
        };
    }

    try {
        const newPlano = await db
            .insert(planoEntregas)
            .values({
                unidadeId: parsed.data.unidadeId,
                titulo: parsed.data.titulo,
                descricao: parsed.data.descricao || null,
                dataInicio: new Date(parsed.data.dataInicio),
                dataFim: new Date(parsed.data.dataFim),
            })
            .returning();

        // Parse entregas from form (dynamic fields)
        let entregaIndex = 0;
        while (formData.get(`entrega_titulo_${entregaIndex}`)) {
            const entregaTitulo = formData.get(`entrega_titulo_${entregaIndex}`) as string;
            if (entregaTitulo.trim().length >= 2) {
                await db.insert(entregas).values({
                    planoEntregasId: newPlano[0].id,
                    titulo: entregaTitulo,
                    descricao: (formData.get(`entrega_descricao_${entregaIndex}`) as string) || null,
                    meta: (formData.get(`entrega_meta_${entregaIndex}`) as string) || null,
                });
            }
            entregaIndex++;
        }

        revalidatePath("/dashboard/plano-entregas");
        return { success: true, message: "Plano de Entregas criado com sucesso!" };
    } catch (error) {
        return {
            success: false,
            message: `Erro ao criar PEU: ${error instanceof Error ? error.message : "Erro desconhecido"}`,
        };
    }
}

export async function updatePlanoEntregas(
    planoId: string,
    formData: FormData
): Promise<PEUFormState> {
    const parsed = planoEntregasSchema.safeParse({
        unidadeId: formData.get("unidadeId"),
        titulo: formData.get("titulo"),
        descricao: formData.get("descricao") || undefined,
        dataInicio: formData.get("dataInicio"),
        dataFim: formData.get("dataFim"),
    });

    if (!parsed.success) {
        return {
            success: false,
            message: "Erro de validação.",
            errors: parsed.error.flatten().fieldErrors,
        };
    }

    try {
        await db
            .update(planoEntregas)
            .set({
                unidadeId: parsed.data.unidadeId,
                titulo: parsed.data.titulo,
                descricao: parsed.data.descricao || null,
                dataInicio: new Date(parsed.data.dataInicio),
                dataFim: new Date(parsed.data.dataFim),
                updatedAt: new Date(),
            })
            .where(eq(planoEntregas.id, planoId));

        revalidatePath("/dashboard/plano-entregas");
        return { success: true, message: "Plano de Entregas atualizado com sucesso!" };
    } catch (error) {
        return {
            success: false,
            message: `Erro ao atualizar: ${error instanceof Error ? error.message : "Erro desconhecido"}`,
        };
    }
}

export async function addEntrega(
    planoId: string,
    titulo: string,
    descricao?: string,
    meta?: string
): Promise<PEUFormState> {
    try {
        if (!titulo || titulo.trim().length < 2) {
            return { success: false, message: "Título da entrega deve ter pelo menos 2 caracteres." };
        }

        await db.insert(entregas).values({
            planoEntregasId: planoId,
            titulo: titulo.trim(),
            descricao: descricao || null,
            meta: meta || null,
        });

        revalidatePath("/dashboard/plano-entregas");
        return { success: true, message: "Entrega adicionada com sucesso!" };
    } catch (error) {
        return {
            success: false,
            message: `Erro ao adicionar entrega: ${error instanceof Error ? error.message : "Erro desconhecido"}`,
        };
    }
}

export async function removeEntrega(entregaId: string): Promise<PEUFormState> {
    try {
        await db.delete(entregas).where(eq(entregas.id, entregaId));
        revalidatePath("/dashboard/plano-entregas");
        return { success: true, message: "Entrega removida." };
    } catch (error) {
        return {
            success: false,
            message: `Erro ao remover: ${error instanceof Error ? error.message : "Erro desconhecido"}`,
        };
    }
}
