import { findRoute, routeGraph } from "@/lib/domain/directions";
import { database, reject } from "./common";

export async function ticketDirections(
  user: string,
  id: string,
  stepFree: boolean,
) {
  const db = await database();
  const [seat] =
    await db`select v.geometry,sc.name,sc.gate,s.row_label,s.seat_number,s.accessible from tickets t join booking_seats b on b.id=t.booking_seat_id join orders o on o.id=b.order_id join matches m on m.id=b.match_id join stadiums v on v.id=m.stadium_id join seats s on s.id=b.seat_id join sections sc on sc.id=s.section_id where t.id=${id} and o.user_id=${user} and o.status='confirmed' and b.cancelled_at is null`;
  if (!seat) reject(404, "NOT_FOUND", "Ticket not found.");
  if (stepFree && !seat.accessible)
    reject(
      404,
      "ROUTE_UNAVAILABLE",
      "No published step-free route is available for this seat.",
    );
  const graph = routeGraph.safeParse(seat.geometry?.directions);
  if (!graph.success)
    reject(
      404,
      "DIRECTIONS_UNAVAILABLE",
      "Gate directions have not been published for this venue.",
    );
  const start = graph.data.gates[seat.gate],
    end = graph.data.rows[seat.name]?.[seat.row_label];
  const route =
    start && end ? findRoute(graph.data, start, end, stepFree) : null;
  if (!route)
    reject(
      404,
      "ROUTE_UNAVAILABLE",
      stepFree
        ? "No published step-free route is available for this seat."
        : "No published route is available for this seat.",
    );
  return {
    ...route,
    stepFree,
    gate: seat.gate,
    section: seat.name,
    row: seat.row_label,
    seatNumber: seat.seat_number,
    illustrative: !!graph.data.illustrative,
  };
}
