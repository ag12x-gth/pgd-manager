/**
 * Serviço de Vedações PGD
 *
 * Implementa as regras de restrição da IN 24/2023:
 * - Art. 10 §2º: Estágio probatório (1 ano sem teletrabalho)
 * - Art. 10 §3º: Movimentação (6 meses presencial obrigatório)
 * - Art. 12: Teletrabalho no exterior (limite de 2%)
 * - IN 52/2023, Art. 18: Vedação de banco de horas
 */

import { differenceInMonths } from "date-fns";

export interface VedacaoResult {
    permitido: boolean;
    motivo?: string;
    artigo?: string;
}

/**
 * Valida se o participante pode aderir à modalidade de teletrabalho solicitada.
 */
export function validarModalidade(params: {
    modalidadeSolicitada: "PRESENCIAL" | "TELETRABALHO_PARCIAL" | "TELETRABALHO_INTEGRAL";
    tipoVinculo: string;
    dataIngressoOrgao: Date;
    dataInicioEstagioProbatorio: Date | null;
    teletrabalhoExterior: boolean;
    totalParticipantesPgd: number;
    totalParticipantesExterior: number;
}): VedacaoResult {
    const {
        modalidadeSolicitada,
        dataIngressoOrgao,
        dataInicioEstagioProbatorio,
        teletrabalhoExterior,
        totalParticipantesPgd,
        totalParticipantesExterior,
    } = params;

    const hoje = new Date();

    // Presencial é sempre permitido (dispensa de ponto, sem vedações)
    if (modalidadeSolicitada === "PRESENCIAL") {
        return { permitido: true };
    }

    // ===============================================
    // VEDAÇÃO 1: Estágio Probatório (Art. 10, §2º IN 24/2023)
    // Primeiro ano: NÃO pode teletrabalho
    // ===============================================
    if (dataInicioEstagioProbatorio) {
        const mesesDesdeInicioProbatorio = differenceInMonths(hoje, dataInicioEstagioProbatorio);
        if (mesesDesdeInicioProbatorio < 12) {
            return {
                permitido: false,
                motivo: `Servidor em estágio probatório há ${mesesDesdeInicioProbatorio} meses. Teletrabalho só é permitido após 12 meses de exercício. Pode aderir ao PGD Presencial.`,
                artigo: "Art. 10, §2º, IN 24/2023",
            };
        }
    }

    // ===============================================
    // VEDAÇÃO 2: Movimentação entre Órgãos (Art. 10, §3º IN 24/2023)
    // 6 meses presencial obrigatório no novo órgão
    // ===============================================
    const mesesNoOrgao = differenceInMonths(hoje, dataIngressoOrgao);
    if (mesesNoOrgao < 6) {
        return {
            permitido: false,
            motivo: `Servidor com ${mesesNoOrgao} meses no órgão atual. É necessário completar 6 meses de trabalho presencial antes de solicitar teletrabalho.`,
            artigo: "Art. 10, §3º, IN 24/2023",
        };
    }

    // ===============================================
    // VEDAÇÃO 3: Teletrabalho no Exterior (Art. 12, IN 24/2023)
    // Limite de 2% do total de participantes do PGD
    // ===============================================
    if (teletrabalhoExterior) {
        const limiteExterior = Math.max(1, Math.floor(totalParticipantesPgd * 0.02));
        if (totalParticipantesExterior >= limiteExterior) {
            return {
                permitido: false,
                motivo: `Limite de teletrabalho no exterior atingido. Máximo: ${limiteExterior} participantes (2% de ${totalParticipantesPgd}). Atual: ${totalParticipantesExterior}.`,
                artigo: "Art. 12, IN 24/2023",
            };
        }
    }

    return { permitido: true };
}

/**
 * Verifica se banco de horas é permitido (SEMPRE NÃO no PGD).
 * IN 52/2023, Art. 18
 */
export function validarBancoHoras(): VedacaoResult {
    return {
        permitido: false,
        motivo: "A adesão ao banco de horas é VEDADA para participantes do PGD. O controle é exclusivamente por entregas.",
        artigo: "Art. 18, IN 52/2023",
    };
}
