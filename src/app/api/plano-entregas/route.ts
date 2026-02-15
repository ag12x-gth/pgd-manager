import { NextResponse } from "next/server";
import { getPlanosEntregas } from "@/app/dashboard/plano-entregas/actions";

export async function GET() {
    try {
        const data = await getPlanosEntregas();
        return NextResponse.json(data);
    } catch {
        return NextResponse.json([], { status: 200 });
    }
}
