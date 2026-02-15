import { NextResponse } from "next/server";
import { getAvaliacoes } from "@/app/dashboard/avaliacoes/actions";

export async function GET() {
    try {
        const data = await getAvaliacoes();
        return NextResponse.json(data);
    } catch {
        return NextResponse.json([], { status: 200 });
    }
}
