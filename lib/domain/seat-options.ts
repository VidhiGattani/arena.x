export type SeatOption = {
  id: number;
  x: number;
  z: number;
  sectionId: number;
  rowLabel: string;
  seatNumber: number;
  distanceM: number;
  angleDeg: number;
  price: number;
};

export function bestGroups(seats: SeatOption[], size: number, budget: number) {
  const rows = new Map<string, SeatOption[]>();
  for (const seat of seats) {
    const key = JSON.stringify([seat.sectionId, seat.rowLabel]);
    const row = rows.get(key) ?? [];
    row.push(seat);
    rows.set(key, row);
  }
  const groups: {
    seats: SeatOption[];
    price: number;
    distance: number;
    angle: number;
  }[] = [];
  for (const row of rows.values()) {
    row.sort((a, b) => a.seatNumber - b.seatNumber);
    for (let end = size - 1; end < row.length; end++) {
      const start = end - size + 1;
      if (row[end].seatNumber - row[start].seatNumber !== size - 1) continue;
      const seats = row.slice(start, end + 1);
      // Consecutive labels can span an aisle. Keep sample venue groups within one seating run.
      if (
        seats.some(
          (seat, index) =>
            index > 0 &&
            Math.hypot(
              seat.x - seats[index - 1].x,
              seat.z - seats[index - 1].z,
            ) > 2,
        )
      )
        continue;
      const price = seats.reduce((total, seat) => total + seat.price, 0);
      if (price > budget) continue;
      const distance =
        seats.reduce((sum, seat) => sum + seat.distanceM, 0) / size;
      const angle =
        seats.reduce((sum, seat) => sum + Math.abs(seat.angleDeg), 0) / size;
      groups.push({ seats, price, distance, angle });
    }
  }
  groups.sort(
    (a, b) => a.distance - b.distance || a.angle - b.angle || a.price - b.price,
  );
  return groups.slice(0, 3);
}

export function nearbySeats(lost: SeatOption, seats: SeatOption[]) {
  return seats
    .filter((s) => s.sectionId === lost.sectionId)
    .sort(
      (a, b) =>
        Number(b.rowLabel === lost.rowLabel) -
          Number(a.rowLabel === lost.rowLabel) ||
        Math.abs(a.seatNumber - lost.seatNumber) -
          Math.abs(b.seatNumber - lost.seatNumber) ||
        Math.abs(a.distanceM - lost.distanceM) -
          Math.abs(b.distanceM - lost.distanceM) ||
        a.price - b.price,
    )
    .slice(0, 3);
}
