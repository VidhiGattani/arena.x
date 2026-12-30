import Link from "next/link";
import { MatchList } from "@/components/catalog";

export default function Home() {
  return (
    <main>
      <div className="hero">
        <div>
          <p className="kicker">CRICKET TICKETING</p>
          <h1>
            Match
            <br />
            <em>centre.</em>
          </h1>
        </div>
        <div className="field" aria-hidden="true">
          <i />
          <b />
        </div>
      </div>
      <section>
        <h2>Match schedule</h2>
        <MatchList />
        <p><Link href="/stadium">Explore the sample stadium →</Link></p>
      </section>
    </main>
  );
}
