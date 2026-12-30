"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { Euler, Vector2, Vector3, PerspectiveCamera } from "three";
import type { Position } from "./stadium-map";

import { StadiumOrbit } from "./stadium-orbit";
import { Grandstand, Players } from "./grandstand";

import { BoundaryBoards, StadiumFacade } from "./stadium-details";
import { CricketReplay } from "./cricket-replay";
import { Pitch, Sky, Turf } from "./stadium-surface";
import type { SeatPicking, StadiumSeat, PricedChair } from "./stadium-seats";
function Look({
  picking,
  seat,
  zoom,
  reset,
}: {
  seat: Position;
  picking: boolean;
  zoom: number;
  reset: number;
}) {
  const first = useRef(true);
  const landing = useRef({
    t: 1,
    start: new Vector3(),
    end: new Vector3(),
    fromAim: new Vector3(),
    aim: new Vector3(),
    focus: new Vector3(),
  });
  const { x, y, z } = seat;
  const { camera, gl, invalidate } = useThree();
  useFrame((_, dt) => {
    const flight = landing.current;
    if (flight.t >= 1) return;
    flight.t = Math.min(1, flight.t + Math.min(dt, 0.06) / 1.35);
    const ease = flight.t * flight.t * (3 - 2 * flight.t);
    camera.position.lerpVectors(flight.start, flight.end, ease);
    camera.lookAt(flight.focus.lerpVectors(flight.fromAim, flight.aim, ease));
    invalidate();
  });
  useEffect(() => {
    if (camera instanceof PerspectiveCamera) {
      camera.fov = zoom;
      camera.updateProjectionMatrix();
      invalidate();
    }
  }, [camera, zoom, invalidate]);
  useEffect(() => {
    const el = gl.domElement;
    const flight = landing.current;
    flight.end.set(x, y + 1.15, z);
    if (first.current && camera.position.length() < 15) {
      flight.start.set(x * 1.14, y + 16, z * 1.14);
      flight.fromAim.set(0, 0, 0);
    } else {
      flight.start.copy(camera.position);
      camera
        .getWorldDirection(flight.fromAim)
        .multiplyScalar(30)
        .add(camera.position);
    }
    first.current = false;
    flight.aim.set(0, 0, 0);
    if (picking) {
      const distance = Math.hypot(x, z) || 1;
      flight.end.set(x - (18 * x) / distance, y + 8, z - (18 * z) / distance);
      flight.aim.set(x, y + 0.5, z);
    }
    flight.t = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 1
      : 0;
    camera.position.copy(flight.t === 1 ? flight.end : flight.start);
    camera.lookAt(flight.t === 1 ? flight.aim : flight.fromAim);
    invalidate();
    const rotation = new Euler().setFromQuaternion(camera.quaternion, "YXZ");
    function down(e: PointerEvent) {
      flight.t = 1;
      flight.end.copy(camera.position);
      rotation.setFromQuaternion(camera.quaternion, "YXZ");
      invalidate();
      el.setPointerCapture(e.pointerId);
    }
    function move(e: PointerEvent) {
      if (!el.hasPointerCapture(e.pointerId)) return;
      rotation.y -= e.movementX * 0.004;
      rotation.x = Math.max(
        -1.45,
        Math.min(1.45, rotation.x - e.movementY * 0.004),
      );
      camera.quaternion.setFromEuler(rotation);
      invalidate();
    }
    function key(e: KeyboardEvent) {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key))
        return;
      e.preventDefault();
      flight.t = 1;
      flight.end.copy(camera.position);
      rotation.setFromQuaternion(camera.quaternion, "YXZ");
      rotation.y +=
        (Number(e.key === "ArrowLeft") - Number(e.key === "ArrowRight")) * 0.09;
      rotation.x = Math.max(
        -1.45,
        Math.min(
          1.45,
          rotation.x +
            (Number(e.key === "ArrowUp") - Number(e.key === "ArrowDown")) *
              0.07,
        ),
      );
      camera.quaternion.setFromEuler(rotation);
      invalidate();
    }
    el.tabIndex = 0;
    el.setAttribute(
      "aria-label",
      "Simulated seat view. Use arrow keys to look around.",
    );
    el.addEventListener("keydown", key);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    return () => {
      el.removeEventListener("keydown", key);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
    };
  }, [x, y, z, reset, picking, camera, gl, invalidate]);
  return null;
}
export default function Scene({
  seat,
  picking,
}: {
  seat: StadiumSeat;
  picking: SeatPicking;
}) {
  const [localBrowse, setBrowsing] = useState(false);
  const explorer = picking.explorer;
  const overview = explorer?.mode === "overview";
  const browsing = explorer ? explorer.mode === "stand" : localBrowse;
  const [zoom, setZoom] = useState(62),
    [reset, setReset] = useState(0);
  const [hoverStand, setHoverStand] = useState<number | null>(null);
  const [hoverChair, setHoverChair] = useState<PricedChair | null>(null);
  const standAt = (chair: StadiumSeat) => {
    const angle = (Math.atan2(chair.x, -chair.z) + 2 * Math.PI) % (2 * Math.PI);
    return explorer?.stands[Math.floor(angle / (Math.PI / 2))];
  };
  function clearHover() {
    setHoverChair(null);
    setHoverStand(null);
  }
  useEffect(() => {
    clearHover();
  }, [overview, browsing, seat.id, zoom, reset]);
  const hoveredName = overview
    ? explorer?.stands.find((s) => s.id === hoverStand)?.name
    : undefined;
  const [showAvailability, setShowAvailability] = useState(false);
  const [replay, setReplay] = useState(0);
  const [playing, setPlaying] = useState(false);
  const radius = 80;
  const inner = radius * 0.84;
  const profile = [new Vector2(inner, 0)];
  for (let i = 1; i <= 14; i++) {
    const r = inner + radius * 0.035 * i;
    const h = i * 0.85;
    profile.push(
      new Vector2(r, profile[profile.length - 1].y),
      new Vector2(r, h),
    );
  }
  return (
    <>
      <div className="seat-pick-tools">
        {explorer && !overview && (
          <button onClick={explorer.showOverview}>Whole stadium</button>
        )}
        {!picking.booking && !overview && (!explorer || !browsing) && (
          <button
            aria-pressed={browsing}
            onClick={() =>
              explorer ? explorer.showStand() : setBrowsing(!browsing)
            }
          >
            {browsing ? "Return to seat" : "Pick a seat in 3D"}
          </button>
        )}
        <span>
          {overview
            ? "Choose a stand on the map or from the list."
            : browsing
              ? picking.booking
                ? "Click a marked seat to select it, or a gray seat to preview."
                : "Choose a chair to see its view."
              : "You’re looking toward the pitch from your seat."}
        </span>
      </div>
      <div
        className={hoverChair || hoveredName ? "scene has-hit" : "scene"}
        onPointerLeave={clearHover}
        onPointerDownCapture={clearHover}
        onWheelCapture={clearHover}
      >
        {(hoveredName || (!overview && hoverChair)) && (
          <div role="tooltip" className="stadium-tooltip">
            {hoveredName ||
              (hoverChair && (
                <>
                  <strong>
                    Row {hoverChair.rowLabel} · Seat {hoverChair.seatNumber}
                  </strong>
                  <small>
                    {picking.booking && !hoverChair.unavailable
                      ? picking.selectedIds?.has(hoverChair.id)
                        ? "Selected"
                        : picking.availabilityKnown
                          ? "Available"
                          : "Availability unknown"
                      : hoverChair.unavailable
                        ? "Unavailable"
                        : explorer && !picking.booking
                          ? "Sample price"
                          : "Price"}{" "}
                    ·{" "}
                    {new Intl.NumberFormat("en-IN", {
                      style: "currency",
                      currency: "INR",
                      minimumFractionDigits: 0,
                    }).format(hoverChair.pricePaise / 100)}
                  </small>
                  {picking.booking && (
                    <small>
                      {hoverChair.unavailable
                        ? "Click to preview only"
                        : picking.selectedIds?.has(hoverChair.id)
                          ? "Click to remove"
                          : "Click to select and preview"}
                    </small>
                  )}
                </>
              ))}
          </div>
        )}
        <Canvas
          shadows
          frameloop="demand"
          dpr={[1, 1.5]}
          camera={{ fov: 62, near: 0.05, far: 1500 }}
        >
          <color attach="background" args={["#bfdbe0"]} />
          <directionalLight
            castShadow
            position={[-75, 105, 54]}
            intensity={2.8}
            color="#fff0d5"
            shadow-mapSize={[1536, 1536]}
            shadow-camera-left={-125}
            shadow-camera-right={125}
            shadow-camera-top={125}
            shadow-camera-bottom={-125}
            shadow-camera-far={330}
            shadow-normalBias={0.16}
            shadow-bias={-0.0002}
          />
          <Sky />
          {overview && explorer ? (
            <StadiumOrbit
              explorer={explorer}
              hovered={hoverStand}
              onHover={setHoverStand}
            />
          ) : (
            <Look picking={browsing} seat={seat} zoom={zoom} reset={reset} />
          )}
          <Grandstand
            showAvailability={!!picking.booking && showAvailability}
            onHover={(chair) => {
              if (overview)
                setHoverStand(chair ? (standAt(chair)?.id ?? null) : null);
              else setHoverChair(chair);
            }}
            selected={seat.id}
            picking={{
              chairs: picking.chairs,
              selectedIds: picking.selectedIds,
              booking: picking.booking,
              backdropSeats: picking.backdropSeats,
              availabilityKnown: picking.availabilityKnown,
              onPick: (id) => {
                if (overview && explorer) {
                  const chair = picking.chairs.find((s) => s.id === id);
                  if (chair) {
                    const angle =
                      (Math.atan2(chair.x, -chair.z) + 2 * Math.PI) %
                      (2 * Math.PI);
                    explorer.chooseStand(
                      explorer.stands[Math.floor(angle / (Math.PI / 2))].id,
                    );
                  }
                  return;
                }
                picking.onPick(id);
                if (!picking.booking) {
                  setBrowsing(false);
                  setReset((n) => n + 1);
                }
              },
            }}
          />
          <Players />
          <StadiumFacade />
          <BoundaryBoards />
          {playing && (
            <CricketReplay key={replay} onFinish={() => setPlaying(false)} />
          )}
          <hemisphereLight args={["#d8e8ff", "#8c8269", 1.65]} />
          <fog
            attach="fog"
            args={["#cee0de", overview ? 480 : 170, overview ? 1100 : 380]}
          />
          <mesh
            receiveShadow
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, -0.22, 0]}
          >
            <planeGeometry args={[1800, 1800]} />
            <meshStandardMaterial color="#879887" />
          </mesh>
          <mesh
            receiveShadow
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, -0.2, 0]}
          >
            <ringGeometry args={[105, 120, 128]} />
            <meshStandardMaterial color="#b5b1a5" />
          </mesh>
          <Turf radius={inner} />
          <mesh position={[0, 0.018, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[inner - 2.15, inner - 1.92, 96]} />
            <meshStandardMaterial color="ivory" />
          </mesh>
          {Array.from({ length: 6 }, (_, i) => {
            const a = (Math.PI * i) / 3;
            return (
              <group
                key={i}
                position={[112 * Math.sin(a), 0, 112 * Math.cos(a)]}
                rotation={[0, a, 0]}
              >
                <mesh position={[0, 14, 0]}>
                  <cylinderGeometry args={[0.3, 0.65, 28, 8]} />
                  <meshStandardMaterial color="#485957" />
                </mesh>
                <mesh position={[0, 28, 0]}>
                  <boxGeometry args={[7, 2, 0.9]} />
                  <meshStandardMaterial color="#fff6da" />
                </mesh>
              </group>
            );
          })}
          <Pitch />
          {[-1, 1].map((end) => (
            <mesh
              key={end}
              position={[0, 0.032, end * 8.84]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <planeGeometry args={[3.05, 0.09]} />
              <meshStandardMaterial color="ivory" />
            </mesh>
          ))}
          {[-1, 1].map((end) => (
            <group key={end} position={[0, 0, end * 10.06]}>
              {[-0.09, 0, 0.09].map((x) => (
                <mesh key={x} position={[x, 0.355, 0]}>
                  <cylinderGeometry args={[0.02, 0.02, 0.71, 6]} />
                  <meshStandardMaterial color="ivory" />
                </mesh>
              ))}
            </group>
          ))}
          <mesh receiveShadow>
            <latheGeometry args={[profile, 96]} />
            <meshStandardMaterial color="#9a9c8c" side={2} />
          </mesh>
        </Canvas>
      </div>
      {picking.booking && !overview && (
        <ul className="seat-legend" aria-label="3D seat status">
          <li>
            <span
              data-color={picking.availabilityKnown ? "available" : "unknown"}
            >
              {picking.availabilityKnown ? "●" : "?"}
            </span>
            {picking.availabilityKnown ? "Available" : "Availability unknown"}
          </li>
          <li>
            <span data-color="selected">✓</span>Selected
          </li>
          <li>
            <span data-color="unavailable">×</span>Unavailable · preview only
          </li>
        </ul>
      )}
      <div className="view-tools stadium-toolbar">
        <span>
          {overview
            ? "Drag to rotate · Scroll or pinch to zoom"
            : "Drag or use arrow keys to look around"}
        </span>
        <button
          onClick={() => {
            if (playing) {
              setPlaying(false);
            } else {
              setReplay((n) => n + 1);
              setPlaying(true);
            }
          }}
        >
          {playing ? "Stop replay" : "Play delivery replay"}
        </button>
        {picking.booking && !overview && (
          <button
            aria-pressed={showAvailability}
            onClick={() => setShowAvailability((v) => !v)}
          >
            Seat colors
          </button>
        )}
        {!overview && (
          <>
            <label>
              Zoom{" "}
              <input
                aria-label="Zoom"
                type="range"
                min="34"
                max="78"
                value={112 - zoom}
                onChange={(e) => setZoom(112 - Number(e.target.value))}
              />
            </label>
            <button
              onClick={() => {
                setBrowsing(false);
                setZoom(62);
                setReset((n) => n + 1);
              }}
            >
              Reset view
            </button>
          </>
        )}
      </div>
    </>
  );
}
