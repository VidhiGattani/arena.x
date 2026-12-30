"use client";
import { useState, type FormEvent } from "react";
import { request, explain } from "@/lib/browser-api";
export default function SignIn() {
  const [signup, setSignup] = useState(false),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setMessage("");
    const next = new URL(location.href).searchParams.get("next") ?? "/tickets";
    const dest = new URL(next, location.origin);
    const callbackURL =
      dest.origin === location.origin
        ? dest.href
        : location.origin + "/tickets";
    try {
      await request(
        "/api/auth/" + (signup ? "sign-up" : "sign-in") + "/email",
        "POST",
        {
          email: data.get("email"),
          password: data.get("password"),
          ...(signup ? { name: data.get("name") } : {}),
          callbackURL,
        },
      );
      if (signup)
        setMessage(
          "Check your email for a verification link before signing in.",
        );
      else location.assign(callbackURL);
    } catch (err) {
      setMessage(explain(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main>
      <h1 className="title">{signup ? "Create account" : "Sign in"}</h1>
      <form className="booking-form" onSubmit={submit}>
        {signup && (
          <label>
            Name
            <input name="name" required autoComplete="name" />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            minLength={signup ? 8 : 1}
            required
            autoComplete={signup ? "new-password" : "current-password"}
          />
        </label>
        <button disabled={busy}>{signup ? "Create account" : "Sign in"}</button>
      </form>
      <p role="status">{message}</p>
      <button
        onClick={() => {
          setSignup(!signup);
          setMessage("");
        }}
      >
        {signup ? "Use existing account" : "Create an account"}
      </button>
    </main>
  );
}
