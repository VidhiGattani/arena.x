import type { Position } from "./stadium-map";
export type StadiumSeat = Position & { id: number };
export type PricedChair = StadiumSeat & {
  rowLabel: string;
  seatNumber: number;
  pricePaise: number;
  unavailable?: boolean;
};
export type StadiumExplorer = {
  mode: "overview" | "stand" | "seat";
  stands: { id: number; name: string }[];
  chooseStand: (id: number) => void;
  showOverview: () => void;
  showStand: () => void;
};
export type SeatPicking = {
  explorer?: StadiumExplorer;
  booking?: boolean;
  availabilityKnown?: boolean;
  selectedIds?: ReadonlySet<number>;
  chairs: PricedChair[];
  backdropSeats?: StadiumSeat[];
  onPick: (id: number) => void;
};
const blocksPerStand = 8,
  rowsPerBlock = 14,
  chairsPerRow = 12;
export const seatsPerStand = blocksPerStand * rowsPerBlock * chairsPerRow;

export const sampleChairs = Array.from(
  { length: 4 * seatsPerStand },
  (_, i) => {
    const block = Math.floor(i / (rowsPerBlock * chairsPerRow));
    const row = Math.floor(i / chairsPerRow) % rowsPerBlock;
    const chair = i % chairsPerRow;
    const angle =
      (2 * Math.PI * (block + (chair + 1) / (chairsPerRow + 2))) / 32;
    const radius = 68.7 + row * 2.8;
    return {
      id: i + 1,
      section: Math.floor(i / seatsPerStand) + 1,
      pricePaise: row < 4 ? 150000 : row < 9 ? 120000 : 90000,
      rowLabel: String.fromCharCode(65 + row),
      seatNumber: (block % blocksPerStand) * chairsPerRow + chair + 1,
      x: radius * Math.sin(angle),
      z: -radius * Math.cos(angle),
      y: row * 0.85,
    };
  },
);
