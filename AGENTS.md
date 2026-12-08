# AGENTS.md

Live portfolio for Shaban Shaikh at **https://shabanshaikh.me** — Next.js 15 App Router, Tailwind v4, GSAP/Lenis/Three.js. Content is edited through Sveltia CMS at `/admin`; deploys happen on every push to `main` (Vercel).

## Commands

- `npm run dev` — localhost:3000; runs `npm run content` first.
- `npm run build` — regenerates projects, then builds. This is the real verification step.
- `npm start` — serve the production build.
- `npx tsc --noEmit` — typecheck (currently clean).
- `npm run lint` — **do not use**. There is no ESLint config or dependency; `next lint` is deprecated and drops into an interactive setup prompt.
- No test suite, no CI workflows, no pre-commit hooks.

## Content pipeline (most common trap)

- Copy lives in `content/site.json`; one JSON file per project in `content/projects/`.
- `scripts/build-content.mjs` writes `content/projects.generated.ts` on `predev`/`prebuild`. Never edit that file; run `npm run content` after editing project JSON outside dev/build.
- Components import only from `lib/content.ts` (`site`, `projects`). A new field needs all three: JSON, the `Site`/`Project` type in `lib/content.ts`, and `public/admin/config.yml` — otherwise the CMS silently drops it.
- `order` ascending controls work-list position (missing/invalid → 999). Every `tags` entry renders as a pill; `awards[0]` and `awards[1]` fill the Domain / Focus desktop columns. `hue` (0–360) colours the procedural plate; there are no project image assets.
- Inline tokens in about copy: `{smiley}`, `{plane}`. The studio name in `site.studio` is auto-wrapped in accent type wherever it appears in `studioCopy` — don't add markup there.
- `/admin` rewrites to `public/admin/index.html`; the CMS backend repo is hardcoded to `22shaban/my-portfolio` with token login (no OAuth worker).

## Deliberate design constraints

- Dirtyline (`public/fonts/Dirtyline.woff2`, `.studio-mark`) is used **only** for the studio name. The hero accent glyph is the Playground/Lobster stand-in (`.accent-glyph`).
- Hero spacing comes from `.hero-line--name` margin in `app/globals.css`, not literal spaces. The extra leading belongs **after the name line** (`SHABAN SHAIKH,`), never between `CLOUD` and `INFRASTRUCTURE`.
- Tailwind breakpoints are custom variants: `tab` (≥768px **and** aspect ≥3/5) and `desktop` (≥1200px and aspect ≥3/5). Use `tab:`/`desktop:`, not `md:`/`lg:`.
- Type scale is `svw`-based tokens (`text-hero`, `text-xl`, …) in `@theme`; don't hardcode px.
- Fonts try `local("PP Editorial Old")` / `local("PP Playground")` first, then ship OFL stand-ins. Never commit proprietary font files.
- The 3 work entries are the live Cloud/DevOps systems. Don't rewrite their copy unless asked.

## SEO, icons, deploy

- Canonical URL, sitemap and robots read `SITE_URL` from `lib/site-meta.ts` (default `https://shabanshaikh.me`; `NEXT_PUBLIC_SITE_URL` overrides at build time). Apex is primary; `www` 308-redirects at the Vercel domain level.
- `next.config.ts`: `/admin` rewrite plus `noindex` on admin. The site-wide `X-Robots-Tag: index, follow` intentionally overrides Vercel's `.vercel.app` noindex.
- Metadata and `Person` + `WebSite` JSON-LD live in `app/layout.tsx`.
- Icons: `app/favicon.ico`, `app/apple-icon.png`, `public/icons/v2/*`, master art `app/icon.svg`. If regenerating, render once at a large size (e.g. 1024px) and downscale with Lanczos — rendering text directly at 16–48px causes colour fringing that Google caches.
- Google/Bing recrawl favicons and site names on their own schedule; changing files does not update SERPs immediately.

## Local dirs

- `ref/` and `qa/` are gitignored scratch dirs (reference captures, QA screenshots, one-off Playwright/PyMuPDF scripts). `ref/` has its own `node_modules`. Never import from or ship them.
- `docs/` holds the handover guide HTML/PDF and is currently untracked on purpose (large binary; don't commit unless asked).
- `README.md` documents the shipped system; `PLAN.md` is the original reference/build plan (measurements, motion timings).
