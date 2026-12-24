import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = { title: "Seats — Event signup", description: "Create a guest list with an automatic waitlist." };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>
    <header className="mast wrap">
      <Link className="brand" href="/" aria-label="Seats home">
        <svg width="36" height="36" viewBox="0 0 36 36" fill="currentColor" aria-hidden="true">
          <path d="M6 15V9a6 6 0 0 1 6-6h12a6 6 0 0 1 6 6v6a6 6 0 0 0-5 6H11a6 6 0 0 0-5-6Z"/>
          <path d="M2 21a3.3 3.3 0 0 1 6.6 0v2h18.8v-2a3.3 3.3 0 0 1 6.6 0v4a4 4 0 0 1-4 4v4h-4v-4H10v4H6v-4a4 4 0 0 1-4-4Z"/>
        </svg>Seats
      </Link>
      <span className="tagline">Event signups, simplified.</span>
    </header>
    <main className="wrap">{children}</main>
  </body></html>;
}
