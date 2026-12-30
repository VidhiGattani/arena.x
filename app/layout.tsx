import Link from "next/link";
import type { ReactNode } from "react";
import { CatalogProvider } from "@/components/catalog";
import "./style.css";

export const metadata = {
  title: "ArenaX | Match centre",
  description: "Browse cricket matches and explore stadium seats.",
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header>
          <nav>
            <Link className="brand" href="/">
              Arena<span>X</span>
            </Link>
            <div className="nav-links">
              <Link href="/">Matches</Link>
              <Link href="/tickets">My tickets</Link>
              <Link href="/sign-in">Sign in</Link>
            </div>
          </nav>
        </header>
        <CatalogProvider>{children}</CatalogProvider>
      </body>
    </html>
  );
}
