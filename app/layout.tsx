import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "./globals.css";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import SmoothScroll from "@/components/providers/SmoothScroll";
import CustomCursor from "@/components/ui/CustomCursor";
import WebGLStage from "@/components/webgl/WebGLStage";
import { SITE_URL, SITE_NAME, SITE_TITLE, SITE_TAGLINE } from "@/lib/site-meta";

const TITLE = SITE_TITLE;
const DESCRIPTION =
  "Shaban Shaikh — Cloud, DevOps & Infrastructure Engineer in Mumbai building reliable, automated platforms with AWS, Kubernetes, Terraform and CI/CD.";

// Blank, missing and whitespace-only values all disable GA, so CI and local
// builds stay network-silent. Vercel sets the real measurement ID.
const gaId = process.env.NEXT_PUBLIC_GA_ID?.trim();

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: TITLE,
    template: `%s — ${SITE_NAME}`,
  },
  description: DESCRIPTION,
  applicationName: SITE_NAME,
  authors: [{ name: SITE_NAME, url: SITE_URL }],
  creator: SITE_NAME,
  keywords: [
    "Shaban Shaikh",
    "cloud engineer",
    "infrastructure engineer",
    "DevOps",
    "platform engineering",
    "Kubernetes",
    "Terraform",
    "AWS",
    "CI/CD",
    "Mumbai",
  ],
  alternates: { canonical: "/" },
  icons: {
    icon: [
      { url: "/icons/v2/icon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/icons/v2/icon-96.png", sizes: "96x96", type: "image/png" },
      { url: "/icons/v2/icon-144.png", sizes: "144x144", type: "image/png" },
      { url: "/icons/v2/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    shortcut: ["/favicon.ico"],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    url: "/",
    siteName: SITE_NAME,
    title: TITLE,
    description: SITE_TAGLINE,
    locale: "en_US",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: SITE_TITLE,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: SITE_TAGLINE,
    images: ["/og.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large" },
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e8e5df" },
    { media: "(prefers-color-scheme: dark)", color: "#050505" },
  ],
};

const personSchema = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: SITE_NAME,
  jobTitle: "Cloud, DevOps & Infrastructure Engineer",
  url: SITE_URL,
  description: SITE_TAGLINE,
  address: {
    "@type": "PostalAddress",
    addressLocality: "Mumbai",
    addressCountry: "IN",
  },
  sameAs: [
    "https://github.com/22shaban",
    "https://www.linkedin.com/in/isthatshaban",
    "https://dev.to/shabanshaikh",
  ],
  knowsAbout: [
    "Cloud infrastructure",
    "AWS",
    "Terraform",
    "HCP Terraform",
    "Cloudflare Workers",
    "GitHub Actions",
    "CI/CD",
    "Kubernetes",
    "Linux",
    "Observability",
    "Site Reliability Engineering",
    "Infrastructure as Code",
    "Agentic AI",
  ],
  hasCredential: [
    {
      "@type": "EducationalOccupationalCredential",
      name: "AWS Certified Cloud Practitioner (CLF-C02)",
      credentialCategory: "certification",
      recognizedBy: {
        "@type": "Organization",
        name: "Amazon Web Services",
      },
    },
    {
      "@type": "EducationalOccupationalCredential",
      name: "AWS re/Start Graduate",
      credentialCategory: "certificate",
      recognizedBy: {
        "@type": "Organization",
        name: "Amazon Web Services",
      },
    },
  ],
  worksFor: {
    "@type": "Organization",
    name: "hypertech Studio",
    url: SITE_URL,
  },
};

const websiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: SITE_NAME,
  alternateName: [
    "shabanshaikh.me",
    "Shaban Shaikh — Cloud, DevOps & Infrastructure Engineer",
  ],
  url: SITE_URL,
  inLanguage: "en",
  publisher: {
    "@type": "Person",
    name: SITE_NAME,
    url: SITE_URL,
  },
};

const themeScript = `
(function(){
  try {
    var stored = localStorage.getItem('theme');
    var theme = stored === 'ink' || stored === 'fog'
      ? stored
      : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'ink' : 'fog');
    document.documentElement.dataset.theme = theme;
  } catch (e) {
    document.documentElement.dataset.theme = 'fog';
  }
})();
`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="fog" suppressHydrationWarning>
      <head>
        <link
          rel="preload"
          href="/fonts/InstrumentSerif-Regular.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="alternate"
          type="text/plain"
          href="/llms.txt"
          title="LLMs.txt"
        />
        {gaId ? (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
              strategy="afterInteractive"
            />
            <Script id="ga4-init" strategy="afterInteractive">
              {`window.dataLayer = window.dataLayer || [];function gtag(){dataLayer.push(arguments);}gtag('js', new Date());gtag('config', ${JSON.stringify(gaId)});`}
            </Script>
          </>
        ) : null}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(personSchema) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
        />
      </head>
      <body className="grain">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-[var(--grid-margin)] focus:top-[var(--grid-margin)] focus:z-[100001] focus:border focus:border-fg focus:bg-base focus:px-[1.2em] focus:py-[0.9em] focus:text-xxs"
        >
          Skip to main content
        </a>
        <ThemeProvider>
          <SmoothScroll />
          <CustomCursor />
          {/* One fixed canvas for every route, so `/` and `/status` share the
              same atmosphere and it never remounts on navigation. */}
          <WebGLStage />
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
