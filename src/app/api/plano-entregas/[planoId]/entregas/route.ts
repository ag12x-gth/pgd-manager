import { NextRequest, NextResponse } from "next/server";
import { getEntregasByPlano } from "@/app/dashboard/plano-entregas/actions";

export async function GET(
    _req: NextRequest,
    { params }: { params: Promise<{ planoId: string }> }
) {
    try {
        const { planoId } = await params;
        const data = await getEntregasByPlano(planoId);
        return NextResponse.json(data);
    } catch {
        return NextResponse.json([], { status: 200 });
    }
}
