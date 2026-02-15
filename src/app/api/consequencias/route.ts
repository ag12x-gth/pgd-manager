import { NextResponse } from "next/server";
import { getConsequencias } from "@/app/dashboard/consequencias/actions";

export async function GET() {
    try {
        const data = await getConsequencias();
        return NextResponse.json(data);
    } catch {
        return NextResponse.json([], { status: 200 });
    }
}
