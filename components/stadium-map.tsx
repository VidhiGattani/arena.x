"use client";

import { useEffect, useRef } from "react";

export type Position = { x: number; y: number; z: number };
export function hasPosition(p: Position) {
  return [p.x, p.y, p.z].every(Number.isFinite);
}
export function StadiumMap({
  sections,
  active,
  onSelect,
}: {
  sections: { id: number; name: string }[];
  active: number;
  onSelect: (id: number) => void;
}) {
  const arc = (angle: number, r: number) =>
    [200 + Math.sin(angle) * r * 1.5, 125 - Math.cos(angle) * r].join(" ");
  return (
    <figure className="stadium-map">
      <figcaption>
        Stadium map <small>Schematic section layout</small>
      </figcaption>
      <svg viewBox="0 0 400 250" aria-label="Choose a stadium section">
        <ellipse cx="200" cy="125" rx="112" ry="73" fill="#467c51" />
        <ellipse
          cx="200"
          cy="125"
          rx="72"
          ry="44"
          fill="none"
          stroke="#abc399"
          strokeDasharray="3 4"
        />
        <rect x="192" y="108" width="16" height="34" fill="#d9bf88" />
        {sections.map((s, i) => {
          const step = (2 * Math.PI) / sections.length;
          const gap = Math.min(0.015, step / 8);
          const a = i * step + gap,
            b = (i + 1) * step - gap,
            large = b - a > Math.PI ? 1 : 0;
          return (
            <path
              key={s.id}
              role="button"
              tabIndex={0}
              aria-label={s.name}
              aria-pressed={s.id === active}
              onClick={() => onSelect(s.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(s.id);
                }
              }}
              d={`M ${arc(a, 110)} A 165 110 0 ${large} 1 ${arc(b, 110)} L ${arc(b, 83)} A 124.5 83 0 ${large} 0 ${arc(a, 83)} Z`}
              fill={s.id === active ? "#dafa77" : "#77968a"}
              stroke={s.id === active ? "white" : "#203d34"}
              strokeWidth={s.id === active ? 3 : 1}
            >
              <title>{s.name}</title>
            </path>
          );
        })}
      </svg>
    </figure>
  );
}

export function SeatMap({
  seats,
  visible,
  unavailable,
  selected,
  selectedIds,
  select,
}: {
  seats: ({ id: number } & Position)[];
  visible: Set<number>;
  unavailable?: Set<number>;
  selected: number | null;
  selectedIds?: ReadonlySet<number>;
  select: (id: number) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const points = useRef<{ id: number; x: number; y: number }[]>([]);
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const ctx = element.getContext("2d");
    if (!ctx) return;
    const valid = seats.filter(hasPosition);
    function draw() {
      if (!element || !ctx) return;
      const width = element.clientWidth,
        height = element.clientHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      element.width = width * ratio;
      element.height = height * ratio;
      ctx.scale(ratio, ratio);
      let minX = Infinity,
        maxX = -Infinity,
        minZ = Infinity,
        maxZ = -Infinity;
      for (const s of valid) {
        minX = Math.min(minX, s.x);
        maxX = Math.max(maxX, s.x);
        minZ = Math.min(minZ, s.z);
        maxZ = Math.max(maxZ, s.z);
      }
      const scale = Math.min(
        (width - 32) / Math.max(1, maxX - minX),
        (height - 32) / Math.max(1, maxZ - minZ),
      );
      points.current = valid.map((s) => ({
        id: s.id,
        x: width / 2 + (s.x - (minX + maxX) / 2) * scale,
        y: height / 2 + (s.z - (minZ + maxZ) / 2) * scale,
      }));
      for (const p of points.current) {
        ctx.fillStyle = visible.has(p.id) ? "#366646" : "#c3cbc1";
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();
        if (unavailable?.has(p.id)) {
          ctx.strokeStyle = "#7b3c2b";
          ctx.beginPath();
          ctx.moveTo(p.x - 4, p.y - 4);
          ctx.lineTo(p.x + 4, p.y + 4);
          ctx.moveTo(p.x + 4, p.y - 4);
          ctx.lineTo(p.x - 4, p.y + 4);
          ctx.stroke();
        }
        if (p.id === selected || selectedIds?.has(p.id)) {
          ctx.strokeStyle = "#142c22";
          ctx.strokeRect(p.x - 6, p.y - 6, 12, 12);
        }
      }
    }
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(element);
    return () => observer.disconnect();
  }, [seats, visible, selected, selectedIds, unavailable]);
  return (
    <figure className="seat-plan">
      <figcaption>
        Section seats{" "}
        <small>
          Select a dot or choose from the seat list.{" "}
          {unavailable && "Crossed seats are held or sold."}
        </small>
      </figcaption>
      <canvas
        ref={canvas}
        aria-label="Section seat positions"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          let distance = 12;
          let id: null | number = null;
          for (const p of points.current) {
            const d = Math.hypot(
              p.x - e.clientX + rect.left,
              p.y - e.clientY + rect.top,
            );
            if (visible.has(p.id) && d < distance) {
              distance = d;
              id = p.id;
            }
          }
          if (id !== null) select(id);
        }}
      />
    </figure>
  );
}
