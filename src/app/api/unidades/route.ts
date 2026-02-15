import { NextResponse } from "next/server";
import { getUnidades } from "@/app/dashboard/unidades/actions";

export async function GET() {
    try {
        const data = await getUnidades();
        return NextResponse.json(data);
    } catch {
        return NextResponse.json([], { status: 200 });
    }
}
