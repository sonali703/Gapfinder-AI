import { NextResponse } from "next/server";
import { getAIStatus } from "@/lib/ai";
import { getStorageBackend } from "@/lib/store";

export async function GET() {
  return NextResponse.json({
    ai: getAIStatus(),
    storage: getStorageBackend(),
  });
}
