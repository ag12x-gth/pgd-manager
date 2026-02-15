import { NextResponse } from "next/server";
import { getTCRs } from "@/app/dashboard/tcr/actions";

export async function GET() {
    try {
        const tcrs = await getTCRs();
        return NextResponse.json(tcrs);
    } catch {
        return NextResponse.json([], { status: 500 });
    }
}
