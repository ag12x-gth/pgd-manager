"use server";

import { db } from "@/lib/db";
import {
    planoEntregas,
    entregas,
    participantes,
    planoTrabalho,
    tcr,
    unidades,
    users,
} from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export type GeneratePTPsResult = {
    success: boolean;
    message: string;
    ptpsGerados?: number;
    tcrsGerados?: number;
};

/**
 * Gera Planos de Trabalho (PTPs) para todos os participantes da unidade
 * vinculada a um Plano de Entregas (PEU).
 *
 * Fluxo:
 *   1. Busca PEU + Unidade + Entregas
 *   2. Busca participantes ativos da unidade
 *   3. Para cada participante:
 *      - Cria 1 Planner Plan individual no Hub pessoal
 *      - Converte cada entrega do PEU em uma Task no Planner
 *      - Insere registro plano_trabalho no banco
 *      - Gera TCR automaticamente
 */
export async function generatePTPsForTeam(
    planoEntregasId: string
): Promise<GeneratePTPsResult> {
    try {
        // 1. Buscar o PEU
        const [peu] = await db
            .select({
                id: planoEntregas.id,
                titulo: planoEntregas.titulo,
                unidadeId: planoEntregas.unidadeId,
                dataInicio: planoEntregas.dataInicio,
                dataFim: planoEntregas.dataFim,
                status: planoEntregas.status,
                plannerPlanId: planoEntregas.plannerPlanId,
            })
            .from(planoEntregas)
            .where(eq(planoEntregas.id, planoEntregasId));

        if (!peu) {
            return { success: false, message: "Plano de Entregas não encontrado." };
        }

        if (peu.status !== "ATIVO" && peu.status !== "RASCUNHO") {
            return {
                success: false,
                message: `PEU com status "${peu.status}" não permite gerar PTPs.`,
            };
        }

        // 2. Buscar unidade e m365GroupId
        const [unidade] = await db
            .select({
                id: unidades.id,
                nome: unidades.nome,
                sigla: unidades.sigla,
                m365GroupId: unidades.m365GroupId,
            })
            .from(unidades)
            .where(eq(unidades.id, peu.unidadeId));

        if (!unidade) {
            return { success: false, message: "Unidade não encontrada." };
        }

        // 3. Buscar participantes ativos da unidade
        const participantesList = await db
            .select({
                id: participantes.id,
                userId: participantes.userId,
                microsoftUserId: participantes.microsoftUserId,
                modalidadePgd: participantes.modalidadePgd,
                userName: users.name,
            })
            .from(participantes)
            .innerJoin(users, eq(participantes.userId, users.id))
            .where(eq(participantes.unidadeId, unidade.id));

        const ativos = participantesList.filter(() => true); // All are active for now

        if (ativos.length === 0) {
            return {
                success: false,
                message: "Nenhum participante ativo encontrado na unidade.",
            };
        }

        // 4. Verificar se já existem PTPs para este PEU
        const existingPTPs = await db
            .select({ id: planoTrabalho.id, participanteId: planoTrabalho.participanteId })
            .from(planoTrabalho)
            .where(eq(planoTrabalho.planoEntregasId, planoEntregasId));

        const participantesComPTP = new Set(existingPTPs.map((p) => p.participanteId));
        const participantesSemPTP = ativos.filter(
            (p) => !participantesComPTP.has(p.id)
        );

        if (participantesSemPTP.length === 0) {
            return {
                success: false,
                message: "Todos os participantes já possuem PTP para este PEU.",
            };
        }

        // 5. Buscar entregas do PEU (para validação — entregas serão usadas no aceite do TCR)
        const entregasList = await db
            .select({
                id: entregas.id,
                titulo: entregas.titulo,
                meta: entregas.meta,
            })
            .from(entregas)
            .where(eq(entregas.planoEntregasId, planoEntregasId));

        // 6. Inserir PTPs e TCRs no banco (SEM Planner — será criado no aceite do TCR)
        let ptpsGerados = 0;
        let tcrsGerados = 0;

        for (let i = 0; i < participantesSemPTP.length; i++) {
            const participante = participantesSemPTP[i];

            // Insert PTP (sem Planner IDs — serão preenchidos no aceite do TCR)
            const [novoPTP] = await db
                .insert(planoTrabalho)
                .values({
                    participanteId: participante.id,
                    planoEntregasId: planoEntregasId,
                    percentualDedicacao: 100,
                    dataInicio: peu.dataInicio,
                    dataFim: peu.dataFim,
                    status: "RASCUNHO",
                    plannerPlanId: null,
                    plannerTaskIds: [],
                })
                .returning();

            ptpsGerados++;

            // Insert TCR
            const termoTexto = buildTCRText({
                participanteNome: participante.userName || "Servidor",
                unidadeNome: unidade.nome,
                peuTitulo: peu.titulo,
                modalidade: participante.modalidadePgd,
            });

            await db.insert(tcr).values({
                participanteId: participante.id,
                planoTrabalhoId: novoPTP.id,
                modalidade: participante.modalidadePgd,
                aceito: false,
                termoTexto,
            });

            tcrsGerados++;
        }

        revalidatePath("/dashboard/plano-entregas");
        revalidatePath("/dashboard/plano-trabalho");
        revalidatePath("/dashboard/tcr");

        return {
            success: true,
            message: `${ptpsGerados} Plano(s) de Trabalho gerado(s) com sucesso! ${tcrsGerados} TCR(s) criado(s).`,
            ptpsGerados,
            tcrsGerados,
        };
    } catch (error) {
        console.error("[generatePTPsForTeam] Error:", error);
        return {
            success: false,
            message: `Erro ao gerar PTPs: ${error instanceof Error ? error.message : "Erro desconhecido"}`,
        };
    }
}

/**
 * Gera o texto do Termo de Ciência e Responsabilidade (TCR)
 * conforme Art. 11, IN 24/2023
 */
function buildTCRText(params: {
    participanteNome: string;
    unidadeNome: string;
    peuTitulo: string;
    modalidade: string;
}): string {
    const modalidadeLabel: Record<string, string> = {
        PRESENCIAL: "Presencial",
        TELETRABALHO_PARCIAL: "Teletrabalho Parcial",
        TELETRABALHO_INTEGRAL: "Teletrabalho Integral",
    };

    return `TERMO DE CIÊNCIA E RESPONSABILIDADE (TCR)
Art. 11, Instrução Normativa Conjunta SEGES-SGPRT/MGI nº 24/2023

Participante: ${params.participanteNome}
Unidade: ${params.unidadeNome}
Plano de Entregas: ${params.peuTitulo}
Modalidade: ${modalidadeLabel[params.modalidade] || params.modalidade}

DECLARAÇÃO:

Eu, ${params.participanteNome}, declaro estar ciente das seguintes condições:

I - Das atribuições e responsabilidades individuais inerentes ao Plano de Trabalho do Participante;

II - Da meta de desempenho a ser alcançada e do prazo estipulado para o cumprimento das entregas acordadas;

III - Das normas que regem o Programa de Gestão e Desempenho, conforme Decreto nº 11.072/2022 e Instrução Normativa Conjunta SEGES-SGPRT/MGI nº 24/2023;

IV - Que poderei ser submetido(a) às consequências previstas na Instrução Normativa Conjunta SEGES-SGPRT/MGI nº 52/2023, em caso de descumprimento do plano de trabalho;

V - Que devo zelar pela segurança das informações acessadas remotamente, quando aplicável;

VI - Que devo observar as disposições constantes da Lei Geral de Proteção de Dados Pessoais (Lei nº 13.709/2018).

Data de geração: ${new Date().toLocaleDateString("pt-BR")}
Status: Pendente de aceite`;
}
