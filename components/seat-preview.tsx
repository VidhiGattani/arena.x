"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useState, type ReactNode } from "react";
import { hasPosition, type Position } from "./stadium-map";

import type { SeatPicking, StadiumSeat } from "./stadium-seats";
const Scene = dynamic(() => import("./stadium-scene"), {
  ssr: false,
  loading: () => <p>Loading 3D view…</p>,
});
function Overhead({ seat }: { seat: Position }) {
  const extent = Math.max(Math.abs(seat.x), Math.abs(seat.z), 12) * 1.2;
  return (
    <>
      <p>2D seat view · The line points from your seat to the pitch.</p>
      <svg
        viewBox={[-extent, -extent, 2 * extent, 2 * extent].join(" ")}
        width="100%"
        height="200"
        role="img"
        aria-label="Seat position relative to the pitch"
      >
        <rect x="-1.5" y="-10" width="3" height="20" fill="#c49e65" />
        <line
          x1={seat.x}
          y1={seat.z}
          x2="0"
          y2="0"
          stroke="#47724d"
          strokeWidth={extent / 60}
        />
        <circle cx={seat.x} cy={seat.z} r={extent / 20} fill="#213f34" />
      </svg>
    </>
  );
}
class Boundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
export function SeatPreview({
  seat,
  picking,
  initialOpen = false,
  label,
  controls,
  quickContent,
}: {
  seat: StadiumSeat;
  picking: SeatPicking;
  initialOpen?: boolean;
  label?: string;
  controls?: ReactNode;
  quickContent?: ReactNode;
}) {
  const [open, setOpen] = useState(initialOpen);
  const [flat, setFlat] = useState(false);
  const [supports3D, setSupports3D] = useState<boolean | null>(null);
  const quick = quickContent !== undefined;
  useEffect(() => {
    if (open && !quick && supports3D === null) {
      const context = document.createElement("canvas").getContext("webgl2");
      setSupports3D(Boolean(context));
      context?.getExtension("WEBGL_lose_context")?.loseContext();
    }
  }, [open, quick, supports3D]);
  if (!hasPosition(seat)) return <p>Seat coordinates are unavailable.</p>;
  return (
    <div>
      {!initialOpen && (
        <button onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? "Close preview" : "Preview seat view"}
        </button>
      )}
      {open && (
        <section className={controls ? "preview explorer-preview" : "preview"}>
          <div className="preview-heading">
            <div>
              {!controls && <p className="kicker">SEAT PREVIEW</p>}
              <h3>{quick ? "Quick pick" : "Simulated view"}</h3>
            </div>
            {label && <strong aria-live="polite">{label}</strong>}
          </div>
          {!controls && (
            <p>Illustrative stadium · Seat views use a seated eye height.</p>
          )}
          <div className={controls ? "explorer-layout" : undefined}>
            <div className={controls ? "explorer-viewer" : undefined}>
              {quick ? (
                quickContent
              ) : (
                <>
                  {picking.booking && picking.explorer?.mode === "seat" && (
                    <button
                      className="checkout-action back-to-seats"
                      onClick={picking.explorer.showStand}
                    >
                      <span aria-hidden="true">← </span>Back to seats
                    </button>
                  )}
                  {controls && !supports3D && supports3D !== null && (
                    <p role="status">
                      3D is unavailable. Use the stand and seat menus or the 2D
                      map.
                    </p>
                  )}

                  {!controls && supports3D && (
                    <button onClick={() => setFlat(!flat)}>
                      {flat ? "Show 3D view" : "Show 2D view"}
                    </button>
                  )}
                  {supports3D === null ? (
                    <p>Opening stadium…</p>
                  ) : flat || !supports3D ? (
                    picking.explorer && picking.explorer.mode !== "seat" ? (
                      <p>Choose a seat to see its sightline.</p>
                    ) : (
                      <Overhead seat={seat} />
                    )
                  ) : (
                    <Boundary fallback={<Overhead seat={seat} />}>
                      <Scene seat={seat} picking={picking} />
                    </Boundary>
                  )}
                </>
              )}
            </div>
            {controls && (
              <aside aria-label="Choose your seat">
                {controls}
                {!quick &&
                  supports3D &&
                  (flat || picking.explorer?.mode === "seat") && (
                    <button
                      className="view-toggle"
                      onClick={() => setFlat(!flat)}
                    >
                      {flat ? "Show 3D view" : "Show 2D view"}
                    </button>
                  )}
              </aside>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
