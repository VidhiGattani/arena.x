"use client";
import { useEffect, useRef, useState } from "react";
import { GateDirections } from "./ticket-extras";
import Image from "next/image";
import Script from "next/script";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { request, explain, rupees, RequestError } from "@/lib/browser-api";
type Hold = {
  seats: {
    id: number;
    section?: string;
    rowLabel?: string;
    seatNumber?: number;
  }[];
  matchTitle?: string;
  amountPaise: number;
  expiresAt: number;
  matchId: number;
  serverNow: number;
  paymentsConfigured: boolean;
};
type Gateway = { gatewayOrderId: string; keyId: string; amountPaise: number };
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      close: () => void;
    };
  }
}
type ConfirmedSeat = {
  id: string;
  title: string;
  section: string;
  gate: string;
  row: string;
  number: number;
  usedAt: string | null;
};

function ConfirmedTicket({ ticket }: { ticket: ConfirmedSeat }) {
  const qr = useQuery({
    queryKey: ["ticket-qr", ticket.id],
    queryFn: () => request<{ qr: string }>(`/api/v1/tickets/${ticket.id}/qr`),
    enabled: !ticket.usedAt,
    refetchInterval: 15000,
    gcTime: 0,
    retry: false,
  });
  return (
    <li>
      <strong>
        Row {ticket.row} · Seat {ticket.number}
      </strong>
      <GateDirections id={ticket.id} />
      <small>
        {ticket.section} · Gate {ticket.gate}
      </small>
      {ticket.usedAt ? (
        <p>Already admitted</p>
      ) : qr.isError ? (
        <>
          <p role="status">{explain(qr.error)}</p>
          <button onClick={() => void qr.refetch()}>Retry QR</button>
        </>
      ) : qr.data ? (
        <Image
          unoptimized
          src={qr.data.qr}
          width={280}
          height={280}
          alt={`Ticket QR for row ${ticket.row}, seat ${ticket.number}`}
        />
      ) : (
        <p role="status">Loading ticket QR…</p>
      )}
    </li>
  );
}

export function Checkout({ id }: { id: string }) {
  const [now, setNow] = useState(Date.now),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [ready, setReady] = useState(false),
    [submitted, setSubmitted] = useState(false);
  const modal = useRef<{ close: () => void } | null>(null);
  const hold = useQuery({
    queryKey: ["hold", id],
    queryFn: async () => {
      const h = await request<Hold>("/api/v1/holds/" + id);
      return { ...h, localExpiry: Date.now() + h.expiresAt - h.serverNow };
    },
    retry: false,
  });
  const order = useQuery({
    queryKey: ["order", id],
    queryFn: () =>
      request<{ status: string; tickets?: ConfirmedSeat[] }>(
        "/api/v1/orders/" + id,
      ),
    retry: false,
    refetchInterval: (q) =>
      ["refunded"].includes(q.state.data?.status ?? "") ||
      (q.state.data?.status === "confirmed" && !!q.state.data.tickets?.length)
        ? false
        : 4000,
  });
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  const h = hold.data,
    seconds = h ? Math.max(0, Math.ceil((h.localExpiry - now) / 1000)) : 0;
  useEffect(() => {
    if (seconds === 0) {
      modal.current?.close();
      modal.current = null;
    }
  }, [seconds]);
  async function pay() {
    if (!seconds || !window.Razorpay) return;
    setBusy(true);
    setMessage("");
    try {
      const g = await request<Gateway>(
        "/api/v1/orders",
        "POST",
        { holdId: id },
        { "Idempotency-Key": id },
      );
      const refreshed = await hold.refetch();
      if (
        refreshed.isError ||
        !refreshed.data ||
        refreshed.data.localExpiry <= Date.now()
      )
        throw new Error("This hold has expired.");
      const widget = new window.Razorpay({
        key: g.keyId,
        order_id: g.gatewayOrderId,
        amount: g.amountPaise,
        currency: "INR",
        name: "ArenaX",
        handler: () => {
          modal.current = null;
          setSubmitted(true);
          setBusy(false);
          void order.refetch();
        },
        modal: {
          ondismiss: () => {
            modal.current = null;
            setBusy(false);
          },
        },
      });
      modal.current = widget;
      widget.open();
    } catch (e) {
      setMessage(explain(e));
      setBusy(false);
    }
  }
  const status = order.data?.status;
  const waiting =
    status !== "failed" && (submitted || (!seconds && status === "pending"));
  const timer = seconds
    ? Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0")
    : "0:00";

  async function releaseSeats(matchId: number) {
    setBusy(true);
    setMessage("");
    try {
      await request("/api/v1/holds/" + id, "DELETE");
      location.assign("/matches/" + matchId + "/seats");
    } catch (error) {
      setMessage(explain(error));
      setBusy(false);
    }
  }

  return (
    <main className="checkout-page">
      <h1>{status === "confirmed" ? "Booking confirmed" : "Checkout"}</h1>
      {(order.data?.tickets?.[0]?.title ?? h?.matchTitle) && (
        <p className="checkout-match">
          {order.data?.tickets?.[0]?.title ?? h?.matchTitle}
        </p>
      )}
      <div className="checkout-card">
        {status === "confirmed" ? (
          <>
            <h2>Your tickets</h2>
            {order.data?.tickets?.length ? (
              <ul className="confirmed-tickets">
                {order.data.tickets.map((ticket) => (
                  <ConfirmedTicket key={ticket.id} ticket={ticket} />
                ))}
              </ul>
            ) : (
              <p>Ticket details are temporarily unavailable.</p>
            )}
            <Link href="/tickets">Open my tickets</Link>
          </>
        ) : status === "refund_pending" || status === "refunded" ? (
          <p>
            Payment received. Your refund is{" "}
            {status === "refunded" ? "complete" : "being processed"}.
          </p>
        ) : (
          <>
            {status === "failed" && (
              <p role="alert">
                Payment failed. You can choose seats again once the hold
                expires.
              </p>
            )}
            {waiting && <p role="status">Waiting for payment confirmation.</p>}
            {h ? (
              <>
                <div className="checkout-overview">
                  <h2>Your seats</h2>
                  <div
                    className="hold-clock"
                    data-expiring={seconds <= 60}
                    role="timer"
                  >
                    {seconds ? (
                      <>
                        <span>Time remaining</span> <strong>{timer}</strong>
                      </>
                    ) : (
                      "Hold expired"
                    )}
                  </div>
                </div>
                <ul className="checkout-seats">
                  {h.seats.map((seat) => (
                    <li key={seat.id}>
                      <strong>
                        {seat.rowLabel && seat.seatNumber
                          ? `Row ${seat.rowLabel} · Seat ${seat.seatNumber}`
                          : `Seat #${seat.id}`}
                      </strong>
                      {seat.section && <small>{seat.section}</small>}
                    </li>
                  ))}
                </ul>
                <div className="checkout-total">
                  <span>Total</span>
                  <strong>{rupees(h.amountPaise)}</strong>
                </div>
                {!waiting && !h.paymentsConfigured && seconds > 0 && (
                  <p>Online payment is awaiting provider configuration.</p>
                )}
                {h.paymentsConfigured && (
                  <Script
                    src="https://checkout.razorpay.com/v1/checkout.js"
                    onReady={() => setReady(true)}
                    onError={() =>
                      setMessage(
                        "Payment checkout could not load. Reload to retry.",
                      )
                    }
                  />
                )}
                {!waiting && (
                  <button
                    className="checkout-action pay-action"
                    disabled={
                      busy ||
                      !h.paymentsConfigured ||
                      !seconds ||
                      !ready ||
                      status === "failed"
                    }
                    onClick={pay}
                  >
                    {busy ? "Opening payment…" : `Pay ${rupees(h.amountPaise)}`}
                  </button>
                )}
              </>
            ) : hold.isPending ? (
              <p role="status">Loading your seats…</p>
            ) : !waiting && status !== "failed" ? (
              <p role="alert">
                {explain(hold.error)}{" "}
                {hold.error instanceof RequestError &&
                  hold.error.status === 401 && (
                    <Link href={`/sign-in?next=/checkout/${id}`}>Sign in</Link>
                  )}
              </p>
            ) : null}
          </>
        )}
        {message && <p role="status">{message}</p>}
      </div>
      <div className="checkout-secondary">
        {!status && h && seconds > 0 ? (
          <button
            className="link-button"
            disabled={busy}
            onClick={() => void releaseSeats(h.matchId)}
          >
            Release seats and go back
          </button>
        ) : (
          status !== "confirmed" && (
            <Link href={h ? `/matches/${h.matchId}/seats` : "/"}>
              {h ? "Back to seat selection" : "Return to matches"}
            </Link>
          )
        )}
      </div>
    </main>
  );
}
