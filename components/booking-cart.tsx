"use client";

import { useState } from "react";
import Link from "next/link";
import { request, explain, RequestError, rupees } from "@/lib/browser-api";

export type Choice = { id: number; name: string; price: number };
export function BookingCart({
  match,
  basket,
  remove,
  onConflict,
}: {
  match: string;
  basket: Choice[];
  remove: (id: number) => void;
  onConflict: () => void;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [login, setLogin] = useState("");
  async function hold() {
    if (busy || !basket.length) return;
    setBusy(true);
    setMessage("");
    setLogin("");
    try {
      const h = await request<{ holdId: string }>(
        "/api/v1/matches/" + match + "/holds",
        "POST",
        { seatIds: basket.map((seat) => seat.id) },
      );
      sessionStorage.removeItem("arenax-seats:" + match);
      location.assign("/checkout/" + h.holdId);
    } catch (error) {
      setMessage(explain(error));
      if (error instanceof RequestError) {
        if (error.status === 401) {
          sessionStorage.setItem(
            "arenax-seats:" + match,
            JSON.stringify(basket),
          );
          setLogin(
            "/sign-in?next=" +
              encodeURIComponent(location.pathname + location.search),
          );
        }
        if (error.code === "SEAT_TAKEN") onConflict();
      }
      setBusy(false);
    }
  }
  return (
    <div className="booking-summary">
      <h2>Your seats{basket.length > 0 && ` (${basket.length})`}</h2>
      {!!basket.length && (
        <ul>
          {basket.map((seat) => (
            <li key={seat.id}>
              <span>
                {seat.name}
                <small>{rupees(seat.price)}</small>
              </span>
              <button
                disabled={busy}
                onClick={() => remove(seat.id)}
                aria-label={`Remove ${seat.name}`}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        className="checkout-action"
        disabled={!basket.length || busy}
        onClick={hold}
      >
        {busy
          ? "Holding seats…"
          : basket.length
            ? "Checkout · " +
              rupees(basket.reduce((sum, seat) => sum + seat.price, 0))
            : "Checkout"}
      </button>
      {basket.length > 0 && (
        <small>Seats are held for 8 minutes at checkout.</small>
      )}
      {message && <p role="status">{message}</p>}
      {message.includes("existing hold") && (
        <Link href="/tickets">Find your active hold</Link>
      )}
      {login && <Link href={login}>Sign in to continue</Link>}
    </div>
  );
}
