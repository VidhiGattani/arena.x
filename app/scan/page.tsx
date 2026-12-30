"use client";
import { useEffect, useRef, useState } from "react";
import { request, explain } from "@/lib/browser-api";
export default function Scanner() {
  const [code, setCode] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [camera, setCamera] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  async function validate(value: string) {
    setBusy(true);
    try {
      await request("/api/v1/tickets/validate", "POST", { code: value });
      setMessage("Admit spectator. Ticket accepted.");
      setCode("");
    } catch (e) {
      setMessage(explain(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!camera || !video.current) return;
    let stopped = false,
      handled = false;
    let stop: (() => void) | undefined;
    const el = video.current;
    void import("@zxing/browser")
      .then(async ({ BrowserQRCodeReader }) => {
        if (stopped) return;
        const reader = new BrowserQRCodeReader();
        const controls = await reader.decodeFromVideoDevice(
          undefined,
          el,
          (result, _error, ctl) => {
            if (!stopped && !handled && result) {
              handled = true;
              ctl.stop();
              setCamera(false);
              void validate(result.getText());
            }
          },
        );
        stop = () => controls.stop();
        if (stopped) stop();
      })
      .catch(() => {
        if (!stopped) {
          setMessage("Camera unavailable. Use a QR scanner or paste the code.");
          setCamera(false);
        }
      });
    return () => {
      stopped = true;
      stop?.();
    };
  }, [camera]);
  return (
    <main>
      <h1 className="title">Gate scanner</h1>
      <p>Scan one ticket per admission.</p>
      <button disabled={busy} onClick={() => setCamera(!camera)}>
        {camera ? "Stop camera" : "Scan with camera"}
      </button>
      {camera && <video ref={video} muted playsInline />}
      <form
        className="booking-form"
        onSubmit={(e) => {
          e.preventDefault();
          void validate(code.trim());
        }}
      >
        <label>
          Ticket code
          <input
            value={code}
            required
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
        <button disabled={busy || camera}>Validate ticket</button>
      </form>
      <p role="status">{message}</p>
    </main>
  );
}
