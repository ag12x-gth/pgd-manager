"use server";

import { db } from "@/lib/db";
import {
    tcr,
    planoTrabalho,
    participantes,
    planoEntregas,
    entregas,
    unidades,
    users,
} from "@/lib/db/schema";
import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import {
    createPlannerPlan,
    createStandardBuckets,
    createPlannerTask,
} from "@/services/planner.service";

/** Formata Date para dd/mm/yyyy */
function formatDateBR(d: Date | null | undefined): string {
    if (!d) return "—";
    return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export type TCRItem = {
    id: string;
    participanteNome: string | null;
    planoTrabalhoId: string;
    peuTitulo: string;
    modalidade: string;
    aceito: boolean;
    dataAceite: string | null;
    termoTexto: string | null;
    createdAt: string;
};

export async function getTCRs(): Promise<TCRItem[]> {
    try {
        const results = await db
            .select({
                id: tcr.id,
                participanteId: tcr.participanteId,
                participanteNome: sql<string>`COALESCE(${users.name}, ${users.email}, 'Servidor')`,
                planoTrabalhoId: tcr.planoTrabalhoId,
                peuTitulo: planoEntregas.titulo,
                modalidade: tcr.modalidade,
                aceito: tcr.aceito,
                dataAceite: tcr.dataAceite,
                termoTexto: tcr.termoTexto,
                createdAt: tcr.createdAt,
            })
            .from(tcr)
            .innerJoin(participantes, eq(tcr.participanteId, participantes.id))
            .innerJoin(users, eq(participantes.userId, users.id))
            .innerJoin(planoTrabalho, eq(tcr.planoTrabalhoId, planoTrabalho.id))
            .innerJoin(planoEntregas, eq(planoTrabalho.planoEntregasId, planoEntregas.id));

        return results.map((r) => ({
            ...r,
            dataAceite: r.dataAceite ? r.dataAceite.toISOString() : null,
            createdAt: r.createdAt.toISOString(),
        }));
    } catch {
        return [];
    }
}

export type AcceptTCRResult = {
    success: boolean;
    message: string;
};

/**
 * Aceita o TCR e dispara a criação do Planner kanban.
 *
 * Fluxo:
 *   1. Marca TCR como aceito
 *   2. Busca PTP → PEU → Unidade → Entregas
 *   3. Cria Planner Plan + Bucket "Entregas" + 1 Task por entrega
 *   4. Atualiza PTP com plannerPlanId/plannerTaskIds + status ATIVO
 */
export async function acceptTCR(tcrId: string): Promise<AcceptTCRResult> {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return { success: false, message: "Sessão não encontrada." };
        }

        // 1. Buscar e validar TCR
        const [existing] = await db
            .select()
            .from(tcr)
            .where(eq(tcr.id, tcrId));

        if (!existing) {
            return { success: false, message: "TCR não encontrado." };
        }

        if (existing.aceito) {
            return { success: false, message: "TCR já foi aceito anteriormente." };
        }

        // 2. Buscar PTP → PEU → Unidade → Entregas (ANTES de modificar qualquer coisa)
        const [ptp] = await db
            .select()
            .from(planoTrabalho)
            .where(eq(planoTrabalho.id, existing.planoTrabalhoId));

        const [peu] = await db
            .select()
            .from(planoEntregas)
            .where(eq(planoEntregas.id, ptp.planoEntregasId));

        const [unidade] = await db
            .select()
            .from(unidades)
            .where(eq(unidades.id, peu.unidadeId));

        const entregasList = await db
            .select({ id: entregas.id, titulo: entregas.titulo, meta: entregas.meta, descricao: entregas.descricao })
            .from(entregas)
            .where(eq(entregas.planoEntregasId, peu.id));

        // Buscar nome do participante
        const [part] = await db
            .select({
                participanteId: participantes.id,
                userName: users.name,
                userEmail: users.email,
                microsoftUserId: participantes.microsoftUserId,
            })
            .from(participantes)
            .innerJoin(users, eq(participantes.userId, users.id))
            .where(eq(participantes.id, existing.participanteId));

        // 3. Proteção contra dupla execução
        if (ptp.plannerPlanId) {
            // Planner já existe — apenas aceitar TCR e ativar PTP
            await db.update(tcr).set({ aceito: true, dataAceite: new Date() }).where(eq(tcr.id, tcrId));
            await db.update(planoTrabalho).set({ status: "ATIVO" }).where(eq(planoTrabalho.id, ptp.id));
            revalidatePath("/dashboard/tcr");
            revalidatePath("/dashboard/plano-trabalho");
            return { success: true, message: "TCR aceito. Planner já existia — PTP ativado." };
        }

        // 4. Criar Planner Plan + Bucket + Tasks (1 task = 1 entrega do PEU)
        //    ⚠️ Isso é feito ANTES de marcar o TCR como aceito,
        //    para não deixar o TCR aceito sem Planner em caso de erro.
        const groupId = unidade.m365GroupId || unidade.id;
        const participantName = part.userName || part.userEmail?.split("@")[0] || "Servidor";
        const planTitle = `${participantName} — ${formatDateBR(peu.dataInicio)} a ${formatDateBR(peu.dataFim)}`;

        console.log(`[acceptTCR] Criando Planner Plan: "${planTitle}" no grupo ${groupId}`);

        const plan = await createPlannerPlan({
            title: planTitle,
            groupId,
        });

        console.log(`[acceptTCR] Plan criado: ${plan.id}`);

        // Cria os 9 buckets padrão (mesma estrutura do board de referência)
        const buckets = await createStandardBuckets(plan.id);
        const entregasBucketId = buckets["ENTREGAS DISPONÍVEIS"];

        console.log(`[acceptTCR] ${Object.keys(buckets).length} buckets criados. Entregas bucket: ${entregasBucketId}`);

        // Cria 1 task por entrega dentro do bucket "ENTREGAS DISPONÍVEIS"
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

        console.log(`[acceptTCR] ${taskIds.length} task(s) criada(s): ${taskIds.join(", ")}`);

        // 5. TUDO OK — Agora sim, marcar TCR como aceito + atualizar PTP
        await db
            .update(tcr)
            .set({
                aceito: true,
                dataAceite: new Date(),
            })
            .where(eq(tcr.id, tcrId));

        await db
            .update(planoTrabalho)
            .set({
                status: "ATIVO",
                plannerPlanId: plan.id,
                plannerTaskIds: taskIds,
            })
            .where(eq(planoTrabalho.id, ptp.id));

        // Atualizar status do PEU para ATIVO
        await db
            .update(planoEntregas)
            .set({ status: "ATIVO" })
            .where(eq(planoEntregas.id, peu.id));

        revalidatePath("/dashboard/tcr");
        revalidatePath("/dashboard/plano-trabalho");
        revalidatePath("/dashboard/plano-entregas");

        return {
            success: true,
            message: `TCR aceito com sucesso! Plano de Trabalho ativado. Kanban criado com ${taskIds.length} task(s).`,
        };
    } catch (error) {
        const errMsg = error instanceof Error ? error.message : "Erro desconhecido";
        const errStack = error instanceof Error ? error.stack : String(error);
        console.error("[acceptTCR] Error:", errMsg);
        console.error("[acceptTCR] Stack:", errStack);
        return {
            success: false,
            message: `Erro ao aceitar TCR: ${errMsg}`,
        };
    }
}
