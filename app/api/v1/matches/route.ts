import { asc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { matches } from "@/lib/db/schema";
import { api } from "@/lib/api";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  return api(async () => {
    const db = await getDb();
    const rows = await db.select().from(matches).orderBy(asc(matches.startsAt));
    return Response.json({ matches: rows });
  });
}
