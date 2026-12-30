"use client";
import { useState } from "react";
import {
  bestGroups,
  nearbySeats,
  type SeatOption,
} from "@/lib/domain/seat-options";
import { rupees } from "@/lib/browser-api";

export function GroupPicker({
  available,
  loading,
  unavailable,
  hasSelection,
  select,
  preview,
  sectionName,
}: {
  available: SeatOption[];
  loading: boolean;
  unavailable: boolean;
  hasSelection: boolean;
  select: (seats: SeatOption[]) => void;
  preview: (seat: SeatOption) => void;
  sectionName: (id: number) => string;
}) {
  const [size, setSize] = useState(2);
  const [budget, setBudget] = useState("");
  const groups =
    unavailable || loading
      ? []
      : bestGroups(
          available,
          size,
          budget === "" ? Infinity : Math.round(Number(budget) * 100),
        );
  return (
    <div className="seat-recommendations">
      <div className="group-fields">
        <label>
          Group size
          <select
            value={size}
            onChange={(e) => setSize(Number(e.target.value))}
          >
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label>
          Total budget (₹)
          <input
            type="number"
            min="0"
            step=".01"
            placeholder="Any"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
          />
        </label>
      </div>
      {loading ? (
        <p role="status">Finding seats…</p>
      ) : unavailable ? (
        <p role="status">Seat recommendations are temporarily unavailable.</p>
      ) : !groups.length ? (
        <p>No adjacent groups match your budget and filters.</p>
      ) : (
        <>
          <small>
            Closest to the pitch first.{" "}
            {hasSelection &&
              "Selecting a group replaces your current selection."}
          </small>
          <ul>
            {groups.map((group) => {
              const first = group.seats[0],
                last = group.seats.at(-1)!;
              const range =
                first.seatNumber === last.seatNumber
                  ? `Seat ${first.seatNumber}`
                  : `Seats ${first.seatNumber}–${last.seatNumber}`;
              return (
                <li key={first.id}>
                  <strong>
                    {sectionName(first.sectionId)} · Row {first.rowLabel} ·{" "}
                    {range}
                  </strong>
                  <small>{rupees(group.price)} total</small>
                  <button type="button" onClick={() => select(group.seats)}>
                    Select group
                  </button>{" "}
                  <button type="button" onClick={() => preview(first)}>
                    Preview view
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

export function SeatRecovery({
  lost,
  available,
  replace,
  discard,
}: {
  lost: SeatOption & { name: string };
  available: SeatOption[];
  replace: (seat: SeatOption) => void;
  discard: () => void;
}) {
  const alternatives = nearbySeats(lost, available);
  return (
    <div className="seat-recovery">
      <p role="status">
        <strong>{lost.name} is no longer available.</strong> Your other seats
        are still selected.
      </p>
      {alternatives.length > 0 && (
        <div role="group" aria-label="Nearby replacements">
          {alternatives.map((seat) => (
            <button key={seat.id} onClick={() => replace(seat)}>
              Row {seat.rowLabel} · Seat {seat.seatNumber} ·{" "}
              {rupees(seat.price)}
            </button>
          ))}
        </div>
      )}
      <button className="link-button" onClick={discard}>
        Dismiss unavailable seat
      </button>
    </div>
  );
}
