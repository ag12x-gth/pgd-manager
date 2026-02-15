"use server";

import { db } from "@/lib/db";
import { orgaos } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const orgaoSchema = z.object({
    nome: z.string().min(3, "Nome deve ter pelo menos 3 caracteres"),
    sigla: z.string().min(1, "Sigla é obrigatória").max(20),
    codigoSiorg: z.string().optional(),
});

export type OrgaoFormState = {
    success: boolean;
    message: string;
    errors?: Record<string, string[]>;
};

export async function getOrgaos() {
    try {
        return await db.select().from(orgaos).where(eq(orgaos.ativo, true));
    } catch {
        return [];
    }
}

export async function createOrgao(
    _prevState: OrgaoFormState,
    formData: FormData
): Promise<OrgaoFormState> {
    const parsed = orgaoSchema.safeParse({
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
        await db.insert(orgaos).values({
            nome: parsed.data.nome,
            sigla: parsed.data.sigla,
            codigoSiorg: parsed.data.codigoSiorg || null,
        });

        revalidatePath("/dashboard/orgaos");
        return { success: true, message: "Órgão criado com sucesso!" };
    } catch (error) {
        return {
            success: false,
            message: `Erro ao criar órgão: ${error instanceof Error ? error.message : "Erro desconhecido"}`,
        };
    }
}

export async function deleteOrgao(id: string): Promise<OrgaoFormState> {
    try {
        await db.update(orgaos).set({ ativo: false }).where(eq(orgaos.id, id));
        revalidatePath("/dashboard/orgaos");
        return { success: true, message: "Órgão desativado." };
    } catch (error) {
        return {
            success: false,
            message: `Erro ao desativar órgão: ${error instanceof Error ? error.message : "Erro desconhecido"}`,
        };
    }
}
