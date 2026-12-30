"use client";

import { useState } from "react";
import { SeatMap, StadiumMap } from "@/components/stadium-map";
import { SeatPreview } from "@/components/seat-preview";
import { sampleChairs, seatsPerStand } from "@/components/stadium-seats";

const stands = ["North-east", "South-east", "South-west", "North-west"].map(
  (name, index) => ({ name: name + " stand", id: index + 1 }),
);

export default function SampleStadium() {
  const [mode, setMode] = useState<"overview" | "stand" | "seat">("overview");
  const [id, setId] = useState(6);
  const [pickedRow, setPickedRow] = useState("A");
  const seat = sampleChairs[id - 1];
  const section = seat.section;
  const standName = stands[section - 1].name;
  const seats = sampleChairs.slice(
    (section - 1) * seatsPerStand,
    section * seatsPerStand,
  );
  const row = mode === "seat" ? seat.rowLabel : pickedRow;

  function chooseStand(next: number) {
    setMode("stand");
    setId((next - 1) * seatsPerStand + ((id - 1) % seatsPerStand) + 1);
  }
  function pickSeat(next: number) {
    setId(next);
    setPickedRow(sampleChairs[next - 1].rowLabel);
    setMode("seat");
  }

  return (
    <main className="stadium-explorer">
      <h1>Explore the stadium</h1>
      <p className="explorer-caption">Sample cricket ground</p>
      <SeatPreview
        seat={seat}
        picking={{
          chairs: sampleChairs,
          onPick: pickSeat,
          explorer: {
            mode,
            stands,
            chooseStand,
            showOverview: () => setMode("overview"),
            showStand: () => setMode("stand"),
          },
        }}
        initialOpen
        label={
          mode === "overview"
            ? "Whole stadium"
            : mode === "stand"
              ? standName
              : `${standName} · Row ${seat.rowLabel} · Seat ${seat.seatNumber}`
        }
        controls={
          <div className="explorer-picker">
            <label>
              Stand
              <select
                value={mode === "overview" ? "" : section}
                onChange={(e) => chooseStand(Number(e.target.value))}
              >
                <option value="" disabled>
                  Choose a stand
                </option>
                {stands.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            {mode !== "overview" && (
              <div className="explorer-seat-fields">
                <label>
                  Row
                  <select
                    value={row}
                    onChange={(e) => {
                      setPickedRow(e.target.value);
                      setMode("stand");
                    }}
                  >
                    {[...new Set(seats.map((s) => s.rowLabel))].map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Seat
                  <select
                    aria-label="Sample seat"
                    value={mode === "seat" ? id : ""}
                    onChange={(e) => pickSeat(Number(e.target.value))}
                  >
                    <option value="" disabled>
                      Choose a seat
                    </option>
                    {seats
                      .filter((s) => s.rowLabel === row)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          Seat {s.seatNumber}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
            )}
            <details className="explorer-maps">
              <summary>2D seat map</summary>
              <StadiumMap
                sections={stands}
                active={mode === "overview" ? 0 : section}
                onSelect={chooseStand}
              />
              {mode !== "overview" && (
                <SeatMap
                  seats={seats}
                  visible={new Set(seats.map((s) => s.id))}
                  selected={mode === "seat" ? id : null}
                  select={pickSeat}
                />
              )}
            </details>
          </div>
        }
      />
    </main>
  );
}
