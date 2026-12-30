import { z } from "zod";
import postgres from "postgres";
import { getSecrets, required } from "@/lib/config";
export class BookingError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export function reject(status: number, code: string, message: string): never {
  throw new BookingError(status, code, message);
}
export const ids = z
  .array(z.number().int().positive().max(2147483647))
  .min(1)
  .max(6)
  .refine((s) => new Set(s).size === s.length);
export type Tx = postgres.TransactionSql;
let pool: ReturnType<typeof postgres> | undefined;
export async function database() {
  const s = await getSecrets();
  pool ??= postgres(required(s.DATABASE_URL, "DATABASE_URL"), {
    max: 5,
    prepare: false,
  });
  return pool;
}
export async function lockMatch(tx: Tx, id: number) {
  await tx`select pg_advisory_xact_lock(94511,${id}::integer)`;
}
