import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import { getSecrets, required } from "@/lib/config";
function connect(url: string) {
  return drizzle(postgres(url, { max: 5, prepare: false }), { schema });
}
let database: Promise<ReturnType<typeof connect>> | undefined;
export function getDb() {
  if (!database) {
    database = getSecrets().then(s => connect(required(s.DATABASE_URL, "DATABASE_URL")))
      .catch((error: unknown) => { database = undefined; throw error; });
  }
  return database;
}
