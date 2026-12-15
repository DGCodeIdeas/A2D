import { NextResponse } from "next/server";
import { getServerProviderStatuses } from "@/lib/providers-server";

export async function GET() {
  const providers = getServerProviderStatuses();
  return NextResponse.json({ providers });
}
