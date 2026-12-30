import { sql } from "drizzle-orm";
import { api } from "@/lib/api";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const response = await api(async () => {
    const db = await getDb();
    await db.execute(sql`select 1`);
    return Response.json({ status: "ready" });
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
