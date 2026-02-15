"use server";

import { db } from "@/lib/db";
import {
    planoTrabalho,
    participantes,
    planoEntregas,
    entregas,
    unidades,
    users,
    tcr,
} from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
    createPlannerPlan,
    createStandardBuckets,
    createPlannerTask,
} from "@/services/planner.service";

const ptpSchema = z.object({
    participanteId: z.string().uuid("Selecione um participante"),
    planoEntregasId: z.string().uuid("Selecione um Plano de Entregas"),
    percentualDedicacao: z.coerce
        .number()
        .min(1, "Mínimo 1%")
        .max(100, "Máximo 100%"),
    dataInicio: z.string().min(1, "Data de início é obrigatória"),
    dataFim: z.string().min(1, "Data de fim é obrigatória"),
    observacoes: z.string().optional(),
});

export type PTPFormState = {
    success: boolean;
    message: string;
    errors?: Record<string, string[]>;
};

function formatDateBR(d: Date | string | null): string {
    if (!d) return "—";
    const date = typeof d === "string" ? new Date(d) : d;
    return date.toLocaleDateString("pt-BR", { month: "2-digit", year: "numeric" });
}

export async function getPlanosTrabalho() {
    try {
        return await db
            .select({
                id: planoTrabalho.id,
                percentualDedicacao: planoTrabalho.percentualDedicacao,
                dataInicio: planoTrabalho.dataInicio,
                dataFim: planoTrabalho.dataFim,
                status: planoTrabalho.status,
                observacoes: planoTrabalho.observacoes,
                plannerTaskIds: planoTrabalho.plannerTaskIds,
                participanteNome: users.name,
                planoEntregasTitulo: planoEntregas.titulo,
            })
            .from(planoTrabalho)
            .innerJoin(
                participantes,
                eq(planoTrabalho.participanteId, participantes.id)
            )
            .innerJoin(users, eq(participantes.userId, users.id))
            .innerJoin(
                planoEntregas,
                eq(planoTrabalho.planoEntregasId, planoEntregas.id)
            );
    } catch {
        return [];
    }
}

export async function createPlanoTrabalho(
    _prevState: PTPFormState,
    formData: FormData
): Promise<PTPFormState> {
    const parsed = ptpSchema.safeParse({
        participanteId: formData.get("participanteId"),
        planoEntregasId: formData.get("planoEntregasId"),
        percentualDedicacao: formData.get("percentualDedicacao"),
        dataInicio: formData.get("dataInicio"),
        dataFim: formData.get("dataFim"),
        observacoes: formData.get("observacoes") || undefined,
    });

    if (!parsed.success) {
        return {
            success: false,
            message: "Erro de validação.",
            errors: parsed.error.flatten().fieldErrors,
        };
    }

    try {
        // 1. Load PEU data + unidade (for M365 groupId)
        const [peu] = await db
            .select()
            .from(planoEntregas)
            .where(eq(planoEntregas.id, parsed.data.planoEntregasId));

        if (!peu) {
            return { success: false, message: "Plano de Entregas não encontrado." };
        }

        const [unidade] = await db
            .select()
            .from(unidades)
            .where(eq(unidades.id, peu.unidadeId));

        // 2. Load participant info
        const [part] = await db
            .select({
                participanteId: participantes.id,
                userName: users.name,
                userEmail: users.email,
                microsoftUserId: participantes.microsoftUserId,
            })
            .from(participantes)
            .innerJoin(users, eq(participantes.userId, users.id))
            .where(eq(participantes.id, parsed.data.participanteId));

        if (!part) {
            return { success: false, message: "Participante não encontrado." };
        }

        // 3. Load entregas for this PEU
        const entregasList = await db
            .select({ id: entregas.id, titulo: entregas.titulo, meta: entregas.meta })
            .from(entregas)
            .where(eq(entregas.planoEntregasId, peu.id));

        // 4. Create Planner Plan for this participant's PTP
        const groupId = unidade?.m365GroupId || unidade?.id || peu.unidadeId;
        const participantName = part.userName || part.userEmail?.split("@")[0] || "Servidor";
        const peuLabel = peu.titulo || "PTP";
        const planTitle = `${peuLabel} — ${participantName} — ${formatDateBR(parsed.data.dataInicio)} a ${formatDateBR(parsed.data.dataFim)}`;

        console.log(`[createPTP] Criando Planner Plan: "${planTitle}" no grupo ${groupId}`);

        const plan = await createPlannerPlan({
            title: planTitle,
            groupId,
        });

        console.log(`[createPTP] Plan criado: ${plan.id}`);

        // 5. Create standard buckets (9 buckets in the correct board order)
        const buckets = await createStandardBuckets(plan.id);
        const entregasBucketId = buckets["ENTREGAS DISPONÍVEIS"];

        console.log(`[createPTP] ${Object.keys(buckets).length} buckets criados. Entregas bucket: ${entregasBucketId}`);

        // 6. Create 1 task per entrega in "ENTREGAS DISPONÍVEIS" bucket
        const taskIds: string[] = [];
        for (const e of entregasList) {
            const task = await createPlannerTask({
                title: e.titulo,
                planId: plan.id,
                bucketId: entregasBucketId,
                assignedToUserId: part.microsoftUserId || undefined,
                dueDate: peu.dataFim ? peu.dataFim.toISOString() : undefined,
                startDate: peu.dataInicio ? peu.dataInicio.toISOString() : undefined,
            });
            taskIds.push(task.id);
        }

        console.log(`[createPTP] ${taskIds.length} task(s) criada(s): ${taskIds.join(", ")}`);

        // 7. Insert PTP with Planner references
        const [newPtp] = await db.insert(planoTrabalho).values({
            participanteId: parsed.data.participanteId,
            planoEntregasId: parsed.data.planoEntregasId,
            percentualDedicacao: parsed.data.percentualDedicacao,
            dataInicio: new Date(parsed.data.dataInicio),
            dataFim: new Date(parsed.data.dataFim),
            observacoes: parsed.data.observacoes || null,
            plannerPlanId: plan.id,
            plannerTaskIds: taskIds,
        }).returning({ id: planoTrabalho.id });

        // 8. Auto-generate TCR for this PTP
        try {
            await db.insert(tcr).values({
                planoTrabalhoId: newPtp.id,
                participanteId: parsed.data.participanteId,
                modalidade: "PRESENCIAL",
            });
            console.log(`[createPTP] TCR gerado automaticamente para PTP ${newPtp.id}`);
        } catch (tcrError) {
            console.warn(`[createPTP] Não foi possível gerar TCR: ${tcrError}`);
        }

        revalidatePath("/dashboard/plano-trabalho");
        revalidatePath("/dashboard/tcr");
        return { success: true, message: "Plano de Trabalho criado com sucesso! TCR gerado automaticamente." };
    } catch (error) {
        console.error("[createPTP] Erro:", error);
        return {
            success: false,
            message: `Erro ao criar PTP: ${error instanceof Error ? error.message : "Erro desconhecido"}`,
        };
    }
}
