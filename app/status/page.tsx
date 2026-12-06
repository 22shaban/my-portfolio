import type { Metadata } from "next";
import Link from "next/link";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import StatusDashboard from "@/components/status/StatusDashboard";
import { SITE_NAME, SITE_URL } from "@/lib/site-meta";

const TITLE = `Status — ${SITE_NAME}`;
const DESCRIPTION = `Live 24-hour availability and latency for ${SITE_NAME}'s site and services, checked every five minutes from Cloudflare's edge.`;

export const metadata: Metadata = {
  title: "Status",
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/status` },
  openGraph: {
    type: "website",
    url: "/status",
    siteName: SITE_NAME,
    title: TITLE,
    description: DESCRIPTION,
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: TITLE,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/og.png"],
  },
};

export default function StatusPage() {
  return (
    <>
      <Header />
      <main
        id="status"
        className="min-h-svh px-[var(--grid-margin)] pb-[12svh] pt-[max(22svh,128px)]"
      >
        <Link
          href="/"
          className="inline-flex items-center gap-[0.45em] text-xxs text-muted transition-colors duration-300 hover:text-fg"
          data-cursor="BACK"
        >
          <span aria-hidden="true">←</span>
          Back to portfolio
        </Link>

        <p className="label mt-[2em] text-muted">Systems</p>
        <h1 className="display mt-[0.6em] text-l">Status</h1>
        <p className="mt-[1.2em] max-w-[46ch] text-xxs leading-[1.6] text-muted">
          Synthetic checks from Cloudflare&apos;s edge, every five minutes. The
          dashboard reads the last 24 hours and shows the most recent 24
          samples per target.
        </p>

        <div className="mt-[3em]">
          <StatusDashboard />
        </div>
      </main>
      <Footer />
    </>
  );
}
