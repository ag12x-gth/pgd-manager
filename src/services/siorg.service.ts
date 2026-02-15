"use server";

import { db } from "@/lib/db";
import { unidades, orgaos } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

// =============================================
// SIORG API Types
// =============================================

interface SiorgUnidade {
    codigoUnidade: string; // URL with ID at the end
    codigoUnidadePai: string | null;
    nome: string;
    sigla: string;
    codigoTipoUnidade: string;
}

interface SiorgSearchResult {
    id: number;
    nome: string;
    sigla: string;
    codigo: number;
}

interface SiorgTreeNode {
    id: number;
    nome: string;
    sigla: string;
    codigo: number;
    filhos?: SiorgTreeNode[];
}

// =============================================
// SIORG API Client
// =============================================

const DADOS_GOV_BASE = "https://estruturaorganizacional.dados.gov.br";
const SIORG_CIDADAO_BASE = "https://siorg.gov.br/siorg-cidadao-webapp/api";

/**
 * Extract numeric SIORG code from full URL
 * e.g. "https://estruturaorganizacional.dados.gov.br/id/unidade-organizacional/37003" → "37003"
 */
function extractSiorgCode(url: string): string {
    const parts = url.split("/");
    return parts[parts.length - 1];
}

/**
 * Fetch a single unit's data from SIORG dados.gov.br API
 */
export async function fetchUnidadeSiorg(codigo: string): Promise<SiorgUnidade | null> {
    try {
        const res = await fetch(
            `${DADOS_GOV_BASE}/doc/unidade-organizacional/${codigo}.json`,
            { next: { revalidate: 3600 } } // cache 1h
        );
        if (!res.ok) return null;
        const data = await res.json();
        return data.unidade || null;
    } catch (error) {
        console.error(`[SIORG] Error fetching unit ${codigo}:`, error);
        return null;
    }
}

/**
 * Search for a unit by code using SIORG Cidadão API
 * Returns the internal ID needed for tree endpoints
 */
export async function searchSiorgByCodigo(codigo: string): Promise<SiorgSearchResult | null> {
    try {
        const res = await fetch(
            `${SIORG_CIDADAO_BASE}/arvore/buscar-codigo-texto?origem=VIVA&idRaiz=1&termo=${codigo}`
        );
        if (!res.ok) return null;
        const data = await res.json();
        // Response is typically an array of results
        if (Array.isArray(data) && data.length > 0) {
            return data[0];
        }
        // Or it might be a single object
        if (data?.id) return data;
        return null;
    } catch (error) {
        console.error(`[SIORG] Error searching code ${codigo}:`, error);
        return null;
    }
}

/**
 * Fetch the tree branch with children for a given internal ID
 */
export async function fetchTreeWithChildren(internalId: number): Promise<SiorgTreeNode | null> {
    try {
        const res = await fetch(
            `${SIORG_CIDADAO_BASE}/arvore/galho-com-filhos?origem=VIVA&idRaiz=1&idFolha=${internalId}`
        );
        if (!res.ok) return null;
        return await res.json();
    } catch (error) {
        console.error(`[SIORG] Error fetching tree for ${internalId}:`, error);
        return null;
    }
}

// =============================================
// Sync Logic
// =============================================

interface SyncResult {
    success: boolean;
    message: string;
    imported: number;
}

/**
 * Recursively import units from SIORG into the database.
 * Uses dados.gov.br API (more reliable) with recursive parent traversal.
 */
export async function syncEstruturaSiorg(
    codigoRaiz: string,
    orgaoId: string,
    maxDepth: number = 5
): Promise<SyncResult> {
    let imported = 0;

    // First verify that the orgao exists
    const orgao = await db
        .select({ id: orgaos.id })
        .from(orgaos)
        .where(eq(orgaos.id, orgaoId))
        .limit(1);

    if (orgao.length === 0) {
        return { success: false, message: "Órgão não encontrado.", imported: 0 };
    }

    try {
        // Step 1: Fetch the root unit from SIORG
        const rootUnit = await fetchUnidadeSiorg(codigoRaiz);
        if (!rootUnit) {
            return { success: false, message: `Unidade SIORG ${codigoRaiz} não encontrada.`, imported: 0 };
        }

        // Step 2: Search for internal ID to get children
        const searchResult = await searchSiorgByCodigo(codigoRaiz);

        // Step 3: Insert root unit
        const rootCode = extractSiorgCode(rootUnit.codigoUnidade);
        const rootInserted = await upsertUnidade({
            orgaoId,
            parentId: null,
            codigoSiorg: rootCode,
            nivel: 1,
            nome: rootUnit.nome,
            sigla: rootUnit.sigla,
        });
        imported++;

        // Step 4: If we found the internal ID, fetch children recursively
        if (searchResult) {
            const tree = await fetchTreeWithChildren(searchResult.id);
            if (tree) {
                imported += await importChildren(tree, orgaoId, rootInserted, 2, maxDepth);
            }
        }

        return {
            success: true,
            message: `Importadas ${imported} unidades da estrutura SIORG (${rootUnit.sigla}).`,
            imported,
        };
    } catch (error) {
        return {
            success: false,
            message: `Erro ao sincronizar: ${error instanceof Error ? error.message : "Erro desconhecido"}`,
            imported,
        };
    }
}

/**
 * Recursively import children from the SIORG tree
 */
async function importChildren(
    node: SiorgTreeNode,
    orgaoId: string,
    parentDbId: string,
    currentLevel: number,
    maxDepth: number
): Promise<number> {
    if (currentLevel > maxDepth || !node.filhos || node.filhos.length === 0) {
        return 0;
    }

    let count = 0;

    for (const child of node.filhos) {
        const childId = await upsertUnidade({
            orgaoId,
            parentId: parentDbId,
            codigoSiorg: String(child.codigo),
            nivel: currentLevel,
            nome: child.nome,
            sigla: child.sigla,
        });
        count++;

        // Fetch deeper children if needed
        if (currentLevel < maxDepth && child.filhos && child.filhos.length > 0) {
            count += await importChildren(child, orgaoId, childId, currentLevel + 1, maxDepth);
        } else if (currentLevel < maxDepth) {
            // Try fetching children from API
            try {
                const childTree = await fetchTreeWithChildren(child.id);
                if (childTree && childTree.filhos && childTree.filhos.length > 0) {
                    count += await importChildren(childTree, orgaoId, childId, currentLevel + 1, maxDepth);
                }
            } catch {
                // Skip if fetch fails
            }
        }
    }

    return count;
}

/**
 * Insert or update a unit by codigoSiorg
 */
async function upsertUnidade(data: {
    orgaoId: string;
    parentId: string | null;
    codigoSiorg: string;
    nivel: number;
    nome: string;
    sigla: string;
}): Promise<string> {
    // Check if unit already exists by codigoSiorg
    const existing = await db
        .select({ id: unidades.id })
        .from(unidades)
        .where(eq(unidades.codigoSiorg, data.codigoSiorg))
        .limit(1);

    if (existing.length > 0) {
        // Update existing unit
        await db
            .update(unidades)
            .set({
                nome: data.nome,
                sigla: data.sigla,
                parentId: data.parentId,
                nivel: data.nivel,
                updatedAt: new Date(),
            })
            .where(eq(unidades.id, existing[0].id));
        return existing[0].id;
    }

    // Insert new unit
    const result = await db
        .insert(unidades)
        .values({
            orgaoId: data.orgaoId,
            parentId: data.parentId,
            codigoSiorg: data.codigoSiorg,
            nivel: data.nivel,
            nome: data.nome,
            sigla: data.sigla,
        })
        .returning({ id: unidades.id });

    return result[0].id;
}
