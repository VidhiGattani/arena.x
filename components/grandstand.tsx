"use client";
import { useLayoutEffect, useRef } from "react";
import { Color, InstancedMesh, Object3D } from "three";

import {
  sampleChairs,
  type PricedChair,
  type SeatPicking,
} from "./stadium-seats";
import { hasPosition } from "./stadium-map";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { useMemo, useEffect } from "react";

type ChairHover = (chair: PricedChair | null) => void;
function ChairRows({
  onHover,
  backdrop,
  back,
  chairs,
  onPick,
  selected,
  selectedIds,
  availabilityKnown,
  booking,
}: {
  back: boolean;
  selected: number;
  onHover?: ChairHover;
  backdrop?: boolean;
} & SeatPicking) {
  const mesh = useRef<InstancedMesh>(null);
  const shape = useMemo(
    () =>
      new RoundedBoxGeometry(
        0.8,
        back ? 0.64 : 0.16,
        back ? 0.14 : 0.72,
        1,
        0.07,
      ),
    [back],
  );
  useEffect(() => () => shape.dispose(), [shape]);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const transform = new Object3D(),
      color = new Color();
    chairs.forEach((s, i) => {
      const a = Math.atan2(s.x, s.z);
      transform.position.set(
        s.x + (back ? 0.32 : 0) * Math.sin(a),
        s.y + (back ? 0.72 : 0.4),
        s.z + (back ? 0.32 : 0) * Math.cos(a),
      );
      transform.rotation.set(back ? 0.12 : 0, a, 0);
      transform.updateMatrix();
      m.setMatrixAt(i, transform.matrix);
      const chosen = selectedIds?.has(s.id) ?? s.id === selected;
      color.set(
        s.unavailable
          ? "#747879"
          : chosen
            ? "#ffdc52"
            : booking
              ? availabilityKnown
                ? "#35ba81"
                : "#8c9b9a"
              : ["#197084", "#deac54", "#358479", "#ae6356"][
                  Math.floor(((a + Math.PI) * 8) / Math.PI) % 4
                ],
      );
      if (!chosen)
        color.multiplyScalar(
          (backdrop ? 0.81 : 1) * (0.84 + ((i * 7) % 13) / 50),
        );
      m.setColorAt(i, color);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [
    chairs,
    back,
    selected,
    selectedIds,
    availabilityKnown,
    booking,
    backdrop,
  ]);
  return (
    <instancedMesh
      receiveShadow
      ref={mesh}
      geometry={shape}
      args={[shape, undefined, chairs.length]}
      onPointerMove={
        onHover &&
        ((e) => {
          e.stopPropagation();
          onHover(
            !e.buttons && e.instanceId !== undefined
              ? chairs[e.instanceId]
              : null,
          );
        })
      }
      onPointerOut={onHover && (() => onHover(null))}
      onClick={
        !backdrop
          ? (e) => {
              e.stopPropagation();
              if (e.delta <= 4 && e.instanceId !== undefined)
                onPick(chairs[e.instanceId].id);
            }
          : undefined
      }
    >
      <meshStandardMaterial roughness={0.52} />
    </instancedMesh>
  );
}
function DecorativeChairs({
  catalog,
}: {
  catalog: SeatPicking["backdropSeats"];
}) {
  const chairs = useMemo(() => {
    const occupied = new Set<string>();
    for (const seat of catalog ?? []) {
      if (!hasPosition(seat)) continue;
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++)
          occupied.add(`${Math.floor(seat.x) + dx}:${Math.floor(seat.z) + dz}`);
    }
    return sampleChairs.filter(
      (seat) => !occupied.has(`${Math.floor(seat.x)}:${Math.floor(seat.z)}`),
    );
  }, [catalog]);
  return (
    <>
      <ChairRows
        backdrop
        back={false}
        chairs={chairs}
        selected={0}
        onPick={() => {}}
      />
      <ChairRows backdrop back chairs={chairs} selected={0} onPick={() => {}} />
    </>
  );
}
function BookableMarkers({
  chairs,
  selectedIds,
}: {
  chairs: PricedChair[];
  selectedIds?: ReadonlySet<number>;
}) {
  const markers = useMemo(
    () => chairs.filter((seat) => !seat.unavailable),
    [chairs],
  );
  const mesh = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const target = mesh.current;
    if (!target) return;
    const marker = new Object3D();
    const color = new Color();
    markers.forEach((seat, index) => {
      const a = Math.atan2(seat.x, seat.z);
      marker.position.set(
        seat.x + 0.3 * Math.sin(a),
        seat.y + 1.08,
        seat.z + 0.3 * Math.cos(a),
      );
      marker.updateMatrix();
      target.setMatrixAt(index, marker.matrix);
      target.setColorAt(
        index,
        color.set(selectedIds?.has(seat.id) ? "#ffdc52" : "#47ee96"),
      );
    });
    target.instanceMatrix.needsUpdate = true;
    if (target.instanceColor) target.instanceColor.needsUpdate = true;
    target.computeBoundingSphere();
  }, [markers, selectedIds]);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, markers.length]}>
      <sphereGeometry args={[0.095, 8, 6]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

export function Grandstand({
  picking,
  onHover,
  selected,
  showAvailability,
}: {
  showAvailability: boolean;
  picking: SeatPicking;
  onHover: ChairHover;
  selected: number;
}) {
  const chairs = useMemo(
    () => picking.chairs.filter(hasPosition),
    [picking.chairs],
  );
  return (
    <>
      {picking.booking && <DecorativeChairs catalog={picking.backdropSeats} />}
      {picking.booking && picking.availabilityKnown && !!chairs.length && (
        <BookableMarkers chairs={chairs} selectedIds={picking.selectedIds} />
      )}
      <ChairRows
        back={false}
        chairs={chairs}
        selected={selected}
        onHover={onHover}
        booking={showAvailability}
        availabilityKnown={picking.availabilityKnown}
        selectedIds={picking.selectedIds}
        onPick={picking.onPick}
      />
      <ChairRows
        back
        chairs={chairs}
        selected={selected}
        onHover={onHover}
        booking={showAvailability}
        availabilityKnown={picking.availabilityKnown}
        selectedIds={picking.selectedIds}
        onPick={picking.onPick}
      />
      {Array.from({ length: 24 }, (_, i) => {
        const a = (i * Math.PI) / 12;
        return (
          <group key={i} rotation={[0, a, 0]}>
            <mesh position={[0, 12.2, 104]}>
              <cylinderGeometry args={[0.25, 0.4, 17, 8]} />
              <meshStandardMaterial color="#485e67" />
            </mesh>
            <mesh
              castShadow
              receiveShadow
              position={[0, 20.7, 96]}
              rotation={[0.09, 0, 0]}
            >
              <boxGeometry args={[24, 0.42, 19]} />
              <meshStandardMaterial color="#e9e2ce" />
            </mesh>
            {[-7, 7].map((x) => (
              <group key={x} position={[x, 0, 0]}>
                <mesh position={[0, 18.5, 96]} rotation={[-1.29, 0, 0]}>
                  <cylinderGeometry args={[0.09, 0.09, 19, 6]} />
                  <meshStandardMaterial color="#67757b" />
                </mesh>
                <mesh position={[0, 20, 96]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.1, 0.1, 19, 6]} />
                  <meshStandardMaterial color="#8b9493" />
                </mesh>
              </group>
            ))}
            <mesh position={[0, 19.9, 87]}>
              <boxGeometry args={[22.6, 0.8, 0.5]} />
              <meshStandardMaterial color="#375c68" />
            </mesh>
          </group>
        );
      })}
    </>
  );
}
const fielders = [
  [0, 9],
  [1, -12],
  [-5, -16],
  [18, 7],
  [-21, -5],
  [32, -30],
  [-36, 22],
  [4, 46],
  [-42, -25],
  [35, 18],
  [0, -21],
];
export function Players() {
  return (
    <>
      {fielders.map(([x, z], i) => (
        <group
          key={i}
          position={[x, 0, z]}
          rotation={[0, Math.atan2(-x, -z), 0]}
        >
          <mesh position={[0, 0.46, 0]}>
            <boxGeometry args={[0.34, 0.88, 0.22]} />
            <meshStandardMaterial color="#283d53" />
          </mesh>
          <mesh castShadow position={[0, 1.12, 0]}>
            <capsuleGeometry args={[0.22, 0.33, 3, 8]} />
            <meshStandardMaterial color={i < 2 ? "#f0b33b" : "#347bbb"} />
          </mesh>
          <mesh position={[0, 1.67, 0]}>
            <sphereGeometry args={[0.145, 8, 6]} />
            <meshStandardMaterial color="#98694a" />
          </mesh>
          <mesh
            position={[0, 0.04, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={[0.32, 0.65, 1]}
          >
            <circleGeometry args={[1, 12]} />
            <meshBasicMaterial color="#557043" />
          </mesh>
        </group>
      ))}
    </>
  );
}
