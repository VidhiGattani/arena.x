"use client";
import { BookingExtras, GateDirections } from "@/components/ticket-extras";
import Image from "next/image";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request, explain, RequestError } from "@/lib/browser-api";
type Ticket = {
  id: string;
  title: string;
  section: string;
  gate: string;
  row: string;
  number: number;
  usedAt: string | null;
};
export default function Tickets() {
  const [active, setActive] = useState("");
  const list = useQuery({
    queryKey: ["my-tickets"],
    queryFn: () => request<{ tickets: Ticket[] }>("/api/v1/tickets"),
    retry: false,
  });
  const activeHold = useQuery({
    queryKey: ["active-hold"],
    enabled: list.isSuccess,
    queryFn: () =>
      request<{ hold: { holdId: string } | null }>("/api/v1/holds/active"),
    retry: false,
  });
  const qr = useQuery({
    queryKey: ["ticket-qr", active],
    enabled: !!active,
    queryFn: () => request<{ qr: string }>("/api/v1/tickets/" + active + "/qr"),
    refetchInterval: 15000,
    gcTime: 0,
    retry: false,
  });
  return (
    <main className="ticket-wallet">
      <h1>My tickets</h1>
      {activeHold.data?.hold && (
        <p>
          <Link href={"/checkout/" + activeHold.data.hold.holdId}>
            Resume your active hold
          </Link>
        </p>
      )}
      {list.isPending ? (
        <p role="status">Loading tickets…</p>
      ) : list.isError ? (
        <p>
          {explain(list.error)}{" "}
          {list.error instanceof RequestError && list.error.status === 401 && (
            <Link href="/sign-in?next=/tickets">Sign in</Link>
          )}
        </p>
      ) : (
        <BookingExtras>
          <section className="wallet-section">
            <h2>Admission tickets</h2>
            {list.data.tickets.length ? (
              <ul className="wallet-list">
                {list.data.tickets.map((t) => (
                  <li key={t.id} className="wallet-card">
                    <strong>{t.title}</strong>
                    <p>
                      {t.section} · Gate {t.gate} · Row {t.row} · Seat{" "}
                      {t.number}
                    </p>
                    {t.usedAt ? (
                      "Already admitted"
                    ) : (
                      <button
                        className="checkout-action"
                        onClick={() => setActive(active === t.id ? "" : t.id)}
                      >
                        {active === t.id ? "Hide QR" : "Show ticket QR"}
                      </button>
                    )}
                    {active === t.id &&
                      (qr.data ? (
                        <Image
                          unoptimized
                          src={qr.data.qr}
                          width="280"
                          height="280"
                          alt="Ticket QR for gate admission"
                        />
                      ) : (
                        <p>{qr.isError ? explain(qr.error) : "Loading QR…"}</p>
                      ))}
                    <GateDirections id={t.id} />
                  </li>
                ))}
              </ul>
            ) : (
              <p>Your confirmed tickets will appear here.</p>
            )}
          </section>
        </BookingExtras>
      )}
      <div className="wallet-footer">
        <Link href="/scan">Staff gate scanner</Link>
        {list.isSuccess && (
          <p>
            <button
              onClick={async () => {
                await request("/api/auth/sign-out", "POST", {});
                location.assign("/");
              }}
            >
              Sign out
            </button>
          </p>
        )}
      </div>
    </main>
  );
}
