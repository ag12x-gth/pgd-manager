/**
 * Serviço de Integração com Microsoft Planner (via Graph API)
 *
 * Abstração completa com fallback para modo mock quando
 * credenciais Azure não estão configuradas.
 *
 * Mapeamento PGD → Planner:
 *   - PEU (Plano de Entregas)  → Planner Plan (mestre)
 *   - Entrega individual       → Planner Bucket
 *   - PTP (Plano de Trabalho)  → Planner Plan (individual do participante)
 *   - Atividade do PTP         → Planner Task
 */

export interface PlannerPlan {
    id: string;
    title: string;
    owner: string;
}

export interface PlannerBucket {
    id: string;
    name: string;
    planId: string;
}

export interface PlannerTask {
    id: string;
    title: string;
    planId: string;
    bucketId: string;
    assignedTo?: string;
    percentComplete: number; // 0, 50, 100
}

// =============================================
// CONFIGURAÇÃO
// =============================================

function isMicrosoftConfigured(): boolean {
    return !!(
        process.env.AZURE_AD_CLIENT_ID &&
        process.env.AZURE_AD_CLIENT_SECRET &&
        process.env.AZURE_AD_TENANT_ID
    );
}

/**
 * Obtém instância configurada do Graph Client (DRY)
 */
async function getGraphClient() {
    const { Client } = await import("@microsoft/microsoft-graph-client");
    const { ClientSecretCredential } = await import("@azure/identity");
    const { TokenCredentialAuthenticationProvider } = await import(
        "@microsoft/microsoft-graph-client/authProviders/azureTokenCredentials/index.js"
    );

    const credential = new ClientSecretCredential(
        process.env.AZURE_AD_TENANT_ID!,
        process.env.AZURE_AD_CLIENT_ID!,
        process.env.AZURE_AD_CLIENT_SECRET!
    );

    const authProvider = new TokenCredentialAuthenticationProvider(credential, {
        scopes: ["https://graph.microsoft.com/.default"],
    });

    return Client.initWithMiddleware({ authProvider });
}

// =============================================
// PLANNER PLANS
// =============================================

/**
 * Cria um Planner Plan no Microsoft 365
 * Mapeamento: PEU ou PTP individual → Planner Plan
 *
 * @param groupId - M365 Group ID (container do plan)
 */
export async function createPlannerPlan(params: {
    title: string;
    groupId: string;
}): Promise<PlannerPlan> {
    if (!isMicrosoftConfigured()) {
        console.warn("[PlannerService] Microsoft não configurado. Retornando mock.");
        return {
            id: `mock-plan-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            title: params.title,
            owner: params.groupId,
        };
    }

    const client = await getGraphClient();

    const plan = await client.api("/planner/plans").post({
        container: {
            containerId: params.groupId,
            type: "group",
        },
        title: params.title,
    });

    return {
        id: plan.id,
        title: plan.title,
        owner: plan.owner,
    };
}

/**
 * Remove um Planner Plan (rollback)
 */
export async function deletePlannerPlan(planId: string): Promise<void> {
    if (!isMicrosoftConfigured()) {
        console.warn(`[PlannerService] Mock: deletePlannerPlan(${planId})`);
        return;
    }

    const client = await getGraphClient();

    // Need ETag for deletion
    const plan = await client.api(`/planner/plans/${planId}`).get();
    await client
        .api(`/planner/plans/${planId}`)
        .header("If-Match", plan["@odata.etag"])
        .delete();
}

// =============================================
// STANDARD BUCKET STRUCTURE
// =============================================

/**
 * Buckets padrão para todos os Planner Plans de PTP.
 * Ordem exata de exibição no board (da esquerda para a direita).
 */
export const STANDARD_BUCKETS = [
    "ENTREGAS DISPONÍVEIS",
    "ACORDOS DE TRABALHO",
    "0. APROVAÇÃO PLANO DE TRABALHO",
    "1. DEMANDAS AD HOC",
    "2. EM EXECUÇÃO",
    "3. EM AVALIAÇÃO",
    "4. CONCLUÍDO",
    "5. SUSPENSO",
    "9. CANCELADO",
] as const;

/**
 * Cria todos os buckets padrão num Planner Plan e retorna
 * mapa { nomeDoBucket → bucketId }.
 *
 * Usa orderHint encadeado: cada bucket recebe o orderHint
 * retornado pelo anterior como prefixo, garantindo a ordem
 * exata no board do Planner.
 */
export async function createStandardBuckets(
    planId: string
): Promise<Record<string, string>> {
    const bucketMap: Record<string, string> = {};
    let lastOrderHint = " !";

    for (const name of STANDARD_BUCKETS) {
        const bucket = await createPlannerBucket({
            name,
            planId,
            orderHint: lastOrderHint,
        });
        bucketMap[name] = bucket.id;
        // O Planner retorna o orderHint canônico; usamos como
        // referência para posicionar o próximo bucket DEPOIS deste.
        lastOrderHint = ` ${bucket.orderHint}!`;
    }

    return bucketMap;
}

// =============================================
// BUCKETS
// =============================================

/**
 * Cria um Bucket no Planner.
 * @param orderHint — string de ordenação (ex: " !"); se omitido, o Planner escolhe automaticamente.
 */
export async function createPlannerBucket(params: {
    name: string;
    planId: string;
    orderHint?: string;
}): Promise<PlannerBucket & { orderHint: string }> {
    if (!isMicrosoftConfigured()) {
        return {
            id: `mock-bucket-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            name: params.name,
            planId: params.planId,
            orderHint: " !",
        };
    }

    const client = await getGraphClient();

    const bucket = await client.api("/planner/buckets").post({
        name: params.name,
        planId: params.planId,
        ...(params.orderHint ? { orderHint: params.orderHint } : {}),
    });

    return {
        id: bucket.id,
        name: bucket.name,
        planId: bucket.planId,
        orderHint: bucket.orderHint || " !",
    };
}

// =============================================
// TASKS
// =============================================

/**
 * Cria uma Task no Planner
 * Mapeamento: Entrega → Task assignada ao participante
 */
export async function createPlannerTask(params: {
    title: string;
    planId: string;
    bucketId: string;
    assignedToUserId?: string;
    dueDate?: string; // ISO date
    startDate?: string; // ISO date
}): Promise<PlannerTask> {
    if (!isMicrosoftConfigured()) {
        return {
            id: `mock-task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            title: params.title,
            planId: params.planId,
            bucketId: params.bucketId,
            assignedTo: params.assignedToUserId,
            percentComplete: 0,
        };
    }

    const client = await getGraphClient();

    const assignments: Record<string, { "@odata.type": string; orderHint: string }> = {};
    if (params.assignedToUserId) {
        assignments[params.assignedToUserId] = {
            "@odata.type": "#microsoft.graph.plannerAssignment",
            orderHint: " !",
        };
    }

    const task = await client.api("/planner/tasks").post({
        planId: params.planId,
        bucketId: params.bucketId,
        title: params.title,
        assignments,
        ...(params.dueDate ? { dueDateTime: params.dueDate } : {}),
        ...(params.startDate ? { startDateTime: params.startDate } : {}),
    });

    return {
        id: task.id,
        title: task.title,
        planId: task.planId,
        bucketId: task.bucketId,
        assignedTo: params.assignedToUserId,
        percentComplete: task.percentComplete || 0,
    };
}

/**
 * Busca tasks de um Planner Plan
 */
export async function getPlannerTasks(planId: string): Promise<PlannerTask[]> {
    if (!isMicrosoftConfigured()) {
        return [
            {
                id: "mock-1",
                title: "Tarefa exemplo (mock)",
                planId,
                bucketId: "mock-bucket-1",
                percentComplete: 50,
            },
        ];
    }

    const client = await getGraphClient();

    const response = await client.api(`/planner/plans/${planId}/tasks`).get();

    return (response.value || []).map((t: Record<string, unknown>) => ({
        id: t.id as string,
        title: t.title as string,
        planId: t.planId as string,
        bucketId: t.bucketId as string,
        percentComplete: (t.percentComplete as number) || 0,
    }));
}

/**
 * Cria vários Planner Plans + Tasks em batch para um PEU inteiro.
 * Retorna array de resultados por participante.
 */
export async function createBatchPlannerPlansForTeam(params: {
    peuTitulo: string;
    groupId: string;
    participantes: Array<{
        nome: string;
        microsoftUserId?: string | null;
    }>;
    entregas: Array<{
        titulo: string;
        meta?: string | null;
    }>;
}): Promise<Array<{
    plannerPlanId: string;
    plannerTaskIds: string[];
}>> {
    const results: Array<{ plannerPlanId: string; plannerTaskIds: string[] }> = [];

    for (const participante of params.participantes) {
        // 1. Create a Planner Plan for this participant
        const plan = await createPlannerPlan({
            title: `PTP — ${participante.nome} — ${params.peuTitulo}`,
            groupId: params.groupId,
        });

        // 2. Create a default bucket for the entregas
        const bucket = await createPlannerBucket({
            name: "Entregas",
            planId: plan.id,
        });

        // 3. Create a task for each entrega
        const taskIds: string[] = [];
        for (const entrega of params.entregas) {
            const task = await createPlannerTask({
                title: entrega.titulo,
                planId: plan.id,
                bucketId: bucket.id,
                assignedToUserId: participante.microsoftUserId || undefined,
            });
            taskIds.push(task.id);
        }

        results.push({
            plannerPlanId: plan.id,
            plannerTaskIds: taskIds,
        });
    }

    return results;
}
