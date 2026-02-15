import { NextResponse } from "next/server";
import { getOrgaos } from "@/app/dashboard/orgaos/actions";

export async function GET() {
    try {
        const data = await getOrgaos();
        return NextResponse.json(data);
    } catch {
        return NextResponse.json([], { status: 200 });
    }
}
