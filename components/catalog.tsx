"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueries,
} from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { SeatMap, type Position } from "./stadium-map";
import { BookingCart, type Choice } from "./booking-cart";
import { request } from "@/lib/browser-api";
import { JoinWaitlist } from "./ticket-extras";
import { GroupPicker, SeatRecovery } from "./seat-recommendations";
import type { SeatOption } from "@/lib/domain/seat-options";
import { SeatPreview } from "./seat-preview";

type Match = { id: number; title: string; startsAt: string };
type Section = { id: number; name: string; gate: string };
type Detail = { match: Match; stadium: { name: string }; sections: Section[] };
type SeatRow = {
  pricePaise: number;
  seat: Position & {
    id: number;
    rowLabel: string;
    seatNumber: number;
    distanceM: number;
    angleDeg: number;
    covered: boolean;
    accessible: boolean;
  };
};

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient());
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function catalogQuery<T>(path: string) {
  return {
    queryKey: ["catalog", path],
    queryFn: async ({ signal }: { signal: AbortSignal }): Promise<T> => {
      const response = await fetch("/api/v1/matches" + path, { signal });
      if (!response.ok)
        throw new Error(
          response.status === 404
            ? "This listing could not be found."
            : "The catalog is temporarily unavailable.",
        );
      return response.json();
    },
    retry: false,
  } as const;
}
function useCatalog<T>(path: string) {
  return useQuery(catalogQuery<T>(path));
}

const date = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso)) + " IST";
const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
  }).format(paise / 100);
function Retry({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <div className="notice" role="alert">
      {error.message} <button onClick={retry}>Try again</button>
    </div>
  );
}
export function MatchList() {
  const q = useCatalog<{ matches: Match[] }>("");
  if (q.isPending) return <p role="status">Loading matches…</p>;
  if (q.isError) return <Retry error={q.error} retry={q.refetch} />;
  if (!q.data.matches.length)
    return (
      <div className="notice">
        <strong>No fixtures announced</strong>
        <p>Matches will appear here when the schedule is published.</p>
      </div>
    );
  return (
    <ul>
      {q.data.matches.map((m) => (
        <li key={m.id}>
          <Link href={"/matches/" + m.id}>
            <strong>{m.title}</strong>
            <small>{date(m.startsAt)}</small>
          </Link>
        </li>
      ))}
    </ul>
  );
}
export function MatchScreen({
  id,
  browse = false,
}: {
  id: string;
  browse?: boolean;
}) {
  const q = useCatalog<Detail>("/" + encodeURIComponent(id));
  return (
    <main className={browse ? "stadium-explorer booking-explorer" : undefined}>
      <Link href="/">← Match schedule</Link>
      {q.isPending ? (
        <p>Loading match…</p>
      ) : q.isError ? (
        <Retry error={q.error} retry={q.refetch} />
      ) : (
        <>
          <p className="kicker">{q.data.stadium.name}</p>
          <h1 className="title">{q.data.match.title}</h1>
          <p>{date(q.data.match.startsAt)}</p>
          <section>
            {!browse && (
              <>
                <Link className="checkout-action" href={`/matches/${id}/seats`}>
                  Choose seats
                </Link>
                <h2>Stadium sections</h2>
              </>
            )}
            {!q.data.sections.length ? (
              <p>No sections have been published.</p>
            ) : browse ? (
              <SeatBrowser key={id} id={id} sections={q.data.sections} />
            ) : (
              <ul>
                {q.data.sections.map((s) => (
                  <li key={s.id}>
                    <Link href={"/matches/" + id + "/seats?section=" + s.id}>
                      <strong>{s.name}</strong>
                      <small>Gate {s.gate} · Explore seats →</small>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}

function SeatBrowser({ id, sections }: { id: string; sections: Section[] }) {
  const params = useSearchParams();
  const section =
    sections.find((s) => String(s.id) === params.get("section")) ?? sections[0];
  const q = useCatalog<{ seats: SeatRow[] }>(
    "/" + encodeURIComponent(id) + "/seats?section=" + section.id,
  );
  const snapshot = useQuery({
    queryKey: ["availability", id],
    queryFn: () =>
      request<{
        stands: Record<
          number,
          { available: number; held: number[]; sold: number[] }
        >;
      }>("/api/v1/matches/" + id + "/availability"),
    refetchInterval: 2000,
    retry: false,
  });
  const stands = snapshot.isError ? undefined : snapshot.data?.stands;
  const unavailable = new Set(
    Object.values(snapshot.data?.stands ?? {}).flatMap((stand) => [
      ...stand.held,
      ...stand.sold,
    ]),
  );
  const [mobile, setMobile] = useState(true);
  const [groupsOpen, setGroupsOpen] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 720px)");
    const sync = () => setMobile(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  const [mode, setMode] = useState<"overview" | "stand" | "seat">(
    params.has("section") ? "stand" : "overview",
  );
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [basket, setBasket] = useState<Choice[]>([]);
  const [page, setPage] = useState(0);
  useEffect(() => {
    const key = "arenax-seats:" + id;
    const saved = sessionStorage.getItem(key);
    if (saved) {
      sessionStorage.removeItem(key);
      try {
        setBasket(JSON.parse(saved));
      } catch {}
    }
  }, [id]);
  function update(key: string, value: string) {
    const url = new URL(location.href);
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
    window.history.replaceState(null, "", url);
    setPage(0);
  }
  function chooseStand(next: number) {
    update("section", String(next));
    setMode("stand");
  }
  const limit = (key: string) =>
    params.get(key) ? Number(params.get(key)) : Infinity;
  const matchesFilters = ({ seat, pricePaise }: SeatRow) =>
    pricePaise <= Math.round(limit("price") * 100) &&
    seat.distanceM <= limit("distance") &&
    Math.abs(seat.angleDeg) <= limit("angle") &&
    (!params.has("covered") || seat.covered) &&
    (!params.has("accessible") || seat.accessible);
  const rows = q.data?.seats.filter(matchesFilters) ?? [];
  const view = params.get("view") ?? (mobile ? "quick" : "3d");
  const quick = view === "quick" && mode !== "seat";
  const lost = basket.filter((item) => unavailable.has(item.id));
  const loadMultiple = groupsOpen || lost.length > 0;
  const inventories = useQueries({
    queries: sections.map((s) => ({
      ...catalogQuery<{ seats: SeatRow[] }>(
        `/${encodeURIComponent(id)}/seats?section=${s.id}`,
      ),
      enabled: loadMultiple,
    })),
  });
  const options = inventories.flatMap((result, i) =>
    (result.data?.seats ?? []).map(({ seat, pricePaise }) => ({
      ...seat,
      sectionId: sections[i].id,
      price: pricePaise,
    })),
  );
  const available = options.filter(
    (seat) =>
      !unavailable.has(seat.id) &&
      matchesFilters({ seat, pricePaise: seat.price }),
  );
  const sectionName = (id: number) =>
    sections.find((s) => s.id === id)?.name ?? "Stand";
  function choice(seat: SeatOption): Choice {
    return {
      id: seat.id,
      name: `${sectionName(seat.sectionId)} · Row ${seat.rowLabel} · Seat ${seat.seatNumber}`,
      price: seat.price,
    };
  }
  function previewOption(seat: SeatOption) {
    chooseStand(seat.sectionId);
    previewSeat(seat.id);
  }
  function switchView(next: "quick" | "3d") {
    update("view", next);
    if (mode === "seat") setMode("stand");
  }

  const currentPage = Math.min(
    page,
    Math.max(0, Math.ceil(rows.length / 200) - 1),
  );

  const picked = basket.filter((item) => !unavailable.has(item.id));
  const selectedIds = new Set(picked.map((item) => item.id));
  function remove(id: number) {
    setBasket((items) => items.filter((item) => item.id !== id));
  }
  function pickSeat(id: number) {
    const found = rows.find(({ seat }) => seat.id === id);
    if (!found || unavailable.has(id)) return;
    if (selectedIds.has(id)) {
      remove(id);
      return;
    }
    if (picked.length >= 6) return;
    setBasket([
      ...basket,
      {
        id,
        name: `${section.name} · Row ${found.seat.rowLabel} · Seat ${found.seat.seatNumber}`,
        price: found.pricePaise,
      },
    ]);
  }
  const backdropSeats = useMemo(
    () => q.data?.seats.map((row) => row.seat),
    [q.data],
  );
  function previewSeat(id: number) {
    setPreviewId(id);
    setMode("seat");
  }
  function pickAndPreview(id: number) {
    if (unavailable.has(id)) {
      previewSeat(id);
      return;
    }
    const existing = selectedIds.has(id);
    pickSeat(id);
    if (!existing && picked.length < 6) previewSeat(id);
  }
  function pickFromList(id: number) {
    if (unavailable.has(id)) previewSeat(id);
    else pickSeat(id);
  }
  const preview = q.data?.seats.find(({ seat }) => seat.id === previewId);
  const anchor = (mode === "seat" ? preview?.seat : undefined) ??
    q.data?.seats.find(({ seat }) =>
      [seat.x, seat.y, seat.z].every(Number.isFinite),
    )?.seat ?? { id: 0, x: 68.7, y: 0, z: 0 };
  const seatList = (
    <>
      <SeatMap
        unavailable={unavailable}
        seats={(q.data?.seats ?? []).map((row) => row.seat)}
        visible={new Set(rows.map((row) => row.seat.id))}
        selected={null}
        selectedIds={selectedIds}
        select={pickFromList}
      />
      <label>
        Seat ({rows.length} listed)
        <select value="" onChange={(e) => pickFromList(Number(e.target.value))}>
          <option value="">Choose a seat</option>
          {rows
            .slice(currentPage * 200, (currentPage + 1) * 200)
            .map(({ seat, pricePaise }) => (
              <option key={seat.id} value={seat.id}>
                Row {seat.rowLabel} · Seat {seat.seatNumber} ·{" "}
                {money(pricePaise)}
                {selectedIds.has(seat.id)
                  ? " · Selected"
                  : unavailable.has(seat.id)
                    ? " · Preview only"
                    : ""}
              </option>
            ))}
        </select>
      </label>
      {rows.length > 200 && (
        <p>
          <button
            disabled={!currentPage}
            onClick={() => setPage(currentPage - 1)}
          >
            Previous
          </button>{" "}
          <button
            disabled={(currentPage + 1) * 200 >= rows.length}
            onClick={() => setPage(currentPage + 1)}
          >
            Next
          </button>
        </p>
      )}
    </>
  );
  return (
    <>
      <div
        className="seat-view-switch"
        role="group"
        aria-label="Seat picker view"
      >
        <button aria-pressed={quick} onClick={() => switchView("quick")}>
          Quick pick
        </button>
        <button aria-pressed={!quick} onClick={() => switchView("3d")}>
          Explore in 3D
        </button>
      </div>
      <SeatPreview
        initialOpen
        quickContent={
          quick ? (
            q.isSuccess ? (
              seatList
            ) : (
              <p role="status">
                {q.isError
                  ? "This stand could not load."
                  : "Loading the seat map…"}
              </p>
            )
          ) : undefined
        }
        label={
          mode === "overview"
            ? quick
              ? section.name
              : "Choose your seats"
            : mode === "seat" && preview
              ? `${section.name} · Row ${preview.seat.rowLabel} · Seat ${preview.seat.seatNumber}`
              : section.name
        }
        seat={anchor}
        picking={{
          booking: true,
          availabilityKnown: !!stands,
          selectedIds,
          chairs:
            mode === "overview"
              ? []
              : rows.map(({ seat, pricePaise }) => ({
                  ...seat,
                  pricePaise,
                  unavailable: unavailable.has(seat.id),
                })),
          backdropSeats: mode === "overview" ? undefined : backdropSeats,
          onPick: pickAndPreview,
          explorer: {
            mode,
            stands: sections,
            chooseStand,
            showOverview: () => setMode("overview"),
            showStand: () => setMode("stand"),
          },
        }}
        controls={
          <div className="explorer-picker">
            {mode === "seat" && preview && unavailable.has(preview.seat.id) && (
              <p className="preview-only" role="status">
                Preview only · This seat is unavailable to book.
              </p>
            )}
            <BookingCart
              match={id}
              basket={picked}
              remove={remove}
              onConflict={() => void snapshot.refetch()}
            />
            {lost.map((item) => {
              const seat = options.find((option) => option.id === item.id);
              return seat ? (
                <SeatRecovery
                  key={item.id}
                  lost={{ ...seat, name: item.name }}
                  available={available.filter((s) => !selectedIds.has(s.id))}
                  replace={(replacement) =>
                    setBasket((current) => {
                      if (
                        current.some((s) => s.id === replacement.id) ||
                        current.filter((s) => !unavailable.has(s.id)).length >=
                          6
                      )
                        return current;
                      return current.map((s) =>
                        s.id === item.id ? choice(replacement) : s,
                      );
                    })
                  }
                  discard={() => remove(item.id)}
                />
              ) : (
                <p key={item.id} role="status">
                  {item.name} is no longer available. Your other seats are still
                  selected.
                </p>
              );
            })}
            <details
              className="explorer-maps"
              onToggle={(e) => setGroupsOpen(e.currentTarget.open)}
            >
              <summary>Best available seats</summary>
              {groupsOpen && (
                <GroupPicker
                  available={available}
                  loading={
                    inventories.some((q) => q.isPending) || snapshot.isPending
                  }
                  unavailable={!stands || inventories.some((q) => q.isError)}
                  hasSelection={!!picked.length}
                  sectionName={sectionName}
                  preview={previewOption}
                  select={(group) => {
                    setBasket(group.map(choice));
                    chooseStand(group[0].sectionId);
                  }}
                />
              )}
            </details>
            <fieldset className="match-stands">
              <legend>Choose a stand</legend>
              {sections.map((s) => (
                <button
                  type="button"
                  key={s.id}
                  aria-pressed={
                    (quick || mode !== "overview") && s.id === section.id
                  }
                  onClick={() => chooseStand(s.id)}
                >
                  {s.name}
                  <small>Gate {s.gate}</small>
                  <small className="stand-count">
                    {stands
                      ? `${stands[s.id]?.available ?? 0} available`
                      : snapshot.isError
                        ? "Count unavailable"
                        : "Checking availability…"}
                  </small>
                </button>
              ))}
            </fieldset>
            {(quick || mode !== "overview") && (
              <JoinWaitlist key={section.id} match={id} section={section.id} />
            )}
            {snapshot.isError && (
              <small>Live availability is temporarily unavailable.</small>
            )}
            {mode !== "overview" && q.isPending && (
              <p role="status">Loading seats…</p>
            )}
            {(quick || mode !== "overview") && q.isError && (
              <Retry error={q.error} retry={q.refetch} />
            )}
            {(quick || mode !== "overview") &&
              q.isSuccess &&
              rows.length === 0 && (
                <p role="status">No seats match your filters in this stand.</p>
              )}
            {!quick && mode !== "overview" && q.isSuccess && (
              <details className="explorer-maps">
                <summary>Seat list and 2D map</summary>
                {seatList}
              </details>
            )}
            {!!picked.length &&
              rows.some(({ seat }) => seat.id === picked.at(-1)?.id) && (
                <button
                  onClick={() => {
                    setPreviewId(picked.at(-1)!.id);
                    setMode("seat");
                  }}
                >
                  Preview seat view
                </button>
              )}
            <details className="explorer-maps">
              <summary>Seat filters</summary>
              <div className="filters">
                {Object.entries({
                  price: "Max price (₹)",
                  distance: "Max distance (m)",
                  angle: "Max angle (°)",
                }).map(([key, label]) => (
                  <label key={key}>
                    {label}
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="Any"
                      value={params.get(key) ?? ""}
                      onChange={(e) => update(key, e.target.value)}
                    />
                  </label>
                ))}
                {["covered", "accessible"].map((key) => (
                  <label key={key}>
                    <input
                      type="checkbox"
                      checked={params.has(key)}
                      onChange={(e) => update(key, e.target.checked ? "1" : "")}
                    />{" "}
                    {key}
                  </label>
                ))}
              </div>
            </details>
          </div>
        }
      />
    </>
  );
}
