import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { matches, sections, seats, matchSeats } from "@/lib/db/schema";
import { api, errorResponse, idSchema } from "@/lib/api";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const matchId = idSchema.safeParse((await context.params).id);
  const sectionId = idSchema.safeParse(new URL(request.url).searchParams.get("section"));
  if (!matchId.success || !sectionId.success) return errorResponse(400, "INVALID_ID", "Valid match and section IDs are required.");
  return api(async () => {
    const db = await getDb();
    const [section] = await db.select({ id: sections.id }).from(sections)
      .innerJoin(matches, eq(matches.stadiumId, sections.stadiumId))
      .where(and(eq(matches.id, matchId.data), eq(sections.id, sectionId.data))).limit(1);
    if (!section) return errorResponse(404, "NOT_FOUND", "Match section not found.");
    const rows = await db.select({ seat: seats, pricePaise: matchSeats.pricePaise })
      .from(matchSeats).innerJoin(seats, eq(seats.id, matchSeats.seatId))
      .where(and(eq(matchSeats.matchId, matchId.data), eq(seats.sectionId, sectionId.data), eq(matchSeats.sellable, true)));
    return Response.json({ seats: rows });
  });
}
