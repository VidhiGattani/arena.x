import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";
import { api } from "@/lib/api";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  return api(async () => toNextJsHandler(await getAuth()).POST(request));
}
export async function GET(request: Request) {
  return api(async () => toNextJsHandler(await getAuth()).GET(request));
}
