import { NextResponse } from "next/server";
import { getParticipantes } from "@/app/dashboard/participantes/actions";

export async function GET() {
    try {
        const data = await getParticipantes();
        return NextResponse.json(data);
    } catch {
        return NextResponse.json([], { status: 200 });
    }
}
