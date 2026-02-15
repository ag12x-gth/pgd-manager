import { NextResponse } from "next/server";
import { getPlanosTrabalho } from "@/app/dashboard/plano-trabalho/actions";

export async function GET() {
    try {
        const data = await getPlanosTrabalho();
        return NextResponse.json(data);
    } catch {
        return NextResponse.json([], { status: 200 });
    }
}
