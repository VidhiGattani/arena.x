"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { request, explain, rupees } from "@/lib/browser-api";

export function JoinWaitlist({
  match,
  section,
}: {
  match: string;
  section: number;
}) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <div>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await request(`/api/v1/matches/${match}/waitlist`, "POST", {
              sectionId: section,
            });
            setMessage("You’re on the waitlist. Check My tickets for offers.");
          } catch (e) {
            setMessage(explain(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        Join stand waitlist
      </button>
      {message && (
        <p role="status">
          {message} <Link href="/tickets">My tickets</Link>
        </p>
      )}
    </div>
  );
}

type Offer = {
  id: string;
  status: string;
  title: string;
  section: string;
  expiresAt: string | null;
};
type Booking = {
  id: string;
  title: string;
  status: string;
  amountPaise: number;
  cancelledByFan: boolean;
  refundSubmittedAt: string | null;
};
type RunAction = (id: string, method: string, url: string) => Promise<void>;

function WaitlistCard({
  offer,
  clockOffset,
  busy,
  action,
}: {
  offer: Offer;
  clockOffset: number;
  busy: string;
  action: RunAction;
}) {
  const deadline = offer.expiresAt ? Date.parse(offer.expiresAt) : 0;
  const [now, setNow] = useState(Date.now);
  const offered = offer.status === "offered";
  useEffect(() => {
    if (!offered) return;
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [offered]);
  const remaining = offered
    ? Math.max(0, Math.ceil((deadline - now - clockOffset) / 1000))
    : 0;
  const timer =
    Math.floor(remaining / 60) + ":" + String(remaining % 60).padStart(2, "0");
  return (
    <li className={remaining ? "wallet-card offer-card" : "wallet-card"}>
      <div className="wallet-card-heading">
        <div>
          <strong>{offer.title}</strong>
          <small>{offer.section}</small>
        </div>
        <span
          className="wallet-status"
          data-tone={remaining ? "ready" : "neutral"}
        >
          {remaining
            ? "Seat ready"
            : offered
              ? "Offer expired"
              : "On the waitlist"}
        </span>
      </div>
      {remaining > 0 ? (
        <>
          <div className="offer-deadline">
            <span>Time to claim</span>
            <strong role="timer" aria-label="Time left to claim">
              {timer}
            </strong>
          </div>
          <button
            className="checkout-action"
            disabled={!!busy}
            onClick={() =>
              void action(
                offer.id,
                "POST",
                `/api/v1/waitlist/${offer.id}/claim`,
              )
            }
          >
            {busy === offer.id ? "Opening checkout…" : "Claim seat"}
          </button>
        </>
      ) : (
        <p>
          {offered
            ? "The seat is being offered to the next fan."
            : "Check here for a seat offer."}
        </p>
      )}
      {(!offered || remaining > 0) && (
        <button
          className="link-button wallet-secondary"
          disabled={!!busy}
          onClick={() =>
            void action(offer.id, "DELETE", `/api/v1/waitlist/${offer.id}`)
          }
        >
          Leave waitlist
        </button>
      )}
    </li>
  );
}

export function BookingExtras({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [confirm, setConfirm] = useState("");
  const orders = useQuery({
    queryKey: ["booking-history"],
    queryFn: () => request<{ orders: Booking[] }>("/api/v1/orders"),
    refetchInterval: 15000,
  });
  const queue = useQuery({
    queryKey: ["waitlist"],
    queryFn: async () => {
      const data = await request<{ entries: Offer[]; serverNow: number }>(
        "/api/v1/waitlist",
      );
      return { ...data, clockOffset: data.serverNow - Date.now() };
    },
    refetchInterval: 10000,
  });
  async function action(id: string, method: string, url: string) {
    setBusy(id);
    setMessage("");
    try {
      const result = await request<{ holdId?: string; status?: string }>(
        url,
        method,
      );
      if (result.holdId) {
        location.assign("/checkout/" + result.holdId);
        return;
      }
      if (result.status)
        setMessage(
          result.status === "refunded"
            ? "Refund completed."
            : "Booking cancelled. Your refund is pending.",
        );
      setConfirm("");
      await Promise.all([
        orders.refetch(),
        queue.refetch(),
        client.invalidateQueries({ queryKey: ["my-tickets"] }),
        client.invalidateQueries({ queryKey: ["active-hold"] }),
      ]);
    } catch (error) {
      setMessage(explain(error));
      if (url.endsWith("/claim")) void queue.refetch();
    } finally {
      setBusy("");
    }
  }
  const entries = queue.data?.entries ?? [];
  const offers = entries.filter((offer) => offer.status === "offered");
  const waiting = entries.filter((offer) => offer.status !== "offered");
  const bookings =
    orders.data?.orders.filter((o) => o.status === "confirmed") ?? [];
  const refunds =
    orders.data?.orders.filter((o) => o.status !== "confirmed") ?? [];
  return (
    <>
      {message && (
        <p className="wallet-notice" role="status">
          {message}
        </p>
      )}
      {!!offers.length && (
        <section className="wallet-section" aria-labelledby="offers-heading">
          <h2 id="offers-heading">Seat offers</h2>
          <ul className="wallet-list">
            {offers.map((offer) => (
              <WaitlistCard
                key={offer.id}
                offer={offer}
                clockOffset={queue.data?.clockOffset ?? 0}
                busy={busy}
                action={action}
              />
            ))}
          </ul>
        </section>
      )}
      {children}
      {!!refunds.length && (
        <section className="wallet-section" aria-labelledby="refunds-heading">
          <h2 id="refunds-heading">Refunds</h2>
          <ul className="wallet-list">
            {refunds.map((order) => (
              <li key={order.id} className="wallet-card">
                <div className="wallet-card-heading">
                  <div>
                    <strong>{order.title}</strong>
                    <small>{rupees(order.amountPaise)}</small>
                  </div>
                  <span
                    className="wallet-status"
                    data-tone={
                      order.status === "refunded" ? "ready" : "pending"
                    }
                  >
                    {order.status === "refunded"
                      ? "Refund completed"
                      : order.cancelledByFan && !order.refundSubmittedAt
                        ? "Refund queued"
                        : "Refund processing"}
                  </span>
                </div>
                <p>
                  {order.status === "refunded"
                    ? "The payment provider confirmed your refund."
                    : order.cancelledByFan && !order.refundSubmittedAt
                      ? "Your seats were released. Your refund request is waiting to be sent."
                      : "Your refund is with the payment provider."}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!!waiting.length && (
        <section className="wallet-section" aria-labelledby="waitlist-heading">
          <h2 id="waitlist-heading">Waitlist</h2>
          <ul className="wallet-list">
            {waiting.map((offer) => (
              <WaitlistCard
                key={offer.id}
                offer={offer}
                clockOffset={queue.data?.clockOffset ?? 0}
                busy={busy}
                action={action}
              />
            ))}
          </ul>
        </section>
      )}
      {!!bookings.length && (
        <details className="wallet-section">
          <summary>Manage bookings</summary>
          <ul className="wallet-list">
            {bookings.map((order) => (
              <li key={order.id} className="wallet-card">
                <strong>{order.title}</strong>
                <p>{rupees(order.amountPaise)} · Confirmed</p>
                {confirm === order.id ? (
                  <>
                    <p>
                      Cancel all seats in this booking and request a full
                      refund? The QR tickets will stop working.
                    </p>
                    <button
                      disabled={!!busy}
                      onClick={() =>
                        void action(
                          order.id,
                          "POST",
                          `/api/v1/orders/${order.id}/cancel`,
                        )
                      }
                    >
                      Confirm cancellation
                    </button>{" "}
                    <button disabled={!!busy} onClick={() => setConfirm("")}>
                      Keep booking
                    </button>
                  </>
                ) : (
                  <button onClick={() => setConfirm(order.id)}>
                    Cancel booking
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {(orders.isError || queue.isError) && (
        <p role="status">
          Booking or waitlist details could not load.{" "}
          <button
            onClick={() => {
              void orders.refetch();
              void queue.refetch();
            }}
          >
            Try again
          </button>
        </p>
      )}
    </>
  );
}

export function GateDirections({ id }: { id: string }) {
  const [routeType, setRouteType] = useState<"standard" | "step-free" | null>(
    null,
  );
  const stepFree = routeType === "step-free";
  const route = useQuery({
    queryKey: ["gate-route", id, stepFree],
    enabled: routeType !== null,
    retry: false,
    queryFn: () =>
      request<{
        metres: number;
        gate: string;
        row: string;
        seatNumber: number;
        illustrative: boolean;
        steps: { instruction: string; kind: string }[];
      }>(`/api/v1/tickets/${id}/directions?stepFree=${stepFree}`),
  });
  function toggle(type: "standard" | "step-free") {
    setRouteType((current) => (current === type ? null : type));
  }
  return (
    <div className="ticket-directions">
      <div className="ticket-actions" role="group" aria-label="Gate directions">
        <button
          aria-expanded={routeType === "step-free"}
          onClick={() => toggle("step-free")}
        >
          Step-free directions
        </button>
        <button
          className="link-button"
          aria-expanded={routeType === "standard"}
          onClick={() => toggle("standard")}
        >
          Standard directions
        </button>
      </div>
      {routeType && (
        <div
          className="directions-panel"
          aria-label={stepFree ? "Step-free route" : "Standard route"}
        >
          {route.isPending ? (
            <p role="status">Loading directions…</p>
          ) : route.isError ? (
            <p role="status">{explain(route.error)}</p>
          ) : (
            <>
              <strong>
                {stepFree ? "Step-free route" : "Standard route"} · Gate{" "}
                {route.data.gate}
              </strong>
              <p>
                About {Math.round(route.data.metres)} m to your row
                {route.data.illustrative ? " · Sample route" : ""}
              </p>
              <ol>
                {route.data.steps.map((step, index) => (
                  <li key={index}>{step.instruction}</li>
                ))}
                <li>
                  Continue along Row {route.data.row} to Seat{" "}
                  {route.data.seatNumber}.
                </li>
              </ol>
            </>
          )}
        </div>
      )}
    </div>
  );
}
