"use server";

import { db } from "@/lib/db";
import { unidades, orgaos } from "@/lib/db/schema";
import { eq, isNull, asc } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { syncEstruturaSiorg } from "@/services/siorg.service";

const unidadeSchema = z.object({
    orgaoId: z.string().uuid("Selecione um órgão válido"),
    parentId: z.string().uuid().optional().or(z.literal("")),
    nome: z.string().min(3, "Nome deve ter pelo menos 3 caracteres"),
    sigla: z.string().min(1, "Sigla é obrigatória").max(20),
    codigoSiorg: z.string().optional(),
});

export type UnidadeFormState = {
    success: boolean;
    message: string;
    errors?: Record<string, string[]>;
};

export async function getUnidades() {
    try {
        return await db
            .select({
                id: unidades.id,
                nome: unidades.nome,
                sigla: unidades.sigla,
                orgaoId: unidades.orgaoId,
                parentId: unidades.parentId,
                codigoSiorg: unidades.codigoSiorg,
                nivel: unidades.nivel,
                orgaoNome: orgaos.nome,
                orgaoSigla: orgaos.sigla,
                ativo: unidades.ativo,
            })
            .from(unidades)
            .innerJoin(orgaos, eq(unidades.orgaoId, orgaos.id))
            .where(eq(unidades.ativo, true))
            .orderBy(asc(unidades.nivel), asc(unidades.nome));
    } catch {
        return [];
    }
}

export async function getUnidadesTree(orgaoId?: string) {
    try {
        const query = db
            .select({
                id: unidades.id,
                nome: unidades.nome,
                sigla: unidades.sigla,
                orgaoId: unidades.orgaoId,
                parentId: unidades.parentId,
                codigoSiorg: unidades.codigoSiorg,
                nivel: unidades.nivel,
                orgaoNome: orgaos.nome,
                orgaoSigla: orgaos.sigla,
                ativo: unidades.ativo,
            })
            .from(unidades)
            .innerJoin(orgaos, eq(unidades.orgaoId, orgaos.id))
            .where(eq(unidades.ativo, true))
            .orderBy(asc(unidades.nivel), asc(unidades.nome));

        const flat = orgaoId
            ? await db
                .select({
                    id: unidades.id,
                    nome: unidades.nome,
                    sigla: unidades.sigla,
                    orgaoId: unidades.orgaoId,
                    parentId: unidades.parentId,
                    codigoSiorg: unidades.codigoSiorg,
                    nivel: unidades.nivel,
                    orgaoNome: orgaos.nome,
                    orgaoSigla: orgaos.sigla,
                    ativo: unidades.ativo,
                })
                .from(unidades)
                .innerJoin(orgaos, eq(unidades.orgaoId, orgaos.id))
                .where(eq(unidades.orgaoId, orgaoId))
                .orderBy(asc(unidades.nivel), asc(unidades.nome))
            : await query;

        return flat;
    } catch {
        return [];
    }
}

export async function createUnidade(
    _prevState: UnidadeFormState,
    formData: FormData
): Promise<UnidadeFormState> {
    const parsed = unidadeSchema.safeParse({
        orgaoId: formData.get("orgaoId"),
        parentId: formData.get("parentId") || undefined,
        nome: formData.get("nome"),
        sigla: formData.get("sigla"),
        codigoSiorg: formData.get("codigoSiorg") || undefined,
    });

    if (!parsed.success) {
        return {
            success: false,
            message: "Erro de validação.",
            errors: parsed.error.flatten().fieldErrors,
        };
    }

    try {
        // Calculate nivel based on parent
        let nivel = 1;
        if (parsed.data.parentId) {
            const parent = await db
                .select({ nivel: unidades.nivel })
                .from(unidades)
                .where(eq(unidades.id, parsed.data.parentId))
                .limit(1);
            if (parent.length > 0) {
                nivel = parent[0].nivel + 1;
            }
        }

        await db.insert(unidades).values({
            orgaoId: parsed.data.orgaoId,
            parentId: parsed.data.parentId || null,
            nome: parsed.data.nome,
            sigla: parsed.data.sigla,
            codigoSiorg: parsed.data.codigoSiorg || null,
            nivel,
        });

        revalidatePath("/dashboard/unidades");
        return { success: true, message: "Unidade criada com sucesso!" };
    } catch (error) {
        return {
            success: false,
            message: `Erro ao criar unidade: ${error instanceof Error ? error.message : "Erro desconhecido"}`,
        };
    }
}

export async function syncSiorg(
    codigoSiorg: string,
    orgaoId: string
): Promise<UnidadeFormState> {
    try {
        const result = await syncEstruturaSiorg(codigoSiorg, orgaoId);
        revalidatePath("/dashboard/unidades");
        return {
            success: result.success,
            message: result.message,
        };
    } catch (error) {
        return {
            success: false,
            message: `Erro ao importar SIORG: ${error instanceof Error ? error.message : "Erro desconhecido"}`,
        };
    }
}
