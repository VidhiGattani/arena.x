import { and, asc, eq, exists } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  matches,
  stadiums,
  sections,
  seats,
  matchSeats,
} from "@/lib/db/schema";
import { api, errorResponse, idSchema } from "@/lib/api";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const id = idSchema.safeParse((await context.params).id);
  if (!id.success) return errorResponse(400, "INVALID_ID", "Invalid match ID.");
  return api(async () => {
    const db = await getDb();
    const [match] = await db
      .select()
      .from(matches)
      .where(eq(matches.id, id.data))
      .limit(1);
    if (!match) return errorResponse(404, "NOT_FOUND", "Match not found.");
    const [stadium] = await db
      .select()
      .from(stadiums)
      .where(eq(stadiums.id, match.stadiumId))
      .limit(1);
    const offered = db
      .select({ id: seats.id })
      .from(seats)
      .innerJoin(matchSeats, eq(matchSeats.seatId, seats.id))
      .where(
        and(
          eq(seats.sectionId, sections.id),
          eq(matchSeats.matchId, match.id),
          eq(matchSeats.sellable, true),
        ),
      );
    const parts = await db
      .select()
      .from(sections)
      .where(and(eq(sections.stadiumId, match.stadiumId), exists(offered)))
      .orderBy(asc(sections.id));
    return Response.json({ match, stadium, sections: parts });
  });
}
