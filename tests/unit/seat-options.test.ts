import { expect, it } from "vitest";
import {
  bestGroups,
  nearbySeats,
  type SeatOption,
} from "@/lib/domain/seat-options";

const seat = (
  id: number,
  seatNumber: number,
  options: Partial<SeatOption> = {},
): SeatOption => ({
  id,
  seatNumber,
  sectionId: 1,
  rowLabel: "A",
  x: seatNumber,
  z: 70,
  price: 1000,
  angleDeg: 5,
  distanceM: 25,
  ...options,
});
it("keeps groups in one seating run and includes the exact budget", () => {
  const rows = [
    seat(1, 1),
    seat(2, 2),
    seat(3, 3, { x: 6 }),
    seat(4, 4, { x: 7 }),
    seat(5, 5, { sectionId: 2 }),
    seat(6, 2, { rowLabel: "B" }),
  ];
  expect(
    bestGroups(rows, 2, 2000).map((g) => g.seats.map((s) => s.id)),
  ).toEqual([
    [1, 2],
    [3, 4],
  ]);
  expect(bestGroups(rows, 2, 1999)).toEqual([]);
  expect(bestGroups([seat(1, 1), seat(3, 3)], 2, 3000)).toEqual([]);
});
it("prefers the same row and keeps replacements in the stand", () => {
  const lost = seat(10, 5);
  expect(
    nearbySeats(lost, [
      seat(1, 5, { sectionId: 2 }),
      seat(2, 5, { rowLabel: "B" }),
      seat(3, 6),
      seat(4, 8),
    ]).map((s) => s.id),
  ).toEqual([3, 4, 2]);
});
