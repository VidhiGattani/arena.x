// Trusted operator command. A database transaction commits the complete manifest.
import { readFile } from "node:fs/promises";
import postgres from "postgres";
import { z } from "zod";

const geometry = z.record(z.string(), z.unknown()).default({});
const seat = z.object({
  row: z.string().min(1),
  number: z.number().int().positive(),
  x: z.number(),
  y: z.number(),
  z: z.number(),
  distanceM: z.number().nonnegative(),
  angleDeg: z.number(),
  covered: z.boolean(),
  accessible: z.boolean(),
  pricePaise: z.number().int().nonnegative().max(2147483647),
});
const manifest = z
  .object({
    importId: z.string().min(1).max(120),
    title: z.string().min(1),
    startsAt: z.iso.datetime({ offset: true }),
    salesOpenAt: z.iso.datetime({ offset: true }),
    stadium: z.object({ name: z.string().min(1), geometry }),
    sections: z
      .array(
        z.object({
          name: z.string().min(1),
          gate: z.string().min(1),
          geometry,
          seats: z.array(seat).min(1),
        }),
      )
      .min(1),
  })
  .refine(
    (m) => Date.parse(m.salesOpenAt) < Date.parse(m.startsAt),
    "Sales must open before the match starts.",
  );

if (!process.env.DATABASE_URL || !process.argv[2])
  throw new Error("Set DATABASE_URL and pass a match JSON file.");
const m = manifest.parse(JSON.parse(await readFile(process.argv[2], "utf8")));
const extendMatch =
  process.argv[3] === "--add-seats-to" &&
  /^[1-9]\d*$/.test(process.argv[4] ?? "")
    ? Number(process.argv[4])
    : null;
if (process.argv.length > 3 && (!extendMatch || extendMatch > 2147483647))
  throw new Error("Use --add-seats-to followed by a match ID.");
const db = postgres(process.env.DATABASE_URL, { max: 1 });
try {
  await db.begin(async (sql) => {
    await sql`select pg_advisory_xact_lock(94512,0)`;
    const action = extendMatch ? "extend_match" : "import_match";
    const target = extendMatch ? `${m.importId}:${extendMatch}` : m.importId;
    const [done] =
      await sql`select id from audit_log where action=${action} and target=${target}`;
    if (done) {
      console.log("Manifest already imported.");
      return;
    }
    let [venue] = await sql`select id,name from stadiums order by id limit 1`;
    if (venue && venue.name !== m.stadium.name)
      throw new Error(
        "V1 supports one stadium. Venue name differs from the existing catalog.",
      );
    if (!venue && extendMatch)
      throw new Error("The target stadium does not exist.");
    if (!venue)
      [venue] =
        await sql`insert into stadiums(name,geometry) values(${m.stadium.name},${sql.json(m.stadium.geometry)}) returning id,name`;
    const [match] = extendMatch
      ? await sql`select id from matches where id=${extendMatch} and stadium_id=${venue.id} and title=${m.title} and starts_at=${m.startsAt}`
      : await sql`insert into matches(stadium_id,title,starts_at,sales_open_at) values(${venue.id},${m.title},${m.startsAt},${m.salesOpenAt}) returning id`;
    if (!match)
      throw new Error(
        "The target match must match the manifest title, stadium and start time.",
      );
    for (const section of m.sections) {
      let [part] =
        await sql`select id from sections where stadium_id=${venue.id} and name=${section.name}`;
      if (!part)
        [part] =
          await sql`insert into sections(stadium_id,name,gate,geometry) values(${venue.id},${section.name},${section.gate},${sql.json(section.geometry)}) returning id`;
      for (const s of section.seats) {
        let [seat] =
          await sql`select id from seats where section_id=${part.id} and row_label=${s.row} and seat_number=${s.number}`;
        if (!seat)
          [seat] =
            await sql`insert into seats(section_id,row_label,seat_number,x,y,z,distance_m,angle_deg,covered,accessible) values(${part.id},${s.row},${s.number},${s.x},${s.y},${s.z},${s.distanceM},${s.angleDeg},${s.covered},${s.accessible}) returning id`;
        await sql`insert into match_seats(match_id,seat_id,price_paise) values(${match.id},${seat.id},${s.pricePaise}) on conflict do nothing`;
      }
    }
    await sql`insert into audit_log(actor,action,target) values(current_user,${action},${target})`;
    console.log("Imported match", match.id);
  });
} finally {
  await db.end();
}
