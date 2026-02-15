import { NextRequest, NextResponse } from "next/server";
import { syncEstruturaSiorg } from "@/services/siorg.service";

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { codigoSiorg, orgaoId, maxDepth } = body;

        if (!codigoSiorg || !orgaoId) {
            return NextResponse.json(
                { success: false, message: "codigoSiorg e orgaoId são obrigatórios." },
                { status: 400 }
            );
        }

        const result = await syncEstruturaSiorg(
            String(codigoSiorg),
            orgaoId,
            maxDepth || 5
        );

        return NextResponse.json(result, {
            status: result.success ? 200 : 400,
        });
    } catch (error) {
        return NextResponse.json(
            {
                success: false,
                message: `Erro interno: ${error instanceof Error ? error.message : "Erro desconhecido"}`,
            },
            { status: 500 }
        );
    }
}
