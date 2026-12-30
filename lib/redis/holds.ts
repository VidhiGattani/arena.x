import { Redis as Upstash } from "@upstash/redis";
import Redis from "ioredis";
import { getSecrets, required } from "@/lib/config";
import { reject } from "@/lib/booking/common";
let local: Redis | undefined;
async function run<T>(
  script: string,
  keys: string[],
  args: (string | number)[] = [],
): Promise<T> {
  const s = await getSecrets();
  if (s.REDIS_URL) {
    local ??= new Redis(s.REDIS_URL, {
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
    });
    return (await local.eval(script, keys.length, ...keys, ...args)) as T;
  }
  const client = new Upstash({
    url: required(s.UPSTASH_REDIS_REST_URL, "Redis URL"),
    token: required(s.UPSTASH_REDIS_REST_TOKEN, "Redis token"),
    automaticDeserialization: false,
  });
  return (await client.eval(script, keys, args)) as T;
}
export type Hold = {
  holdId: string;
  userId: string;
  matchId: number;
  seatIds: number[];
  expiresAt: number;
  amountPaise: number;
  waitlistOffer?:boolean;
};
const info = (id: string) => "holdinfo:" + id;
const seatKey = (m: number, s: number) => "hold:" + m + ":" + s;
const keys = (h: Hold) => [
  info(h.holdId),
  "userhold:" + h.userId,
  "holds:" + h.matchId,
  ...h.seatIds.map((s) => seatKey(h.matchId, s)),
];
export async function limit(user: string, action: string) {
  const n = await run<number>(
    "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],60) end; return n",
    ["rate:" + action + ":" + user],
  );
  if (n > 30) reject(429, "RATE_LIMIT", "Please try again in a minute.");
}
export async function reserve(h: Hold) {
  const result = await run<number>(
    `
 if redis.call('EXISTS',KEYS[2])==1 then return -1 end
 for i=4,#KEYS do if redis.call('EXISTS',KEYS[i])==1 then return 0 end end
 redis.call('PSETEX',KEYS[1],ARGV[2],ARGV[1])
 redis.call('PSETEX',KEYS[2],ARGV[2],ARGV[3])
 for i=4,#KEYS do redis.call('PSETEX',KEYS[i],ARGV[2],ARGV[3]); redis.call('ZADD',KEYS[3],ARGV[4],ARGV[i+1]) end
 return 1`,
    keys(h),
    [
      JSON.stringify(h),
      Math.max(1, h.expiresAt - Date.now()),
      h.holdId,
      h.expiresAt,
      ...h.seatIds,
    ],
  );
  if (result === -1)
    reject(409, "ACTIVE_HOLD", "Finish or release your existing hold first.");
  if (result !== 1)
    reject(409, "SEAT_TAKEN", "One or more seats are already held.");
}
export async function readHold(id: string) {
  const raw = await run<string | null>("return redis.call('GET',KEYS[1])", [
    info(id),
  ]);
  return raw ? (JSON.parse(raw) as Hold) : null;
}
export async function activeHold(user: string) {
  const id = await run<string | null>("return redis.call('GET',KEYS[1])", [
    "userhold:" + user,
  ]);
  if (!id) return null;
  const h = await readHold(id);
  return h?.userId === user && h.expiresAt > Date.now() ? h : null;
}
export async function ownedHold(id: string, user: string) {
  const h = await readHold(id);
  if (!h || h.expiresAt <= Date.now() || h.userId !== user)
    reject(404, "HOLD_UNAVAILABLE", "Hold expired or unavailable.");
  return h;
}
export async function release(h: Hold) {
  await run(
    `if redis.call('GET',KEYS[2])==ARGV[1] then redis.call('DEL',KEYS[2]) end
 redis.call('DEL',KEYS[1])
 for i=4,#KEYS do if redis.call('GET',KEYS[i])==ARGV[1] then redis.call('DEL',KEYS[i]);redis.call('ZREM',KEYS[3],ARGV[i-2]) end end return 1`,
    keys(h),
    [h.holdId, ...h.seatIds],
  );
}
export async function owners(match: number, seats: number[]) {
  return run<(string | null)[]>(
    "return redis.call('MGET',unpack(KEYS))",
    seats.map((s) => seatKey(match, s)),
  );
}
export async function heldIds(match: number) {
  return (
    await run<string[]>(
      "redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',ARGV[1]);return redis.call('ZRANGE',KEYS[1],0,-1)",
      ["holds:" + match],
      [Date.now()],
    )
  ).map(Number);
}
export async function extend(h: Hold) {
  const updated = {
    ...h,
    expiresAt: Math.max(h.expiresAt, Date.now() + 8 * 60_000),
  };
  const ok = await run<number>(
    `if redis.call('GET',KEYS[2])~=ARGV[1] then return 0 end
 for i=4,#KEYS do if redis.call('GET',KEYS[i])~=ARGV[1] then return 0 end end
 redis.call('PSETEX',KEYS[1],ARGV[3],ARGV[2]);redis.call('PEXPIRE',KEYS[2],ARGV[3])
 for i=4,#KEYS do redis.call('PEXPIRE',KEYS[i],ARGV[3]);redis.call('ZADD',KEYS[3],ARGV[4],ARGV[i+1]) end return 1`,
    keys(h),
    [
      h.holdId,
      JSON.stringify(updated),
      updated.expiresAt - Date.now(),
      updated.expiresAt,
      ...h.seatIds,
    ],
  );
  if (!ok) reject(409, "HOLD_EXPIRED", "This hold expired.");
  return updated;
}
