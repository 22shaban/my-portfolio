# PROJECT_CONTEXT — shabanshaikh.me

> **This file is the single source of truth for an AI agent working on this repo.**
> Read it top to bottom before editing anything. It was verified against the code,
> the deployed Worker and the local Terraform state on **2026-12-02**.
>
> Tracked copy: `PROJECT_CONTEXT.md` at the repo root. `docs/PROJECT_CONTEXT.pdf`
> is the offline render of this file. A local duplicate may exist at
> `docs/PROJECT_CONTEXT.md`; if you edit either Markdown copy, keep both in sync
> and regenerate the PDF (`docs/PROJECT_CONTEXT.pdf`).
>
> Repo state at time of writing: `main` @ `d276f00` (visitor-counter feature
> shipped), working tree clean except untracked `docs/`.

---

## 0. Ground rules for an AI agent

1. **Read before writing.** This is a hand-tuned editorial site; most "improvements"
   break its composition or motion. Match the existing patterns exactly.
2. **Never edit generated files.** `content/projects.generated.ts` is built by
   `scripts/build-content.mjs`. Edit `content/projects/*.json` instead.
3. **Content lives in JSON, not in components.** Copy changes go in
   `content/site.json`; per-project changes go in `content/projects/*.json`.
   If a new field must be CMS-editable, it needs three edits: the JSON, the
   TypeScript type in `lib/content.ts`, and `public/admin/config.yml`.
4. **Tailwind breakpoints are custom.** Use `tab:` and `desktop:` (and
   `touchable:`), never `md:`/`lg:`/`xl:`. There is no `tailwind.config.*`.
5. **Infra dirs are excluded from the Next typecheck.** `tsconfig.json` excludes
   `infra`; the Worker has its own `infra/worker/tsconfig.json`.
6. **Verify with `npx tsc --noEmit` + `npm run build`.** There is no working
   linter (`npm run lint` drops into an interactive Next setup prompt — don't).
7. **Do not commit without being asked.** Vercel deploys every push to `main`.

---

## 1. Project identity & production URLs

| Thing | Value |
| --- | --- |
| Person | Shaban Shaikh — Cloud, DevOps & Infrastructure Engineer |
| Primary domain | **https://shabanshaikh.me** (apex is canonical; `www` 308-redirects at the Vercel domain level) |
| Frontend host | **Vercel**, Next.js preset, auto-deploy on every push to `main` |
| GitHub repo | **https://github.com/22shaban/my-portfolio** (branch `main`) |
| CMS | **https://shabanshaikh.me/admin** → `public/admin/index.html` (Sveltia, GitHub token login) |
| Counter Worker | **https://portfolio-visitor-counter.shabanshaikhit.workers.dev** |
| Monitor Worker | **https://portfolio-edge-monitor.shabanshaikhit.workers.dev** (`GET /status`) |
| Status page | **https://shabanshaikh.me/status** |
| Cloudflare account ID | `506dbc0a298b38bb44d968c295eb3dae` |
| KV namespace (`COUNTER_KV`) | `8f98c38e5f0c4864bd2965e0b9dc1841` (title `portfolio-visitor-counter-views`) |
| D1 database (`MONITOR_DB`) | `portfolio-edge-monitor` (id from `terraform output monitor_d1_id`) |
| Terraform state | **HCP Terraform** workspace `shaban-portfolio` / `portfolio-cloudflare` (CLI-driven, **Local** execution mode) |
| CI | GitHub Actions, `.github/workflows/ci.yml` + `.github/workflows/terraform-drift.yml` |

Live checks performed 2026-12-02:

```
GET https://portfolio-visitor-counter.shabanshaikhit.workers.dev/count
→ 200 {"count":4}
→ access-control-allow-origin: https://shabanshaikh.me
OPTIONS /hit (Origin: https://shabanshaikh.me) → 204, methods "GET, POST, OPTIONS"
OPTIONS /count (Origin: https://evil.example)  → 204, ACAO falls back to https://shabanshaikh.me
```

The production Next bundle contains `portfolio-visitor-counter`, so
`NEXT_PUBLIC_COUNTER_API_URL` **is** configured in Vercel. There is no
`.env.local` in the repo checkout, so local dev currently hides the counter.

### Zero-cost architecture

```
                    GitHub 22shaban/my-portfolio
                      │  push to main
        ┌─────────────┴──────────────┐
        ▼                            ▼
   Vercel (Next.js)            GitHub Actions CI
   - static prerender          - web: npm ci, tsc, build
   - apex canonical            - terraform: fmt, init -backend=false, validate
   - /admin static CMS
        │
        │ browser fetch (CORS)
        ▼
   Cloudflare Worker  portfolio-visitor-counter
   - POST /hit   → KV["views"] += 1  → { count }
   - GET  /count → KV["views"]       → { count }
        │ binding COUNTER_KV
        ▼
   Workers KV namespace 8f98c38e5f0c4864bd2965e0b9dc1841

    Cloudflare Worker  portfolio-edge-monitor   (cron */5 * * * *)
    - scheduled() → probe 3 targets → INSERT checks → prune >30 days
    - GET /status → uptime/latency summary + last 24 samples
         │ binding MONITOR_DB
         ▼
    D1 database  portfolio-edge-monitor  (checks table)
```

- Vercel serves the site; Cloudflare runs the counter and the edge monitor. No
  paid tier and no always-on server.
- Free-tier envelopes: Workers 100,000 requests/day; KV 100,000 reads/day,
  **1,000 writes/day**, 1 GB storage. Cron runs every 5 minutes = 288
  invocations/day (3 outbound probes each); D1 free tier is 5M rows read/day and
  100k rows written/day, and the monitor writes only a few rows per run.
- `/status` is statically prerendered; the dashboard fetches the monitor API in
  the browser (`NEXT_PUBLIC_MONITOR_API_URL`), so page views never hit D1.
- Terraform is **manual** (no CD job). CI only validates HCL; a separate
  scheduled workflow plans against HCP Terraform state daily and reports drift
  as a GitHub issue (§6.8).

---

## 2. Tech stack & exact versions

### 2.1 Runtime, framework, libraries

| Layer | Package | `package.json` | Installed |
| --- | --- | --- | --- |
| Framework | `next` (App Router) | `^15.5.29` | 15.5.29 |
| UI | `react` / `react-dom` | `^19.3.1` | 19.3.1 |
| Animation | `gsap` (+ ScrollTrigger, SplitText, CustomEase, ScrambleTextPlugin) | `^3.15.1` | 3.15.1 |
| Smooth scroll | `lenis` | `^1.3.28` | 1.3.28 |
| 3D | `three` (raw, **no** React Three Fiber) | `^0.187.0` | 0.187.0 |
| Class utils | `clsx` + `tailwind-merge` | `^2.1.1` / `^3.7.1` | — |
| Styling | `tailwindcss` + `@tailwindcss/postcss` (Tailwind **v4**) | `^4.3.5` | 4.3.5 |
| Language | `typescript` | `^5.9.3` | 5.9.3 |
| Types | `@types/node` `^26.6.6`, `@types/react` `^19.3.0`, `@types/react-dom` `^19.3.0`, `@types/three` `^0.187.0` | | |

Node 22 LTS recommended (CI pins Node 22). No test suite, no ESLint config/dependency,
no pre-commit hooks, no CI deploy.

### 2.2 Scripts (`package.json`)

| Command | What it does |
| --- | --- |
| `npm run content` | `node scripts/build-content.mjs` → regenerates `content/projects.generated.ts` |
| `npm run dev` | `predev` runs `content`, then `next dev` on :3000 |
| `npm run build` | `prebuild` runs `content`, then `next build` |
| `npm start` | serve the production build |
| `npm run lint` | **broken by design** — no ESLint config; `next lint` is deprecated and prompts interactively |
| `npx tsc --noEmit` | the real typecheck (clean) |

### 2.3 TypeScript rules (`tsconfig.json`)

- `strict: true`, `noEmit: true`, `target: ES2020`, `module: ESNext`,
  `moduleResolution: "bundler"`, `isolatedModules: true`, `jsx: "preserve"`,
  `resolveJsonModule: true`, `skipLibCheck: true`, `incremental: true`.
- Path alias: `@/*` → repo root (`@/components/...`, `@/lib/content`).
- `include`: `next-env.d.ts`, `**/*.ts`, `**/*.tsx`, `.next/types/**/*.ts`.
- `exclude`: `node_modules`, `ref`, **`infra`**. Never remove `infra` from the
  exclude list: the Worker is a separate TS project with `lib: [ES2022, WebWorker]`.
- Worker project (`infra/worker/tsconfig.json`): `target ES2022`,
  `lib ["ES2022","WebWorker"]`, `module ESNext`, `moduleResolution bundler`,
  `strict`, `noEmit`, `skipLibCheck`, `isolatedModules`. KV types are declared
  locally, so no `@cloudflare/workers-types` install is required.
- Monitor project (`infra/monitor/tsconfig.json`) uses the same shape. D1 and
  scheduled-controller types are also declared locally for the same reason.
  Both standalone projects are excluded from the root tsconfig by `infra`.

### 2.4 Styling setup — Tailwind v4, no config file

- `postcss.config.mjs` registers only `@tailwindcss/postcss`.
- `app/globals.css` starts with `@import "tailwindcss";` and is the **only**
  stylesheet. Tokens live in an `@theme { … }` block; CSS variables live in
  `:root` / `[data-theme="ink"]`; component classes live in `@layer components`.
- There is **no** `tailwind.config.js/ts` and **no** `styles/` directory.

#### Custom breakpoints (Tailwind `@custom-variant`)

```css
@custom-variant tab      (@media (min-aspect-ratio: 3/5) and (min-width: 768px));
@custom-variant desktop  (@media (min-aspect-ratio: 3/5) and (min-width: 1200px));
@custom-variant touchable(@media (hover: none) and (pointer: coarse));
```

- Base = phones. `tab:` also requires a landscape-ish viewport
  (`aspect ≥ 3/5`), so portrait tablets stay on the phone scale.
- `desktop:` inherits `tab:` (both media queries match at ≥1200px).
- The same conditions are duplicated as raw media queries for token overrides.

#### Colour tokens

| Token | Fog (default) | Ink (`data-theme="ink"`) |
| --- | --- | --- |
| `--c-base` | `#e8e5df` | `#050505` |
| `--c-fg` | `#14130f` | `#f2efe8` |
| `--c-muted` | `#6d6a62` | `#8a867d` |
| `--c-line` | `rgba(20,19,15,.18)` | `rgba(242,239,232,.22)` |
| `--c-panel` | `rgba(255,255,255,.38)` | `rgba(255,255,255,.04)` |
| `--c-accent` | `#14130f` | `#f2efe8` |
| `--c-ok` | `#1f6a45` | `#7ed3a3` |
| `--c-down` | `#9a3324` | `#ff927c` |
| `--c-bg` | radial fog gradient | radial ink gradient |

Mapped to Tailwind utilities in `@theme inline`: `bg-base`, `text-fg`,
`text-muted`, `border-line`, `bg-panel`, `text-accent`, plus `text-ok`/`bg-ok`
and `text-down`/`bg-down` for status affordances. `html` also has a 1s colour
transition; the WebGL fog crossfades over the same second.

Other CSS vars: `--grid-margin: 24px` (all sizes), `--grid-gutter: 10px`
(24px at `tab`), `--ease-out: cubic-bezier(.16,1,.3,1)`.

#### Type scale (all in `svw` unless noted)

| Utility | Phone | Tab (≥768 + aspect) | Desktop (≥1200) |
| --- | --- | --- | --- |
| `text-hero` | 14.92svw | 12svw | 7.52svw |
| `text-xl` | 20.94svw | 8.2svw | 4.86svw |
| `text-l` | 7.46svw | 3.9svw | 2.31svw |
| `text-ml` | *(not defined)* | max(20px, 2.44svw) | inherits tab |
| `text-m` | 6.23svw | max(15px, 1.95svw) | max(20px, 1.56svw) |
| `text-ms` | 4.47svw | max(15px, 1.75svw) | max(15px, 1.04svw) |
| `text-mxs` | 3.99svw | max(14px, 1.56svw) | max(15px, 0.92svw) |
| `text-s` | 3.74svw | max(13px, 1.46svw) | max(15px, 0.86svw) |
| `text-xs` | 3.48svw | max(13px, 1.36svw) | max(14px, 0.81svw) |
| `text-xxs` | 2.98svw | max(12px, 1.17svw) | max(12px, 0.69svw) |
| `text-loader-l` | 8.72svw | 5.85svw | 3.47svw |
| `text-loader-s` | 2.74svw | max(11px, 1.07svw) | max(11px, 0.63svw) |

Body defaults: mono font, uppercase, `overflow-x: clip`; headings weight 400.

#### Fonts (`@font-face` in `globals.css`)

| Family | Source order | Use |
| --- | --- | --- |
| `"Editorial"` (`--font-display`) | `local("PP Editorial Old")` → `/fonts/InstrumentSerif-{Regular,Italic}.woff2` | display type (`.display`, hero, section copy) |
| `"Playground"` (`--font-ter`) | `local("PP Playground")` → `/fonts/Lobster-Regular.woff2` | the single `.accent-glyph` |
| `"Dirtyline"` | `/fonts/Dirtyline.woff2` only | **only** the studio name (`.studio-mark`) |
| `"Sometype Mono"` (`--font-mono`) | `/fonts/SometypeMono.woff2` | body/UI copy |

Never commit proprietary fonts. The first `local()` entries are a bonus for
owners of the licensed faces.

#### Component classes you should reuse

`.display`, `.accent-glyph`, `.hero-line`, `.hero-line--name`, `.hero-word`,
`.studio-mark`, `.label`, `.hairline-t`, `.hairline-b`, `.box-1`, `.arrow-link`,
`.work-row`, `.work-title`, `.work-title-row`, `.work-title-clone`,
`.work-title-ch`, `.pill`, `.confidential`, `.marquee-track`, `.grain`,
`.cursor-dot`, `.scroll-rail-fill` (legacy, currently unused). Utility:
`@utility text-balance`.

### 2.5 Environment variables

| Variable | Where | Required | Effect if missing |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Vercel build / local | no | falls back to `https://shabanshaikh.me` when unset, empty or whitespace-only (`lib/site-meta.ts`) |
| `NEXT_PUBLIC_COUNTER_API_URL` | Vercel build / local | no | `VisitorCount` renders nothing; no request |
| `NEXT_PUBLIC_MONITOR_API_URL` | Vercel build / local | no | `/status` dashboard shows "Status feed unavailable"; header `StatusPill` renders nothing |
| `NEXT_PUBLIC_GA_ID` | Vercel build / local | no | GA4 `gtag.js` and the inline init are not rendered; no analytics request |
| `TF_VAR_cloudflare_api_token` | Terraform shell | yes for apply | Terraform prompts / errors |
| `TF_VAR_github_token` | Terraform shell | yes for apply | Terraform errors (no default); bind a read-only token to the monitor Worker |
| `TF_VAR_discord_webhook_url` | Terraform shell | no | reserved; not bound by Terraform right now, so no alerting |
| `NEXT_PUBLIC_*` are **build-time inlined**. Changing one requires a redeploy. |

`CLOUDFLARE_API_TOKEN` is **not** used: the provider block sets
`api_token = var.cloudflare_api_token` explicitly. Use the prompt or `TF_VAR_`.

---

## 3. Complete annotated directory tree

```
D:\For Portfolio\Portfolio Sample 1\
├── .github/
│   └── workflows/
│       ├── ci.yml                  CI: Next typecheck/build + terraform fmt/validate (no deploy)
│       └── terraform-drift.yml     daily plan against HCP Terraform state → GitHub issue on drift
├── .gitignore                      deps, .next, env, logs, ref/, qa/, tf state, worker dist
├── AGENTS.md                       repo-specific agent rules (commands, traps, design constraints)
├── PLAN.md                         original reference/build plan (measurements, motion timings)
├── README.md                       shipped system docs (stack, CMS, deploy, counter, licences)
├── PROJECT_CONTEXT.md              master AI context reference (tracked copy)
├── app/
│   ├── layout.tsx                  root layout: fonts, theme boot, JSON-LD, providers, shared WebGL
│   ├── page.tsx                    single-page composition: Preloader, WebGL, Header, sections, Footer
│   ├── globals.css                 ALL styling: Tailwind import, variants, tokens, fonts, components
│   ├── robots.ts                   metadata route → /robots.txt (disallow /admin)
│   ├── sitemap.ts                  metadata route → /sitemap.xml (home, /status, 3 case studies)
│   ├── projects/
│   │   └── [slug]/page.tsx         static case studies: metadata, 3 JSON-LD blocks, editorial layout
│   ├── status/
│   │   └── page.tsx                server shell for /status (Header + dashboard + Footer)
│   ├── icon.svg                    master icon art (dark square + serif S) → /icon.svg
│   ├── apple-icon.png              Apple touch icon (180×180)
│   └── favicon.ico                 classic favicon
├── components/
│   ├── about/
│   │   ├── About.tsx               "About" copy block; {smiley}/{plane} inline tokens; Technologies strip from site.technologies; Reveal
│   │   ├── Interlude.tsx           4-column numbered interlude lines from site.interlude
│   │   ├── Studio.tsx              studio paragraph; auto-wraps studio name in .studio-mark
│   │   └── ConfidentialCard.tsx    clickable folder card cycling site.confidential states
│   ├── hero/
│   │   ├── Hero.tsx                name+headline, meta strip, ticker, visits readout, fit-to-width, intro timeline
│   │   └── StatusTicker.tsx        rotating site.ticker items every 3.8s (aria-live)
│   ├── layout/
│   │   ├── Header.tsx              fixed header: scroll progress, theme switch, socials + status link, contact
│   │   └── Footer.tsx              CTA, marquee, 6-cell meta grid, click-to-copy email
│   ├── preloader/
│   │   └── Preloader.tsx           binary loader; gates intro via sessionStorage + app:ready
│   ├── providers/
│   │   ├── SmoothScroll.tsx        Lenis singleton + GSAP ticker + ScrollTrigger bridge
│   │   └── ThemeProvider.tsx        fog/ink context, localStorage, data-theme toggle
│   ├── ui/
│   │   ├── CustomCursor.tsx        ring+dot cursor, data-cursor labels, hidden on touch
│   │   ├── GridToggle.tsx          12-column overlay toggle (hero bottom bar)
│   │   ├── LocalTime.tsx           live local clock (IANA tz, 15s tick)
│   │   ├── Reveal.tsx              reusable ScrollTrigger masked reveal wrapper
│   │   ├── ThemeSwitch.tsx         pill switch calling ThemeProvider.toggle
│   │   ├── VisitorCount.tsx        hero visits readout (sessionStorage, silent fallback)
│   │   └── icons.tsx               inline SVG icons (arrows, refresh, check, folder, grid, close, smiley, plane)
│   ├── status/
│   │   ├── api.ts                  shared no-store fetch + shape guard for /status JSON
│   │   ├── format.ts               UTC · IST timestamp helpers shared by the cards
│   │   ├── types.ts                MonitorStatus / TargetStatus / CheckSample shapes
│   │   ├── InfraDriftCard.tsx      Terraform drift summary from the monitor's `/drift` proxy
│   │   ├── StatusDashboard.tsx     /status client dashboard: titles, uptime readout, refresh
│   │   └── StatusPill.tsx          header dot + status link (renders null on failure)
│   ├── webgl/
│   │   ├── WebGLStage.tsx          fixed canvas; lazily imports FogScene when idle
│   │   └── FogScene.ts             Three.js fog shader scene + pointer/theme/scroll uniforms
│   └── work/
│       ├── WorkList.tsx            work index rows, char-roll titles, row reveal, dialog state, case-study links
│       ├── HoverPreview.tsx        lagging floating preview card (desktop pointer only)
│       ├── ProjectPlate.tsx        canvas that draws a project's procedural plate
│       └── WorkDialog.tsx          bottom-sheet project dialog (Escape, focus, Lenis stop, live/repo/case-study links)
├── content/
│   ├── site.json                   EVERY editable global string (hero → footer)
│   ├── projects/                   3 project JSON files (one per project)
│   │   ├── edge-synthetic-monitor.json  order 1, hue 210 — real system
│   │   ├── terraform-drift-bot.json     order 2, hue 262 — real system
│   │   └── edge-visitor-counter.json    order 3, hue 96 — real system
│   └── projects.generated.ts       AUTO-GENERATED imports/sort — never edit by hand
├── docs/
│   ├── PROJECT_CONTEXT.md          local duplicate of the tracked reference
│   ├── portfolio-guide.html        handover guide (untracked on purpose)
│   └── shabanshaikh-me-project-guide.pdf   printable handover (untracked)
├── infra/
│   ├── terraform/
│   │   ├── main.tf                 terraform/cloud block, provider, KV namespace, counter Worker + COUNTER_KV
│   │   ├── monitor.tf              D1 database, monitor Worker (MONITOR_DB), 5-min cron
│   │   ├── variables.tf            tokens, account id, worker name, compat date, subdomain, Discord webhook (reserved)
│   │   ├── outputs.tf              counter/monitor URLs, KV id, D1 id, API URL hints
│   │   ├── .terraform.lock.hcl     pins cloudflare 4.52.11 (committed, 4 platform hashes)
│   │   ├── terraform.tfstate       leftover local state after the HCP Terraform migration (gitignored)
│   │   └── .terraform/             provider cache (gitignored)
│   ├── monitor/
│   │   ├── src/index.ts            Worker: scheduled probes, retention prune, Discord alert, GET /status, GET /drift
│   │   ├── schema.sql              D1 `checks` table + idx_checks_target_time
│   │   ├── package.json            wrangler dev/deploy, esbuild build, tsc typecheck
│   │   ├── package-lock.json       monitor deps lock (committed)
│   │   ├── tsconfig.json           standalone Worker TS project (WebWorker lib)
│   │   ├── wrangler.toml           local dev config; D1/cron bindings commented out
│   │   ├── .gitignore              node_modules/, dist/, .wrangler/, .dev.vars
│   │   ├── node_modules/           local install (gitignored)
│   │   └── dist/index.js           esbuild bundle (~10 KB) uploaded by Terraform (gitignored)
│   └── worker/
│       ├── src/index.ts            Worker: POST /hit, GET /count, CORS, KV read-modify-write
│       ├── package.json            wrangler dev/deploy, esbuild build, tsc typecheck
│       ├── package-lock.json       worker deps lock (committed)
│       ├── tsconfig.json           standalone Worker TS project (WebWorker lib)
│       ├── wrangler.toml           local dev config; KV binding commented out
│       ├── .gitignore              node_modules/, dist/, .wrangler/, .dev.vars
│       ├── node_modules/           local install (gitignored)
│       └── dist/index.js           esbuild bundle (~1.9 KB) uploaded by Terraform (gitignored)
├── lib/
│   ├── content.ts                  typed access: Site/Project types, site, projects exports
│   ├── case-studies.ts             long-form case-study copy, joined to Project metadata by slug
│   ├── gsap.ts                     client-only plugin registration, custom ease, mainTextIn
│   ├── site-meta.ts                SITE_URL / SITE_NAME / SITE_TITLE / SITE_TAGLINE
│   ├── store.ts                    mutable hoverStore shared with the WebGL loop
│   ├── utils.ts                    cn, clamp, lerp, formatTime, seeded PRNG, binary
│   └── workTextures.ts             procedural project plates (Canvas2D, cached, no image assets)
├── public/
│   ├── admin/
│   │   ├── index.html              Sveltia CMS boot page served at /admin
│   │   └── config.yml              collections/fields for site.json + projects/*.json
│   ├── fonts/                      5 woff2 files (OFL stand-ins + Dirtyline studio face)
│   ├── icons/v2/                   favicons 48/96/144/192/512
│   ├── llms.txt                    GEO summary for AI crawlers (identity, stack, links)
│   ├── og.png                      1200×630 social preview
│   └── uploads/                    CMS media target — does not exist until first upload
├── scripts/
│   └── build-content.mjs           reads projects/*.json, sorts by order, writes generated file
├── next.config.ts                  strict mode, no powered-by, /admin rewrites, robots + security headers
├── package.json                    deps + scripts (see §2.2)
├── package-lock.json               npm lockfile
├── postcss.config.mjs              @tailwindcss/postcss only
├── tsconfig.json                   strict TS, @/* alias, excludes node_modules/ref/infra
├── ref/                            local reference captures (gitignored, has own node_modules)
├── qa/                             local QA screenshots/scripts (gitignored)
├── node_modules/                   deps (gitignored)
├── .next/                          build output (gitignored)
├── build.log / dev.log / start.log local run logs (gitignored via *.log)
└── tsconfig.tsbuildinfo            incremental cache (gitignored)
```

**Note on folders named in the original request:** there is no `data/` and no
`styles/` directory in this repo. Content data lives in `content/`, and all CSS
lives in `app/globals.css`. Do not create parallel folders.

---

## 4. Data models & content editing guide

Everything editable flows through `lib/content.ts`:

```ts
import siteJson from "@/content/site.json";
import { projectEntries } from "@/content/projects.generated";

export type Social = { label: string; href: string };
export type NavItem = { label: string; href: string };
export type ConfidentialState = { top: string; bottom: string };

export type Site = {
  name: string;
  headline: string[];
  studio: string;
  email: string;
  location: string;
  timeZone: string;
  timeLabel: string;
  availability: string;
  since: string;
  statement: string;
  intro: string;
  introSecondary: string;
  introNote: string;
  technologies: string[];
  interlude: string[];
  studioCopy: string;
  ticker: string[];
  socials: Social[];
  nav: NavItem[];
  confidential: ConfidentialState[];
};

export type Project = {
  slug: string;
  title: string;
  year: string;
  order: number;
  tags: string[];
  awards: string[];
  hue: number;
  blurb: string;
  liveUrl?: string;
  repoUrl?: string;
};

export const site = siteJson as Site;
export const projects: Project[] = projectEntries as Project[];
export const nav = site.nav;
```

### 4.1 `content/site.json` — full shape

```json
{
  "name": "Shaban Shaikh",
  "headline": ["AI/Cloud,", "DevOps &", "Infrastructure Engineer"],
  "statement": "Cloud infrastructure, automation and systems built to stay online.",
  "intro": "I'm {smiley} a cloud and infrastructure engineer focused on building reliable, automated and observable platforms.",
  "introSecondary": "From pipelines to production {plane} clean systems, fast feedback and boring reliability.",
  "introNote": "Boring reliability by design.",
  "technologies": [
    "Terraform",
    "Cloudflare Workers/D1/KV",
    "AWS",
    "Kubernetes",
    "Docker",
    "GitHub Actions",
    "Linux"
  ],
  "interlude": [
    "Over the years I've worked across cloud platforms, automation and infrastructure, turning manual processes into repeatable systems.",
    "From single deployments to multi-region platforms,",
    "I focus on making infrastructure predictable, observable and easy to hand over.",
    "Uptime by design."
  ],
  "studio": "hypertech Studio",
  "studioCopy": "hypertech Studio is my practice — I work with teams that need their cloud foundations rebuilt, from CI/CD and infrastructure as code to monitoring, cost control and on-call.",
  "since": "./SINCE 2021",
  "availability": "Open to roles & projects",
  "email": "shabanshaikhit@gmail.com",
  "location": "Mumbai, India",
  "timeZone": "Asia/Kolkata",
  "timeLabel": "IST",
  "ticker": [
    "AI / Cloud · DevOps · IaC",
    "Workflows Automated with CI/CD, Agentic AI & MCP",
    "Zero-cost(₹0) Live telemetry at /status",
    "Scroll to explore"
  ],
  "socials": [
    { "label": "LinkedIn", "href": "https://www.linkedin.com/in/isthatshaban" },
    { "label": "GitHub", "href": "https://github.com/22shaban" }
  ],
  "nav": [
    { "label": "Work", "href": "#work" },
    { "label": "About", "href": "#about" },
    { "label": "Contact", "href": "#contact" }
  ],
  "confidential": [
    { "top": "DO NOT OPEN.", "bottom": "Seriously. Prod rules inside." },
    { "top": "Never deploy on a Friday at 5 PM IST.", "bottom": "Unless you really miss your weekend." },
    { "top": "It's always DNS.", "bottom": "Even when you're 100% sure it's not DNS." },
    { "top": "99.99% uptime.", "bottom": "The other 0.01% happened during the demo." },
    { "top": "Still clicking?", "bottom": "Fine. Go check /status." }
  ]
}
```

### 4.2 `content/projects/<slug>.json` — full shape

```json
{
  "slug": "edge-synthetic-monitor",
  "title": "Edge Synthetic Monitor",
  "year": "2026",
  "order": 1,
  "tags": ["Cloudflare Workers", "D1 SQLite", "Terraform", "TypeScript", "Next.js"],
  "awards": ["Observability", "IaC", ""],
  "hue": 210,
  "blurb": "Five-minute synthetic HTTP probes run from Cloudflare Workers Cron Triggers across three live endpoints, writing latency and 24-hour uptime into D1 (serverless SQLite) with 30-day retention. Terraform provisions the Worker, database and cron from infra/terraform/monitor.tf, and a live /status dashboard renders the history as interactive 24-slot uptime strips with UTC/IST timestamps. Built at ₹0/month.",
  "liveUrl": "https://shabanshaikh.me/status",
  "repoUrl": "https://github.com/22shaban/my-portfolio/tree/main/infra/monitor"
}
```

Rules enforced by `scripts/build-content.mjs`:

- File must be valid JSON and contain at least `slug` and `title`, or the
  predev/prebuild fails with a clear error.
- Files are read from `content/projects/*.json` (sorted by filename), then sorted
  by `order` ascending; missing/non-numeric `order` becomes `999`; ties break by
  title (`localeCompare`). Output order determines the work index.
- `tags` → one `.pill` per tag in the row and dialog.
- `awards` → `awards[0]` and `awards[1]` fill the two desktop columns
  (labelled *Domain* and *Focus*, `—` when empty); the dialog joins all
  non-empty awards with ` · `. The real systems use this pair for their
  role/category (`Observability` · `IaC`, `SRE` · `CI/CD Automation`,
  `Serverless` · `IaC`). The JSON key stays `awards`; only the visible labels
  changed.
- `hue` (0–360) colours the procedural canvas plate. **There are no project
  image assets.** `slug` is the React key and only needs to be stable/unique.
- `liveUrl` / `repoUrl` are **optional**. When present they render hairline
  `LIVE SITE ↗` / `SOURCE CODE ↗` links at the bottom of `WorkDialog`. All three
  live systems set both; the placeholder cards that used to round out the index
  were removed, so every row now has the full pair.
- There is still **no `image` field**. See §7.6 for images and links.

### 4.3 How to change X

#### Hero copy, role titles, availability, location, timezone

| Want to change | Edit | Notes |
| --- | --- | --- |
| Name | `site.json` → `name` | Also first hero line (`name + ","`), header/footer text, JSON-LD `SITE_NAME` (separate) |
| Role lines | `site.json` → `headline[]` | Each entry is one hero line. The **first letter of the last line** becomes `.accent-glyph`. Keep lines short; the hero auto-scales to fit. |
| Statement | `site.json` → `statement` | Bottom-left of hero, `max-w-[24ch]` |
| Availability | `site.json` → `availability` | Hero meta strip |
| Location | `site.json` → `location` | Hero meta strip + footer "Currently in" |
| Timezone | `site.json` → `timeZone` (IANA) + `timeLabel` | `LocalTime` formats with `Intl` and falls back to local time on invalid tz |
| Studio | `site.json` → `studio` | Hero meta strip + about paragraph |
| Ticker items | `site.json` → `ticker[]` | Rotates every 3.8s; keep each item one short line |
| "Since" label | `site.json` → `since` | Top-right of About |

**Gotcha:** `app/layout.tsx` hardcodes `addressLocality: "Mumbai"`,
`addressCountry: "IN"`, the meta `DESCRIPTION`, keywords and the `sameAs` links.
Changing location/socials in `site.json` does **not** update SEO. Edit both.

Hero line spacing is **not** literal spaces: `.hero-line--name` margin-bottom in
`app/globals.css` (`0.16em`, `0.3em` at ≥768px) supplies the gap after the name
line. Never add blank lines or `<br>` between headline lines.

#### Selected Work projects

- Add: create `content/projects/<slug>.json` with the shape above, run
  `npm run content` (or restart dev / rebuild). No component edit needed.
- Remove: delete the JSON, rerun content.
- Reorder: change `order`.
- New awards/links/images: see §7.1 (add) and §7.6 (images).

#### About section copy and interactive messages

| Want to change | Edit | Notes |
| --- | --- | --- |
| First paragraph | `site.json` → `intro` | `{smiley}` token → inline SVG smiley |
| Second paragraph | `site.json` → `introSecondary` | `{plane}` token → inline SVG plane |
| Side note | `site.json` → `introNote` | Small muted caption |
| Numbered interlude | `site.json` → `interlude[]` | Rendered in a 2/4-col grid; index is auto `01…`; **the 4th line is muted** by index, not content |
| Studio paragraph | `site.json` → `studioCopy` | Every occurrence of `site.studio` is auto-wrapped in `.studio-mark` (Dirtyline). Don't add markup. |
| Folder card messages | `site.json` → `confidential[]` | Click cycles every state; a zero-padded `01 / 05` counter derived from `states.length` sits top-right, and the card lifts 2px with a panel tint on hover (dropped under reduced motion). An empty `bottom` renders the title only; `ConfidentialCard.tsx` has a fallback array if empty |
| Technologies strip | `site.json` → `technologies[]` | Dot-separated line under the copy, joined with `&nbsp;·` so a line never starts with the separator. Edit one item per row. |

`Inline` in `components/about/About.tsx` splits on `/(\{smiley\}|\{plane\})/g`.
Unknown `{tokens}` render literally.

#### Contact email, socials, footer columns

| Want to change | Edit | Notes |
| --- | --- | --- |
| Email | `site.json` → `email` | Footer's two email buttons **copy to clipboard** (`navigator.clipboard`, legacy `execCommand`, then `mailto:` fallback) and flash `COPIED ✓` for 2s; header only links to `#contact` |
| Socials | `site.json` → `socials[]` | Footer shows all; **header shows only the first two** (`slice(0, 2)`) |
| Nav anchors | `site.json` → `nav[]` | Typed and exported as `nav`, but the current header/footer do not render it |
| Footer blurb | `components/layout/Footer.tsx` | Hardcoded: "Planning something new?…" |
| Marquee text | `components/layout/Footer.tsx` → `MARQUEE` | "Available for freelance — say hello" |
| Colophon / © year | `components/layout/Footer.tsx` | Hardcoded "Built with Next.js, GSAP & Three.js · Edge on Cloudflare · IaC via Terraform" / "© 2026" |
| Footer grid | `Footer.tsx` grid classes | 6 cells: back-to-top, blurb, email, socials, location+clock, colophon. `desktop:grid-cols-6` keeps one clean row. Live telemetry lives in the header (`StatusPill`) and hero (`VisitorCount`), not the footer. The binary `<OVER/>` corner labels around the closing band are `aria-hidden` decoration. |

### 4.4 CMS ↔ JSON ↔ types contract

`public/admin/config.yml` (Sveltia):

- Backend: `github`, repo `22shaban/my-portfolio`, branch `main`, token login
  (no OAuth worker; `base_url` is commented out).
- `media_folder: public/uploads`, `public_folder: /uploads` (unused today).
- Collections: single-file `site` (`content/site.json`) and folder `projects`
  (`content/projects`, `extension: json`, `format: json`, `identifier_field:
  slug`, create/delete true, slug pattern `^[a-z0-9]+(-[a-z0-9]+)*$`).
- Site fields: name, headline, statement, intro, introSecondary, introNote,
  technologies, interlude, studio, studioCopy, since, availability, email,
  location, timeZone, timeLabel, ticker, socials, nav, confidential.
- Project fields: title, slug, order (int ≥1, default 10), year, tags,
  awards (labelled Domain / Focus), hue (0–360, default 210), blurb,
  liveUrl (optional), repoUrl (optional).
- The confidential card's `bottom` (Subtitle) field is optional; an empty value
  renders the title only.

**Golden rule:** a field only survives the CMS if it exists in **all three**:
`content/*.json`, the `Site`/`Project` type in `lib/content.ts`, and
`public/admin/config.yml`. Otherwise Sveltia silently drops it on save (or TS
won't let you read it).

---

## 5. Frontend architecture, animation & 3D gotchas

### 5.1 Composition

`app/layout.tsx` (server) → `<html data-theme="fog" suppressHydrationWarning>` →
`ThemeProvider` → `SmoothScroll` (null render) + `CustomCursor` + `WebGLStage` +
children.

`WebGLStage` lives in the **root layout**, so `/` and `/status` share one canvas
and the fog never remounts on client navigation.

`app/page.tsx` (server) →

```
<Preloader />        fixed z-[100000] loader, unmounts when done
<Header />           fixed z-[100] progress + theme + socials + status + contact
<main id="main">
  <Hero /> <About /> <Interlude /> <Studio /> <WorkList />
</main>
<Footer />
```

Routes: `/`, `/status` and the three statically generated
`/projects/<slug>` case studies (all share the layout, header, footer and canvas).
Metadata routes: `/robots.txt`, `/sitemap.xml`, `/icon.svg`, `/apple-icon.png`,
`/favicon.ico`. `/admin` is a rewrite to a static HTML file, not a React route.

### 5.2 Server vs client

- Server components (no directive): `app/layout.tsx`, `app/page.tsx`,
  `About.tsx`, `Interlude.tsx`, `Studio.tsx`, `lib/content.ts` consumers.
- Client (`"use client"`): Hero, StatusTicker, Preloader, WebGLStage (mounted in
  `app/layout.tsx`), Header, Footer, ConfidentialCard, all `ui/*` interactive
  files, all `work/*`.
- `lib/gsap.ts` imports plugins and calls `registerPlugin` **only when
  `typeof window !== "undefined"`**, and is itself only imported by client
  components. Keep that guard; importing it into a server component can break
  the build (GSAP touches `document`).
- `three` is imported dynamically inside `WebGLStage` (`await import("./FogScene")`)
  only after the intro (`app:ready` + 2.4s on `/`, `load` + idle on `/status`), in
  a `requestIdleCallback` slot (900ms timeout fallback). `FogScene` statically
  imports `three`; do not import it at module scope from a server file.
- `getLenis()`/`scrollToTop()`/`scrollToHash()` are exported from the
  `SmoothScroll` client module and consumed by Footer, WorkDialog and Header.
  Importing them from a server component would pull the client module across the
  boundary — avoid. `scrollToHash("#contact")` scrolls through Lenis when it is
  running, uses native smooth scrolling otherwise (instant under reduced
  motion), and returns `false` when the target is missing.

### 5.3 Hydration rules (this repo is strict-mode + static-prerendered)

- **No `Date`/`Math.random`/locale output during render.** Use `seeded()` from
  `lib/utils.ts` for deterministic pseudo-randomness, or compute in `useEffect`.
- `LocalTime` starts as `"--:--"` and updates in an effect; wrapped in
  `suppressHydrationWarning`.
- `VisitorCount` returns `null` on the server and on first client render, then
  fills in; the wrapper is hydration-safe. `suppressHydrationWarning` guards the
  number formatting.
- Theme is applied by an inline script in `<head>` before paint; `<html>` has
  `suppressHydrationWarning`. Never move theme booting into a React effect only.
- `reactStrictMode: true` means effects run twice in dev. Anything with a side
  effect (fetch, counters, listeners, GSAP) must be idempotent or share a
  module-level promise/singleton. `VisitorCount` does this deliberately.
- Don't render different markup based on `window` during the first render.
- `StatusDashboard` only formats timestamps after the fetch settles, and the
  uptime readout is inert markup until a hover/focus sets state — both keep
  SSR/CSR output identical. `InfraDriftCard` does the same: the server and the
  first client render both print its static `Checking audit…` line, and dates
  appear only after the GitHub request resolves.

### 5.4 GSAP

`lib/gsap.ts`:

- Registers `ScrollTrigger`, `SplitText`, `CustomEase`, `ScrambleTextPlugin`.
- Creates `CustomEase("custom-loader", "M0,0 C0.104,0.204 0.711,0.986 1,1")`
  once.
- Defaults: `ease: "expo.out"`, `duration: 1`;
  `ScrollTrigger.config({ ignoreMobileResize: true })`.
- Exports `gsap`, `ScrollTrigger`, `SplitText`, `mainTextIn()`, `SCRAMBLE = "01 00 11"`.

`mainTextIn` is the house reveal: from `clipPath inset(-50% 0% 150% 0%)` +
`yPercent 110` to `inset(-50% 0% 0% 0%)` + `0`.

Conventions:

- Initial states are set in `useLayoutEffect` (before paint) to avoid flashes.
- Wrap animations in `gsap.context(() => {...}, el)` and `ctx.revert()` on
  cleanup; kill ScrollTriggers explicitly when creating them outside a context.
- ScrollTrigger + Lenis: Lenis calls `ScrollTrigger.update()` on every scroll
  event; `ScrollTrigger.refresh()` runs on window `load` and after Reveal cleanup.
  If you add sections that change height after mount, call `ScrollTrigger.refresh()`.
- Row reveal uses `start: "top-=100% bottom"` / `end` equal (a one-shot trigger),
  `toggleActions: "none play none reset"`.
- `Reveal` exposes `toggleActions` (default `none play none reset`). The footer
  email block passes `play none none reset`: it is the last thing on the page and
  a fast programmatic jump to the bottom can otherwise leave it clipped
  (`inset(-50% 0% 150%)`), which also makes the copy button unclickable.
- Reduced motion: every animation checks
  `matchMedia("(prefers-reduced-motion: reduce)")` and returns early; CSS also
  collapses all durations and drops the confidential card's hover/press lift.
  New motion must do the same.

### 5.5 Lenis smooth scroll

- Singleton created in `SmoothScroll` with **only** `{ smoothWheel: true }`.
- `gsap.ticker.add(raf)` drives Lenis; `gsap.ticker.lagSmoothing(0)`. This is the
  only scroll clock — Lenis must never get its own `requestAnimationFrame`
  (that used to be the classic double-loop jank), and GSAP tweens/ScrollTrigger
  ride the same ticker.
- `hoverStore.scroll` / `.scrollVelocity` are updated on Lenis scroll.
- `lenis.stop()` / `.start()` in `WorkDialog` while the sheet is open.
- `scrollToTop()` (Footer) uses Lenis when available, native smooth otherwise.
- `scrollToHash("#contact")` (Header) mirrors that, so `Contact` animates on
  both `/` and `/status`; the header's footer anchor exists on both routes.
- Disabled entirely under reduced motion (native scroll then).
- HTML hooks: `.lenis`, `.lenis-smooth`, `.lenis-stopped` are styled in CSS —
  don't remove those rules.
- `CustomCursor` and `HoverPreview` each own a small RAF loop that **parks when
  idle** (cursor: settled within 0.08px; preview: hidden or settled) and resumes
  on `pointermove`/`visibilitychange`. Only the GSAP ticker and the throttled fog
  loop run continuously; measured ~3 RAF callbacks per frame at rest instead of
  four always-on loops.

### 5.6 Preloader gate (critical for hero edits)

- `Preloader` plays a 4-step counter (`10/0.75s`, `35/0.6s`, `70/1s`,
  `100/0.9s`) on `custom-loader`, fades the black background over 2s, wipes the
  bar and cluster, scrambles in the small labels, then `finish()`:
  - `sessionStorage.setItem("preloaded","1")`
  - `document.documentElement.dataset.ready = "1"`
  - dispatches `window` event **`app:ready`** (async, 0ms timeout)
  - unmounts itself.
- On later loads in the same tab/session, it short-circuits with a 0.35s fade.
- Reduced motion also short-circuits.
- `Hero` sets its initial hidden state, then waits:
  `if (document.documentElement.dataset.ready === "1") run(); else addEventListener("app:ready", run, {once:true})`.
- **Any new intro animation must use the same gate**, or it will play behind the
  loader. Never `await` the loader in a server component.
- The preloader is `position: fixed; z-[100000]`; the custom cursor is z-200 and
  grain z-60 — keep new overlays below 100000 and above the right layers.

### 5.7 Three.js / WebGL

- `WebGLStage`: mounted once in `app/layout.tsx` so every route shares the same
  canvas; fixed, `pointer-events-none`, `-z-10`, canvas fills viewport.
  Boot timing is deliberately gated:
  - `/` (preloader present): waits for `app:ready`, then 2.4s for the hero
    reveal to settle, then `requestIdleCallback` (`timeout: 2000`). The 2.4s
    keeps the ~350ms `three` compile off the intro; an 8s timer boots the fog
    anyway if the loader never dispatches.
  - `/status` (no preloader) or an already-ready homepage: boots after `load` +
    an idle slot.
  - The canvas is transparent and the body gradient is always painted, so the
    shader fades in (`uIntro`, ~1.4s) with no flash.
  - On failure adds `.no-webgl` to `<html>`; disposes the scene on unmount.
- `FogScene`: orthographic full-screen plane, raw GLSL fbm noise; uniforms
  `uRes`, `uTime`, `uPointer`, `uPointerStrength`, `uScroll`, `uTheme`, `uIntro`.
  DPR is clamped to **0.75** (mobile and desktop) — the smoke is a soft gradient,
  so a sub-CSS-pixel backing store is invisible but cuts fragment work by ~44%
  against DPR 1 and ~69% against the old 1.35 desktop cap. `OCTAVES` 3 mobile /
  4 desktop.
- The render loop is **30 fps**, not display-rate: the RAF callback stays
  scheduled (so it wakes with vsync) but exits before touching uniforms until
  `1/30s` has elapsed. Measured at ~27 draws/s idle versus one draw per display
  frame before. Pointer bloom decay is frame-rate independent
  (`0.965 ** (dt * 60)`), so the look is identical at 30 and 60 fps.
- Shader time accumulates from rendered `dt` (not wall clock), so a hidden tab
  does not make the smoke jump when it comes back.
- Performance watchdog: after 90 rendered frames, if the average frame > 45ms,
  it drops pixel ratio to 0.6 once.
- Pauses the RAF loop entirely on `document.hidden`, resumes on visibility with
  a fresh timestamp. `start()` is idempotent (`if (this.raf) return`), and
  `dispose()` cancels the frame times and calls `forceContextLoss()`, so
  Strict Mode/HMR remounts cannot leave a second loop or a leaked context.
- Pointer/scroll data flows through `lib/store.ts` (`hoverStore`) — deliberately
  outside React so pointer movement never re-renders. Don't lift this into state.
- Theme: the shader reads `document.documentElement.dataset.theme` each frame and
  eases `uTheme` over ~1s with a quadratic in/out; CSS does the same transition.
- Adding 3D: prefer a new class like `FogScene` with `start()`/`dispose()`, lazy
  import it, and follow the same DPR/visibility/reduced-motion rules. Do not add
  React Three Fiber.

### 5.8 Work index, hover preview, dialog

- Rows are `<article class="work-row">` with a real `<button class="absolute inset-0">`
  overlay for keyboard/AT (z-10). Visible content is `aria-hidden`-safe.
- Titles are manually split per character into two stacked rows
  (`.work-title-row` + `.work-title-clone`); hover/focus rolls up with
  `yPercent -110` and a `0.06` stagger over `0.8s`, scrubbed via
  `tweenTo("end")` / `tweenTo(0)` with `expo.out`. Both `mouseenter/leave` and
  `focusin/out` drive it. Spaces render as NBSP (a whitespace-only inline-block
  collapses to 0px, which fused multi-word titles) and the title element adds
  `[word-spacing:0.16em]`, so `EDGE SYNTHETIC MONITOR` keeps a clean gap.
- `HoverPreview` is desktop-pointer only (`(hover: none)` returns early), fixed,
  `pointer-events-none`, z-95, follows the cursor with a 0.16 lerp and slight
  tilt; hides on scroll and when the dialog opens. Its RAF loop only runs while
  the card is on screen *and* still moving — when idle it parks, which also stops
  the per-frame `offsetWidth`/`offsetHeight` reads (a forced layout) that used to
  run for the whole session.
- `WorkDialog` is a bottom sheet: `yPercent 102 → 0` (0.95s expo.out), backdrop
  fade, `Escape` closes, focus moves to close and is restored, Lenis stops/starts.
  It is conditional (`{active && ...}`); all cleanup lives in the effect.
  Optional `liveUrl`/`repoUrl` render hairline `LIVE SITE ↗` / `SOURCE CODE ↗`
  links under the primary CTA; projects without them are unchanged.
- Canvas plates: `ProjectPlate` draws `drawWorkTexture(canvas, project, index)`
  (gradient + blooms + editorial rules + oversized initial + index/year + grain)
  and redraws after `document.fonts.ready`. `hue` is the only colour input.
  The grain pass is the one `getImageData` readback in the app: it runs on an
  offscreen canvas created with `{ willReadFrequently: true }`, and the finished
  plate is cached per `slug:index:size:font-status` (`lib/workTextures.ts`,
  LRU-capped at 12). Hovering, re-hovering and opening the dialog therefore cost
  a `drawImage`, never another readback — and Chrome logs no
  "Multiple readback operations using getImageData" warning.

### 5.9 Theme system

- Source of truth: `document.documentElement.dataset.theme` = `"fog" | "ink"`.
- Boot script in `app/layout.tsx`: stored `localStorage.theme` wins, else
  `prefers-color-scheme`.
- `ThemeProvider` reads the dataset on mount, exposes `{theme, toggle}` through
  context, writes `localStorage` and ignores toggles for 1s (debounce).
- CSS tokens switch on `[data-theme="ink"]`; `html` transitions background/colour
  over 1s; the fog shader crossfades to match.
- Add new colours as tokens in **both** `:root` and `[data-theme="ink"]`, then map
  them in `@theme inline` if you want utilities. Never hardcode hex in components.
- Minimum contrast is intentional (dark ink on fog). Check contrast before
  lightening `--c-muted` or `--c-fg`.

### 5.10 Layout & responsive gotchas

- `--grid-margin` is 24px on every breakpoint; `--grid-gutter` 10px → 24px at
  `tab`. Sections use `px-[var(--grid-margin)]`.
- Work index uses `tab:grid-cols-[35fr_25fr_25fr_25fr_10fr]` (title, domain,
  focus, year, view). Changing the number of columns requires editing both the
  header row and each article row.
- Footer is `grid-cols-2` → `tab:grid-cols-3` → `desktop:grid-cols-6`.
- Hero uses `svh` units and `min-h-svh`; mobile browser chrome resizing is why
  `ScrollTrigger.config({ ignoreMobileResize: true })` exists.
- The hero `useLayoutEffect` "fit" scales the whole `h1` down if the widest word
  exceeds the column, and re-runs on `document.fonts.ready` and resize. Keep
  `.hero-word` wrappers when editing the headline markup.
- `text-balance` is a local `@utility`, not the Tailwind class.
- The header's top-left scroll progress hides itself (`opacity`/`visibility`)
  when `scrollHeight - innerHeight < 240px`, so short pages get a clean corner
  instead of a 0% readout. `/status` additionally pads its main by
  `max(22svh, 128px)` so the bar and `← BACK TO PORTFOLIO` never overlap.
- The `/status` refresh button and the footer copy button both use a ~2s
  transient label; keep the timers cleared on unmount.

### 5.11 Accessibility conventions

- Visible headings have `sr-only` equivalents where the visual layout splits text
  (`WorkList` dialog title). The hero `h1` is the one exception: its lines are the
  only copy (no `sr-only`/`aria-label` duplicate), so the headline appears once in
  the DOM and once in the accessible name.
- A `Skip to main content` link is the first focusable element in `<body>`
  (`sr-only focus:not-sr-only`, fixed at the grid margin when focused); it targets
  `#main`, which both `/` and `/status` set on their `<main>`.
- Icon-only buttons have `aria-label` or an `sr-only` label; decorative
  SVG/icons use `aria-hidden`. The hero `#about` scroll link carries
  `<span class="sr-only">Scroll to About</span>` so it has real anchor text.
- External `target="_blank"` links use `rel="noopener noreferrer"` (Header,
  Footer, WorkDialog, InfraDriftCard).
- Project rows expose a real button overlay, so no `onClick` on a `div`.
- Dialog: `role="dialog"`, `aria-modal`, `aria-labelledby`, Escape, focus restore.
- Ticker uses `aria-live="polite"` and `aria-hidden` on inactive items.
- Cursor is hidden on coarse pointers via CSS and an early return.
- Reduced motion is honoured in CSS and in every JS animation.

### 5.12 "Do not break" checklist

- [ ] No `md:` / `lg:` / `xl:` classes — use `tab:` / `desktop:`.
- [ ] No hex colours in components; tokens only.
- [ ] Don't hardcode px type sizes; use the `text-*` tokens.
- [ ] Don't edit `content/projects.generated.ts`.
- [ ] Don't add real markup to `studioCopy`; the studio name is auto-styled.
- [ ] Don't use Dirtyline outside `.studio-mark`.
- [ ] Keep `lib/gsap.ts` client-only and the plugin registration guarded.
- [ ] Keep `useLayoutEffect` initial states (no flash of unstyled animation).
- [ ] Keep `app:ready` gating for intro animations.
- [ ] Keep effects idempotent under Strict Mode.
- [ ] Keep reduced-motion early returns.
- [ ] Don't move `data-theme` off `<html>`.
- [ ] Don't import `three`/`FogScene` eagerly.
- [ ] Keep the work-row overlay button for keyboard access.

---

## 6. Backend & cloud infrastructure

### 6.1 API contract (`infra/worker/src/index.ts`)

Base URL: `https://portfolio-visitor-counter.shabanshaikhit.workers.dev`

| Request | Behaviour | Success body |
| --- | --- | --- |
| `POST /hit` | reads `views`, adds 1, writes back, returns new value | `200 {"count": 5}` |
| `GET /count` | reads `views` without incrementing | `200 {"count": 5}` |
| `OPTIONS *` | CORS preflight | `204`, empty body |
| `GET /hit` or `POST /count` | wrong method on a known path | `405 {"error":"method_not_allowed"}` |
| anything else | unknown route | `404 {"error":"not_found"}` |
| KV throws | storage failure | `503 {"error":"counter_unavailable"}` |

Implementation details:

- Trailing slashes are normalised (`pathname.replace(/\/+$/, "") || "/"`).
- `views` is stored as a **decimal string**; parsed with `parseInt`; invalid,
  zero or negative parses to `0`.
- All JSON responses: `content-type: application/json; charset=utf-8`,
  `cache-control: no-store`, CORS headers, `Vary: Origin`.
- CORS allow-list is exactly `https://shabanshaikh.me` and
  `http://localhost:3000`. A request from any other origin still executes and
  increments (CORS is enforced by the browser, not the Worker) but gets
  `Access-Control-Allow-Origin: https://shabanshaikh.me` as a fallback.
- No auth, no rate limiting, no bot detection.
- Read-modify-write is **not atomic** (KV has no compare-and-swap), and KV reads
  are eventually consistent, so simultaneous hits can lose an increment. Accepted
  trade-off for a portfolio; a Durable Object would be exact.
- The Worker type declarations (`CounterKV`) are local; that is deliberate so
  `npx tsc -p infra/worker` works with no extra install.

Local run (`infra/worker/wrangler.toml`): `main = "src/index.ts"`,
`compatibility_date = "2025-06-01"`, observability enabled, KV block commented
out. Paste `terraform output kv_namespace_id` into the commented block for
`wrangler dev` against real data. Without the binding, KV calls throw → 503.

### 6.2 `VisitorCount.tsx` client logic

Path: `components/ui/VisitorCount.tsx` (client). Mounted in the Hero bottom bar
beside `<GridToggle />` as a hairline-bordered HUD badge whose height matches the
grid button: live dot, muted `VISITS` label, and a bright zero-padded count
(`Visits 0004`) using `text-xxs`, `border-line`, `bg-panel`, `bg-ok` and
`tabular-nums`. It renders nothing until the count arrives, so the hero never
shows a placeholder or broken state.

```
API_URL      = process.env.NEXT_PUBLIC_COUNTER_API_URL (trailing slashes stripped)
SESSION_KEY  = "visitor-count:counted"
```

Flow:

1. If `API_URL` is falsy → no request, render `null`.
2. `alreadyCounted()` reads `sessionStorage[SESSION_KEY] === "1"`.
3. Not counted → `POST {API_URL}/hit`; counted → `GET {API_URL}/count`.
   Both with `headers: { Accept: "application/json" }`, `cache: "no-store"`.
4. Non-2xx, non-numeric `count`, network error or CORS failure → return `null`,
   render nothing. Never throws, never logs, never shows a placeholder.
5. On success: set state and, for the first hit, write the session flag
   (try/catch — private mode may throw).
6. A module-level `pending` promise shares one request per page load. This makes
   it safe under React Strict Mode (double effect) and App Router remounts;
   a full reload resets the module and sessionStorage suppresses the extra POST.
7. Number renders zero-padded to four digits (`String(count).padStart(4, "0")`)
   inside a `suppressHydrationWarning` span.

Failure modes to expect: env missing (nothing), Worker down (nothing), CORS
origin not allow-listed (nothing), first hit succeeded but storage blocked
(may POST again next load).

### 6.3 Edge monitor API (`infra/monitor`)

Base URL: `https://portfolio-edge-monitor.shabanshaikhit.workers.dev`

| Request | Behaviour | Success body |
| --- | --- | --- |
| cron `*/5 * * * *` | probes the three targets, stores one `checks` row each, prunes >30 days, alerts Discord on failure | — |
| `GET /status` | per-target latest sample, 24h uptime, average latency, last 24 samples | `200` JSON (see shape below) |
| `GET /drift` | edge-cached drift-workflow summary (5-min TTL) | `200` JSON (see shape below) |
| `OPTIONS *` | CORS preflight | `204`, empty body |
| non-GET on `/status` or `/drift` | wrong method | `405 {"error":"method_not_allowed"}` |
| anything else | unknown route | `404 {"error":"not_found"}` |
| D1 throws | storage failure | `503 {"error":"monitor_unavailable"}` |

Targets, in order: `https://shabanshaikh.me`,
`https://portfolio-visitor-counter.shabanshaikhit.workers.dev/count`,
`https://github.com/22shaban`. A probe is OK when the final status (redirects
followed) is `200–399`; any exception records status `0`. Requests time out
after 10s and the body is cancelled, so cron cost stays tiny.

Response shape for `/status` (mirrored in `components/status/types.ts`):

```json
{
  "status": "operational | degraded | down | unknown",
  "generated_at": "ISO-8601",
  "window_hours": 24,
  "targets_up": 3,
  "targets_total": 3,
  "targets": [
    {
      "target": "https://…",
      "latest": { "status": 200, "latency_ms": 240, "ok": true, "checked_at": "ISO-8601" },
      "uptime_24h": 99.7,
      "avg_latency_ms": 251,
      "checks": [{ "status": 200, "latency_ms": 240, "ok": true, "checked_at": "ISO-8601" }]
    }
  ]
}
```

- Overall status: `unknown` with no samples, `operational` when every target's
  latest check is OK, `degraded` when some are OK, `down` when none are.
- `checks` is oldest → newest (max 24), so a strip reads left to right.
- `uptime_24h` is a percentage rounded to one decimal; average latency ignores
  failed checks (status `0`), so it stays meaningful during outages.
- CORS allow-list is exactly `https://shabanshaikh.me` and
  `http://localhost:3000`, with the apex as fallback; every JSON response carries
  `Vary: Origin`. `/status` and all error JSON are `no-store`; `/drift` answers
  are `public, max-age=300` (see below).
- Discord alerting is supported by the Worker but **not Terraform-managed yet**:
  Cloudflare rejects an empty secret binding, so no `DISCORD_WEBHOOK_URL` block is
  applied. The `discord_webhook_url` variable is reserved for later. Until the
  secret is added manually (wrangler/dashboard), alerting is off. The Worker reads
  the binding at runtime and only posts failing targets, with mentions disabled.
- SQL uses `idx_checks_target_time ON checks (target, checked_at DESC)` and the
  query is bounded to the last 24 hours. Retention deletes `checked_at < now-30d`
  on every run.
- D1 types and `ScheduledController` are declared locally, mirroring the counter
  Worker, so `npx tsc -p infra/monitor` needs no extra install.

`GET /drift` proxy (same CORS allow-list, `Vary: Origin`, `OPTIONS` handling):

```json
{
  "status": "in_sync | drift | error | unavailable",
  "last_audited": "ISO-8601 | null",
  "trigger": "schedule | manual | null",
  "run_url": "https://github.com/…/actions/runs/123 | null",
  "issue_url": "https://github.com/…/issues/7 | null"
}
```

- On a cache miss it reads GitHub twice, in parallel, with
  `User-Agent: portfolio-edge-monitor/1.0`, `Accept: application/vnd.github+json`
  and the same 10s timeout: the workflow's latest **completed** run
  (`…/terraform-drift.yml/runs?per_page=1&status=completed`) and the open
  `infra-drift` issues (`…/issues?labels=infra-drift&state=open&per_page=1`).
  When the `GITHUB_TOKEN` secret is bound (Terraform `github_token`, §6.5), the
  Worker adds `Authorization: Bearer <token>`; the token is trimmed and an
  empty/whitespace value is treated as unset. It needs only public-repo read
  access, and the request still works unauthenticated without it.
- Open `infra-drift` issue → `drift` (with `issue_url`); `success` conclusion →
  `in_sync`; `failure`/`timed_out` → `error`; a failed/rate-limited read, no run
  or a cancelled run → `unavailable`. `trigger` maps `schedule` → `schedule` and
  every other event → `manual`.
- `caches.default` is keyed on the request URL and stores the **payload only**,
  so the CORS headers are rebuilt for each caller's `Origin`. Definitive answers
  are cached for 300s (`Cache-Control: public, max-age=300`); a GitHub failure
  returns `unavailable` with `Cache-Control: no-store` and is retried on the
  next request. Two reads per 5-minute window keeps every visitor well under
  GitHub's rate limit, since browsers never call GitHub. Workers share egress
  IPs, so the 60 req/h unauthenticated budget is shared with other tenants; the
  token is what keeps a busy colo from starving the proxy.
- The card (`InfraDriftCard.tsx`) reads this proxy instead of `api.github.com`;
  the `NEXT_PUBLIC_MONITOR_API_URL` build-time var must be set, otherwise it
  falls back to `Audit unavailable`.

Initialise the remote schema once after `terraform apply`:

```powershell
cd infra/monitor
npx wrangler d1 execute portfolio-edge-monitor --remote --file=schema.sql
```

`wrangler.toml` intentionally leaves the D1 binding and cron commented out.
Paste `terraform output monitor_d1_id` into the commented `database_id` for
`wrangler dev` against real data. Without the binding, `/status` returns 503.

### 6.4 `/status` page and status components

- `app/status/page.tsx` is a Server Component: it imports `Header`, `Footer`,
  `StatusDashboard`, and builds `metadata` (title/description/canonical/OG) from
  `lib/site-meta.ts`. The root layout supplies `ThemeProvider`, `SmoothScroll`,
  `CustomCursor` and `WebGLStage` (the same canvas as `/`), so the fog is
  continuous across routes; only the preloader/grain-free shell is route-specific.
  A `next/link` `← BACK TO PORTFOLIO` sits above the `SYSTEMS` eyebrow
  (`text-xxs text-muted hover:text-fg`, body fonts are already mono/uppercase).
  Main top padding is `max(22svh, 128px)` so it never crowds the fixed header.
  Its `<main>` uses `id="main"`, the same skip-link target as the homepage.
- `components/status/api.ts` reads `NEXT_PUBLIC_MONITOR_API_URL` once at module
  scope, strips trailing slashes, fetches `${base}/status` with
  `cache: "no-store"`, validates the overall `status` field, and returns `null`
  on env absence / non-2xx / CORS / network failure. A module-level `pending`
  promise shares one request between the dashboard and the header pill;
  `refreshMonitorStatus()` replaces it for the on-demand refresh button.
- `StatusDashboard.tsx` is client-only. It renders a neutral "Checking targets…"
  state until the request settles, so the prerendered HTML contains no dates and
  hydration cannot mismatch. Timestamps (`generated` and `Last checked`) format
  via `Intl.DateTimeFormat("en-GB", { hour12: false })` in `UTC` and
  `Asia/Kolkata` as `<DD MMM YYYY, HH:MM> UTC · <HH:MM> IST` with
  `suppressHydrationWarning`.
- Card headings come from `TARGET_TITLES` (Portfolio frontend / Edge visitor API
  / GitHub profile), keyed by normalized URL with the hostname as fallback; the
  raw URL stays underneath in `text-xxs text-muted`.
- Each of the 24 strip slots is a `<button tabIndex={0}>` with an aria-label. A
  reserved readout line sits above the bars, right-aligned: it shows
  `HOVER A BAR FOR DETAIL` at rest, and on hover/focus the active sample's
  `latency · HTTP status · HH:MM IST` (or `NO SAMPLE`). It is a line of the
  layout, not a floating tooltip, so it never covers the URL above or pushes a
  320px viewport sideways; `aria-hidden` keeps it out of the AT tree because the
  bars' aria-labels already carry the same detail. Empty samples are `bg-line`,
  up `bg-ok`, down `bg-down`; the active bar takes a `outline-fg` ring.
  Uptime/latency use semantic tokens only — no hex values.
- The `GENERATED` block carries the hairline `↻ REFRESH` button (`border-line`,
  `bg-panel`), disabled while fetching and held for ~420ms so the state is
  visible. A failed refresh keeps the last good payload on screen. The button
  also bumps a `refreshToken` prop handed to `InfraDriftCard`, so one click
  refetches the monitor and both GitHub endpoints together.
- `InfraDriftCard.tsx` sits below the three target cards and summarises the daily
  Terraform drift workflow through the monitor's cached `GET /drift` proxy
  (§6.3): one `cache: "no-store"` fetch of
  `${NEXT_PUBLIC_MONITOR_API_URL}/drift`, validated field by field. An open
  `infra-drift` issue → `Drift detected` (`text-down`/`bg-down`, linked to that
  issue); `in_sync` → `In sync · 0 drift` (`text-ok`/`bg-ok`); `error` →
  `Audit error` (`text-down`); `unavailable` (proxy down, GitHub rate-limited or
  a cancelled run) → `Audit unavailable` (`text-muted`). A missing env var,
  network failure or bad payload keeps the same silent fallback. Nothing throws,
  so the rest of `/status` is never affected, and the card also renders in the
  "Status feed unavailable" state because it calls a different endpoint.
- Its metadata row mirrors the target cards: `Status`, `Last audited`
  (`formatTimestamp()` on `last_audited`, UTC · IST), `Trigger` (`Schedule`
  when `trigger === "schedule"`, `Manual` when `manual`, else `—`) and a hairline
  `View audit run ↗` button to `run_url`.
- `format.ts` owns `formatTimestamp()` / `formatIstTime()`, so the dashboard and
  the drift card format time identically.
- `StatusPill.tsx` renders `null` until the API answers, then links to `/status`
  as `● STATUS ↗` (6px `bg-ok`/`bg-down`/`bg-muted` dot + uppercase text +
  `ArrowUpRight`). It is a `next/link`, so `/` → `/status` is a client
  navigation and the shared WebGL canvas is not rebuilt. On `/status` itself
  (`usePathname()`) the arrow is dropped, the label gets `text-fg` and the link
  carries `aria-current="page"`, so the header never points at the page it is on.
  It sits in the header's top-right links row, before the `Contact` button, and
  is styled like the LinkedIn/GitHub links. On phones the social links are hidden
  but the pill remains visible above `Contact`.
- The dashboard is responsive with `tab:`/`desktop:` only. Long hostnames use
  `break-words` so a mobile viewport never overflows.

### 6.5 Terraform (`infra/terraform`)

`main.tf`

- `required_version >= 1.6.0` (the floor for the `cloud` block; local CLI
  1.17.x and HCP Terraform 1.17.3 both satisfy it); provider
  `cloudflare/cloudflare ~> 4.0` (lock pins **4.52.11**).
- `cloud { organization = "shaban-portfolio"; workspaces { name =
  "portfolio-cloudflare" } }` — state lives in HCP Terraform, so there is no
  state file on disk after migration.
- `provider "cloudflare" { api_token = var.cloudflare_api_token }`.
- `cloudflare_workers_kv_namespace.counter`: `account_id`, `title =
  "${var.worker_name}-views"`.
- `locals.worker_bundle = "${path.module}/../worker/dist/index.js"`;
  `worker_source = try(file(local.worker_bundle), "")` so `terraform validate`
  passes on a fresh clone.
- `cloudflare_workers_script.counter`: `content = local.worker_source`,
  `module = true`, `compatibility_date`, and a `kv_namespace_binding`
  `{ name = "COUNTER_KV", namespace_id = cloudflare_workers_kv_namespace.counter.id }`.
- `lifecycle.precondition`: fails plan with a clear message if the bundle is
  missing/empty. **Terraform does not build the Worker** — build first.
- Uses `cloudflare_workers_script` (not the deprecated
  `cloudflare_worker_script`); same arguments, no warning on v4.52.

`monitor.tf`

- `cloudflare_d1_database.monitor`: `name = "portfolio-edge-monitor"` — Terraform
  creates the database; the schema is applied separately with `schema.sql`.
- `locals.monitor_bundle = "${path.module}/../monitor/dist/index.js"` with the
  same `try(file(...), "")` + `lifecycle.precondition` pattern as the counter.
- `cloudflare_workers_script.monitor`: `module = true`, `compatibility_date`,
  a `d1_database_binding { name = "MONITOR_DB", database_id =
  cloudflare_d1_database.monitor.id }`, and a
  `secret_text_binding { name = "GITHUB_TOKEN", text = var.github_token }` that
  the `/drift` proxy sends as `Authorization: Bearer …`. **No Discord secret
  binding is applied** while the webhook is empty: Cloudflare rejects an empty
  value, so alerting stays off until the secret is added manually.
- `cloudflare_workers_cron_trigger.monitor`: `script_name =
  cloudflare_workers_script.monitor.name`, `schedules = ["*/5 * * * *"]`.
- D1 binding ids are computed, so the first apply creates the database, then the
  script. Build the monitor bundle before planning.

`variables.tf`

| Variable | Type | Default | Notes |
| --- | --- | --- | --- |
| `cloudflare_api_token` | string, sensitive | — | required; Workers Scripts:Edit, Workers KV Storage:Edit, D1:Edit |
| `cloudflare_account_id` | string | — | `506dbc0a298b38bb44d968c295eb3dae` |
| `worker_name` | string | `portfolio-visitor-counter` | validated lowercase script-name regex |
| `compatibility_date` | string | `2025-06-01` | Worker runtime compat date for both scripts |
| `workers_subdomain` | string | `""` | only used for the URL outputs |
| `github_token` | string, sensitive | — | required, validated non-empty; read-only GitHub token bound as the monitor Worker's `GITHUB_TOKEN` secret |
| `discord_webhook_url` | string, sensitive | `""` | reserved for future Terraform-managed alerting; currently unused |

`outputs.tf`

- `worker_name` → deployed counter script name.
- `kv_namespace_id` → `8f98c38e5f0c4864bd2965e0b9dc1841`.
- `worker_url` → `https://<name>.<subdomain>.workers.dev`, or `null` when
  `workers_subdomain` is unset.
- `counter_api_url_hint` → URL string, with `<your-subdomain>` placeholder when
  the subdomain was not supplied.
- `monitor_d1_id` → id of the `portfolio-edge-monitor` D1 database (paste into
  `infra/monitor/wrangler.toml` for local dev).
- `monitor_worker_url` → monitor base URL, or `null` without a subdomain.
- `monitor_api_url_hint` → value for `NEXT_PUBLIC_MONITOR_API_URL`.

State/lock:

- State lives in **HCP Terraform** (`shaban-portfolio` /
  `portfolio-cloudflare`), not on disk. A pre-migration `terraform.tfstate` may
  still sit in `infra/terraform` (gitignored) but is no longer read once
  `terraform init` has migrated it. Migrating the opposite way (back to local)
  would need the state downloaded from HCP Terraform first.
- The workspace must use **Local** execution mode. `main.tf` and `monitor.tf`
  read the Worker bundles at `../worker/dist/index.js` and
  `../monitor/dist/index.js`; a remote run uploads only the `infra/terraform`
  configuration directory, so `file()` would return `""` and the
  `lifecycle.precondition` blocks would fail the plan. Local mode runs `plan` on
  the machine where both bundles were built.
- Create the workspace before the first `init` (organization
  `shaban-portfolio`, name `portfolio-cloudflare`, Terraform **1.17.3**, Local
  execution). With `workspaces.name` set, `terraform init` errors if the
  workspace does not exist. Then `terraform login` + `terraform init`, and
  accept the "copy existing state to the new backend" prompt to migrate.
- The state that created the live Workers was applied without
  `workers_subdomain`, so its URL outputs are `null` and hints show the
  placeholder even though the live URLs use `shabanshaikhit`. The drift
  workflow passes `TF_VAR_workers_subdomain=shabanshaikhit`, which changes those
  outputs. Apply once after migration with the same variable (§6.6), otherwise
  every daily plan reports that output-only diff as drift — a plan never
  persists changes.
- `.terraform.lock.hcl` is committed and pins provider 4.52.11 with checksums for
  linux_amd64, windows_amd64, darwin_amd64, darwin_arm64 (so Linux CI init
  verifies).
- Changing `worker_name`/KV title can force replacement. Plan before applying;
  the KV data would be lost with a new namespace. Replacing the D1 database
  would drop the collected checks.

### 6.6 Build & deploy commands

```powershell
# 1. Build both Worker bundles Terraform uploads
cd "D:\For Portfolio\Portfolio Sample 1\infra\worker"
npm install
npm run typecheck      # tsc --noEmit (standalone project)
npm run build          # esbuild → dist/index.js (~1.9 KB ESM)

cd "..\monitor"
npm install
npm run typecheck
npm run build          # esbuild → dist/index.js (~10 KB ESM)

# 2. Apply the infrastructure (account ID prefilled)
cd "..\terraform"
terraform login                     # once per machine (token → ~/.terraform.d)
terraform init                      # links `portfolio-cloudflare`; accept the state migration prompt
terraform apply -var="cloudflare_account_id=506dbc0a298b38bb44d968c295eb3dae"
# Runs locally (workspace = Local execution mode), state stays in HCP Terraform.
# Terraform prompts for var.cloudflare_api_token and var.github_token (both
# hidden). Use a read-only fine-grained token for the latter; it is bound to the
# monitor Worker as GITHUB_TOKEN and used only by /drift.
# Discord alerting is not wired up yet; add the secret manually if needed.

# 3. Initialise the monitor schema once (remote D1)
cd "..\monitor"
npx wrangler d1 execute portfolio-edge-monitor --remote --file=schema.sql

# 4. Read outputs
cd "..\terraform"
terraform output -raw kv_namespace_id
terraform output -raw counter_api_url_hint
terraform output -raw monitor_d1_id
terraform output -raw monitor_api_url_hint

# 5. Point the frontend at both Workers (local + Vercel Production/Preview)
#    NEXT_PUBLIC_COUNTER_API_URL=https://portfolio-visitor-counter.shabanshaikhit.workers.dev
#    NEXT_PUBLIC_MONITOR_API_URL=https://portfolio-edge-monitor.shabanshaikhit.workers.dev

# 6. Redeploy the frontend (Vercel rebuild; env vars are build-time)
```

Optional URL-accurate outputs (run once after the state migration; the drift
workflow passes the same subdomain, so leaving the outputs `null` would show up
as a permanent output-only diff):

```powershell
terraform apply `
  -var="cloudflare_account_id=506dbc0a298b38bb44d968c295eb3dae" `
  -var="workers_subdomain=shabanshaikhit"
```

Token handling: never write a token into tracked files. Use the prompt or
`$env:TF_VAR_cloudflare_api_token = (Read-Host -MaskInput)`. `TF_VAR_github_token`
is also required (no default) — use a read-only fine-grained token, e.g.
`$env:TF_VAR_github_token = (Read-Host -MaskInput)`. Terraform itself is
**not installed system-wide** on this Windows machine (a temp copy exists at
`C:\Users\Shaikh\AppData\Local\Temp\opencode\tf\terraform.exe` from earlier
verification). Install with `winget install --id HashiCorp.Terraform -e`.

### 6.7 GitHub Actions CI (`.github/workflows/ci.yml`)

- Triggers: push/PR to `main`; `permissions: contents: read`; concurrency group
  `ci-${{ github.ref }}` with cancel-in-progress.
- `web` job (Node 22, npm cache): `npm ci` → `npx tsc --noEmit` →
  `npm run build` with `NEXT_PUBLIC_SITE_URL` / `NEXT_PUBLIC_COUNTER_API_URL`
  from repo **Variables** (empty is fine). A Variable that was never set arrives
  as an empty string, which `lib/site-meta.ts` treats as unset, so the build
  falls back to the apex URL instead of failing on `new URL("")`.
- All actions are on their Node 24 runtime majors — `actions/checkout@v7`,
  `actions/setup-node@v7`, `hashicorp/setup-terraform@v4`; the drift workflow
  adds `actions/github-script@v9` — so runs carry no "Node.js 20 is deprecated"
  annotation. That runtime is the action's own Node, independent of
  `node-version: 22`, which is the Node LTS the project builds on.
- `terraform` job (Terraform 1.9.8, `terraform_wrapper: false`,
  `working-directory: infra/terraform`): `terraform fmt -check -recursive` →
  `terraform init -backend=false -input=false` → `terraform validate -no-color`.
  Init is mandatory: without it validate fails because the provider isn't
  installed. `-backend=false` skips the `cloud` block entirely, so the job needs
  no `TF_API_TOKEN` and never touches state; 1.9.8 satisfies
  `required_version >= 1.6.0`.
- **No deploy job.** Vercel deploys the frontend on push; Terraform is manual.
- CI does **not** build or typecheck either Worker (root tsconfig excludes
  `infra`). If you want that, add a job that runs `npm ci && npm run typecheck`
  in `infra/worker` and `infra/monitor`.
- Vercel deploy is independent of CI: a red CI run does not block production.

### 6.8 Terraform drift detection (`.github/workflows/terraform-drift.yml`)

- Triggers: `schedule` cron `30 4 * * *` (04:30 UTC = 10:00 IST) and
  `workflow_dispatch`. Permissions `contents: read` + `issues: write`;
  concurrency group `terraform-drift` with `cancel-in-progress: false` (a manual
  run queues behind the scheduled one instead of killing it); 30-minute job
  timeout.
- Steps: checkout → Node 22 (npm cache keyed on both Worker lockfiles) →
  `npm ci && npm run build` in `infra/worker` and `infra/monitor` (Terraform's
  `file()` and the `lifecycle.precondition` blocks need both bundles) →
  `hashicorp/setup-terraform@v4` with
  `cli_config_credentials_token: secrets.TF_API_TOKEN` and
  `terraform_wrapper: false` (the wrapper rewrites `-detailed-exitcode` output)
  → `terraform init -input=false` → `terraform plan -detailed-exitcode
  -no-color -input=false`, teed to `infra/terraform/plan.txt`.
- Plan env: `TF_VAR_cloudflare_api_token` (`secrets.CLOUDFLARE_API_TOKEN`),
  `TF_VAR_cloudflare_account_id` (`secrets.CLOUDFLARE_ACCOUNT_ID`),
  `TF_VAR_github_token` (`secrets.GH_READONLY_TOKEN`) and
  `TF_VAR_workers_subdomain=shabanshaikhit` (the live deployment's subdomain, so
  plans and applies agree). Apply once with the same variable after the state
  migration, or the state's `null` URL outputs show up as a permanent
  output-only diff. The bundles only exist because the job builds them and the
  workspace runs in **Local** execution mode (§6.5).
- The plan step stores the raw exit code in `exitcode` (`$GITHUB_OUTPUT`) and
  always exits 0, so the reporting step owns the job result. Codes: `0` = no
  drift, `2` = drift detected, `1` = error (plan/refresh/init failures).
- Report step (`actions/github-script@v9`, cwd is the repo root):
  - `2` → ensure the `infra-drift` label (`d93f0b`); comment the truncated plan
    plus the workflow-run link on the oldest open issue with that label, or
    open `[Infra Drift] Cloudflare Terraform state out of sync with the plan
    diff` when none exists. The excerpt is capped at 50,000 characters to stay
    under GitHub's 65,536-character body limit.
  - `0` → comment "drift resolved" with the run link on every open `infra-drift`
    issue and close it (`state_reason: completed`); no-op when none exist.
  - `1`, or a missing exit code → `core.setFailed` with the workflow-run URL.
- Required repo secrets: `TF_API_TOKEN` (HCP Terraform token with access to
  `portfolio-cloudflare`), `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`,
  `GH_READONLY_TOKEN` (same read-only token as `github_token`, so the plan's
  `secret_text_binding` matches apply and stays at 0 drift).
  `issues: write` also requires the repo/org to allow write tokens for Actions
  (Settings → Actions → General).
- Scheduled runs only start from the default branch (`main`); a manual dispatch
  can target any branch. The full plan stays in the run log (`plan.txt` is not
  uploaded as an artifact).
- The `/status` page surfaces this workflow through `InfraDriftCard` (§6.4),
  which reads the monitor's cached `/drift` proxy (§6.3). The contract is the
  label name `infra-drift`, the reporting step that opens/closes those issues,
  and the job's `success` conclusion — renaming the label or removing the report
  step silently downgrades the card to `Audit unavailable`.

---

## 7. Common modification recipes (copy-paste prompts)

### 7.1 Add a Selected Work project

Prompt template:

> Add a project to this portfolio. Create `content/projects/<slug>.json` with:
> slug `<slug>`, title `<Title>`, year `<YYYY>`, order `<n>`, tags `["<a>","<b>"]`,
> awards `["<role>", "<category>", ""]`, hue `<0-360>`, blurb
> `<one or two sentences>`, plus optional `liveUrl` / `repoUrl` (renders the
> dialog's LIVE SITE and SOURCE CODE buttons). Do not edit
> `content/projects.generated.ts` or any component. Then run `npm run content`
> and `npx tsc --noEmit`.

Manual steps:

1. Create `content/projects/my-project.json` (slug must match the filename
   convention; lowercase + hyphens).
2. `npm run content` (or just run dev/build, which do it automatically).
3. Verify at `/#work`; the row uses `tags` pills, `awards[0..1]`, `year`, `hue`.
4. Nothing else to change. The dialog reads `blurb`, all tags and all awards.

### 7.2 Add a page/route

> Add a new App Router page at `app/<route>/page.tsx`. It must be a server
> component that imports `Header`/`Footer` (or a minimal layout) and uses the
> `@/` alias. Any animation must be inside a `"use client"` child and must check
> `prefers-reduced-motion`. Export `metadata` with a title and description that
> use `SITE_NAME`/`SITE_URL` from `lib/site-meta.ts`. Do not add `md:`/`lg:`
> classes; use `tab:`/`desktop:`.

Notes:

- Global providers (`ThemeProvider`, `SmoothScroll`, `CustomCursor`) live in the
  root layout and apply automatically.
- The WebGL fog and preloader are mounted in `app/page.tsx`, **not** the layout,
  so new routes have neither unless you add them.
- Heavy client libs (`three`, GSAP) must only be reached from client components.
- If the route should be indexed, update `app/sitemap.ts` (home, `/status` and
  the three case studies are listed today).
- The root layout metadata uses a `%s — Shaban Shaikh` template.

### 7.3 Update the Worker API

> Add `<METHOD> /<path>` to the Cloudflare Worker in `infra/worker/src/index.ts`.
> Keep the existing CORS helper and response shape. Add it inside the `try`
> block before the 405 fallback, validate the method, and return JSON with
> `no-store`. If the frontend needs it, update `components/ui/VisitorCount.tsx`
> (or a new client component) with silent failure handling. Then run
> `npm run typecheck && npm run build` in `infra/worker`, and redeploy with
> `terraform apply` (Terraform does not rebuild).

Checklist:

- Add/modify the origin allow-list if a new host calls it.
- Keep `{ count: number }` for the counter; if the shape changes, update both
  sides plus this doc.
- KV: key names are plain strings; values must be strings.
- Rebuild `dist/index.js` **before** `terraform apply`, or the old bundle ships.
- Worker changes are not covered by CI; test manually with `curl`/`Invoke-WebRequest`
  including an `OPTIONS` preflight.
- If you switch to per-key counters or atomicity matters, migrate to a Durable
  Object; KV read-modify-write is racy.

### 7.4 Change the theme

> Restyle the site by editing tokens in `app/globals.css`: update `:root` (fog)
> and `[data-theme="ink"]` together, keep the 1s html transition, map any new
> colour through `@theme inline`, and update `FogScene`'s `fogCenter/fogEdge/
> inkCenter/inkEdge` constants if the background should match. Do not hardcode
> hex values in components.

Rules:

- Both themes must remain readable; check muted/line contrast.
- The fog shader has its own colour constants; CSS-only changes will drift from
  the WebGL background.
- Font swaps: replace the `@font-face` URLs and `--font-display`/`--font-mono`;
  never commit proprietary files.
- Type scale changes ripple everywhere; keep the `svw` + `max()` desktop clamps.

### 7.5 Add a CMS-editable field

> Add `<field>` to the site/project content. Do it in three places: the JSON file,
> the `Site`/`Project` type in `lib/content.ts`, and the matching collection in
> `public/admin/config.yml` with a label/hint/widget. Then render it in the
> relevant component. Run `npx tsc --noEmit` and `npm run build`.

Order matters: without the type, TS will reject access; without the CMS field,
Sveltia drops the value on the next save; without JSON data, the field is
undefined (add a fallback in the component if optional).

### 7.6 Add real project images/links

> `liveUrl` and `repoUrl` exist and are already set on the three real systems:
> `WorkDialog` renders the hairline `LIVE SITE` / `SOURCE CODE` buttons with no
> component edit. Add the same two keys to any new project JSON.
>
> Images are still absent. To add one, extend `Project` with an optional `image`,
> add the field to the JSON + `public/admin/config.yml` (widget `image`,
> `media_folder: public/uploads`), and render it in `ProjectPlate`/`WorkDialog`
> with `next/image`, keeping the procedural plate as fallback when it is missing.
> Do not delete `lib/workTextures.ts`.

Watch out: `next/image` requires either a static import or configured
`images.remotePatterns` for remote URLs. Uploaded files land in `public/uploads`
(which doesn't exist yet). The existing plates are generated because the site
intentionally ships no project imagery.

### 7.7 Change footer columns

> The footer meta grid in `components/layout/Footer.tsx` has 6 cells
> (`desktop:grid-cols-6`): back-to-top, blurb, email, socials, location+clock,
> colophon. Live telemetry is intentionally elsewhere — `StatusPill` in the
> header and `VisitorCount` in the hero — so the footer stays a clean one-row
> grid. If you add a permanent cell, bump the desktop column count; keep
> `text-xxs`, `leading-[1.6]`, and the `text-muted` label pattern. Re-run
> `npx tsc --noEmit` and `npm run build`.

### 7.8 Change the counter behaviour

> Edit `components/ui/VisitorCount.tsx`. Keep: missing-env/network failure ⇒
> render `null`; one POST per browser session via
> `sessionStorage["visitor-count:counted"]`; `GET /count` afterwards; a single
> shared request per page load; no hydration mismatch. It is mounted in
> `Hero.tsx` beside `GridToggle`; keep the markup a compact single-line badge
> (`Visits 0004`) whose height matches the adjacent grid button. If the API base
> changes, update `NEXT_PUBLIC_COUNTER_API_URL` in Vercel (build-time) and
> redeploy.

### 7.9 Change or extend the edge monitor

> Edit `infra/monitor/src/index.ts`. Keep the CORS helper, `no-store` JSON, the
> `checks` schema and the `GET /status` shape in sync with
> `components/status/types.ts`; update `components/status/StatusDashboard.tsx`
> (and `StatusPill.tsx`) if the payload changes. Add targets in the `TARGETS`
> array only. Then run `npm run typecheck && npm run build` in `infra/monitor`,
> and `terraform apply` (Terraform uploads `dist/index.js`; it does not build).
> D1 schema changes require a new `wrangler d1 execute … --file=…` against the
> remote database. Run the root `npx tsc --noEmit` and `npm run build` too.

Checklist:

- Keep the origin allow-list in sync with any new host that calls `/status`.
- A target is OK only for status `200–399`; timeouts are recorded as status `0`.
- Retention/pruning assumes ISO-8601 `checked_at` strings (lexicographic order).
- Discord alerting is best effort and must never fail the cron run.

---

## 8. SEO, metadata, icons, admin

- `lib/site-meta.ts`: `SITE_URL` (env override; blank or whitespace-only falls
  back to the apex, trailing slashes are stripped, any other invalid value
  throws a descriptive build error), `SITE_NAME`, `SITE_TITLE`, `SITE_TAGLINE`.
- `app/layout.tsx`: metadata (title template, 147-char description, keywords,
  canonical `/`, icons, OpenGraph, Twitter), `viewport.themeColor` (fog
  `#e8e5df`, ink `#050505`), theme boot script, two JSON-LD blocks (`Person`,
  `WebSite`), a `<link rel="alternate" type="text/plain" href="/llms.txt"
  title="LLMs.txt">` discovery tag, and the skip link as the first focusable
  element in `<body>` (`#main`).
  - `Person` carries the name, job title, Mumbai address, GitHub/LinkedIn
    `sameAs`, the exact 13 `knowsAbout` topics (Cloud infrastructure, AWS,
    Terraform, HCP Terraform, Cloudflare Workers, GitHub Actions, CI/CD,
    Kubernetes, Linux, Observability, Site Reliability Engineering,
    Infrastructure as Code, Agentic AI), two
    `EducationalOccupationalCredential` entries (AWS Certified Cloud
    Practitioner CLF-C02 and AWS re/Start Graduate, both recognised by Amazon
    Web Services) and `worksFor` hypertech Studio pointing at `SITE_URL`.
    `WebSite` is unchanged.
- Analytics: when `NEXT_PUBLIC_GA_ID` is non-empty, `app/layout.tsx` renders
  Google Analytics 4 through `next/script` with `strategy="afterInteractive"`
  — the `gtag.js` loader plus an inline `gtag('config', …)` init. An unset,
  empty or whitespace-only ID renders nothing at all (CI/local builds).
- `app/projects/[slug]/page.tsx`: `generateStaticParams()` over the three
  project slugs, so each case study is prerendered HTML and unknown slugs hit
  `notFound()`. Copy lives in `lib/case-studies.ts` and joins `Project.title/year/tags/
  liveUrl/repoUrl` by slug. Each page renders a `CASE STUDY · <year>` eyebrow,
  title, Domain/Focus, stack pills, live/repo buttons, five sections (Problem,
  Architecture & Data Flow with an ASCII diagram, Key Engineering Decisions,
  Verification & Live Proof, FAQ) and three JSON-LD blocks: `TechArticle`
  (author/publisher Shaban Shaikh), `BreadcrumbList` (Home → Projects →
  title, Projects pointing at `/#work`) and `FAQPage` matching the visible
  three Q&As. Metadata uses an absolute
  `<Project Title> — Case Study | Shaban Shaikh` title and a per-slug canonical.
  The work list rows and `WorkDialog` both link to `/projects/<slug>`; the row
  link is real server HTML and stops propagation so the overlay button still
  opens the dialog.
- `app/sitemap.ts`: five URLs — `SITE_URL` (`monthly`, priority 1),
  `${SITE_URL}/status` (`hourly`, priority 0.6) and the three
  `${SITE_URL}/projects/<slug>` case studies (`monthly`, priority 0.8).
- `app/robots.ts`: allow `/`, disallow `/admin`, sitemap + host from `SITE_URL`.
- `public/llms.txt`: GEO summary for AI crawlers and assistants (llms.txt
  convention: `# name`, one-line blockquote, H2 link sections). Names the role,
  Mumbai location, core stack, `/status`, the three live systems, GitHub and
  LinkedIn. Each live system links its case study alongside the live endpoint
  and repository. Served verbatim at `/llms.txt`, advertised in the layout head
  as `<link rel="alternate" type="text/plain" title="LLMs.txt">`; update it
  whenever the stack, live systems or profile links change.
- `next.config.ts`:
  - `reactStrictMode: true`, `poweredByHeader: false`.
  - Rewrites `/admin` and `/admin/` → `/admin/index.html`.
  - `X-Robots-Tag: index, follow` site-wide (overrides Vercel's `.vercel.app`
    noindex) and `noindex, nofollow` for `/admin` and `/admin/:path*`.
  - Security headers on every route: `X-Frame-Options: DENY`,
    `X-Content-Type-Options: nosniff`,
    `Referrer-Policy: strict-origin-when-cross-origin`,
    `Permissions-Policy: camera=(), microphone=(), geolocation=()`,
    `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`.
- Icons: `app/icon.svg` is master art; `app/favicon.ico`, `app/apple-icon.png`,
  and `public/icons/v2/*` (48/96/144/192/512). Regenerate at 1024px and downscale
  (Lanczos); rendering text at small sizes causes colour fringing that Google
  caches. SERP icons update on crawler schedules, not instantly.
- `public/og.png` (1200×630) is the social preview. Its local rebuild workflow
  (`ref/og.html` + `node ref/og-shot.mjs`) lives in gitignored `ref/`.
- Admin: `public/admin/index.html` loads Sveltia from unpkg; `config.yml` points
  at `22shaban/my-portfolio@main`. Token login only; no OAuth worker. The panel
  is `noindex` via meta + headers, and `/admin` is rewritten, not a React route.

---

## 9. Verification playbook

```powershell
# Frontend
npx tsc --noEmit                 # must be silent (clean)
npm run build                    # prebuild regenerates content; 13 prerendered pages including 3 case studies

# Runtime budget / console (needs `npm start` on :3000 and ref/ playwright-core)
node qa/perf-check.cjs           # 0 Canvas2D readback warnings, 0 console errors, fog backing store at 0.75 DPR
node qa/perf-draws.cjs           # ~27 fog draws/s idle, 0 while document.hidden, resumes on visibility
node qa/perf-context.cjs         # un-flagged canvas still warns (detector proof); 1 WebGL context across client nav

# Worker (standalone project)
npx tsc --noEmit -p infra/worker
cd infra/worker; npm run build   # writes dist/index.js

# Monitor (standalone project)
npx tsc --noEmit -p infra/monitor
cd infra/monitor; npm run build  # writes dist/index.js

# Terraform (requires terraform on PATH; fmt/validate need no login)
cd infra/terraform
terraform fmt -check -recursive
terraform init -backend=false -input=false   # skips the cloud block, no TF_API_TOKEN
terraform validate

# Terraform against HCP Terraform state (Local execution mode, needs `terraform login`)
terraform init -input=false
terraform plan -detailed-exitcode            # 0 = clean, 2 = drift, 1 = error

# Live counter
Invoke-WebRequest https://portfolio-visitor-counter.shabanshaikhit.workers.dev/count -UseBasicParsing
Invoke-WebRequest https://portfolio-visitor-counter.shabanshaikhit.workers.dev/hit -Method Options `
  -Headers @{ Origin='https://shabanshaikh.me' } -UseBasicParsing   # 204 + CORS

# Live monitor
Invoke-WebRequest https://portfolio-edge-monitor.shabanshaikhit.workers.dev/status -UseBasicParsing
Invoke-WebRequest https://portfolio-edge-monitor.shabanshaikhit.workers.dev/drift -UseBasicParsing `
  -Headers @{ Origin='https://shabanshaikh.me' }   # 200 + {"status":"in_sync",…}
Invoke-WebRequest https://portfolio-edge-monitor.shabanshaikhit.workers.dev/status -Method Options `
  -Headers @{ Origin='https://shabanshaikh.me' } -UseBasicParsing   # 204 + CORS

# Local monitor smoke test (no deploy): initialise D1 and trigger the cron
cd infra/monitor
npx wrangler d1 execute portfolio-edge-monitor --local --file=schema.sql
npx wrangler dev --local --test-scheduled
# then, in another shell:
#   curl http://127.0.0.1:8787/__scheduled?cron=*/5+*+*+*+*
#   curl http://127.0.0.1:8787/status
```

Known failure modes:

| Symptom | Cause / fix |
| --- | --- |
| `npm run lint` prompts for setup | No ESLint config exists; use tsc + build instead |
| Build fails on a project JSON | `build-content.mjs` needs `slug` + `title`, valid JSON |
| `npm run dev` shows old projects | Content script runs on predev; rerun `npm run content` |
| Hero animation plays behind loader | You didn't gate on `app:ready` / `dataset.ready` |
| Layout shifts / flash on load | Initial GSAP state must be set in `useLayoutEffect` |
| `document is not defined` at build | `lib/gsap.ts` (or GSAP) imported by a server component |
| Three.js bloats first paint / janks the intro | Keep the dynamic import and the post-intro idle boot in `WebGLStage`; never import `three` at module scope |
| Counter shows nothing | Env missing, Worker down, origin not allow-listed, or count not numeric |
| Counter increments twice locally | Strict Mode; the shared `pending` promise prevents this — don't remove it |
| `/status` says "Status feed unavailable" | `NEXT_PUBLIC_MONITOR_API_URL` missing at build, monitor down, or origin not allow-listed |
| `/status` is empty in local dev | Origin must be `http://localhost:3000`; allow-list rejects `127.0.0.1` |
| `/status` shows "No data" after deploy | Cron hasn't run yet (up to 5 min) or the D1 schema was never applied |
| Monitor `/status` returns 503 | `MONITOR_DB` binding missing (local `wrangler.toml`) or D1 schema absent |
| Header status link is missing | Expected when the monitor env var is unset or the fetch fails; it fails silently |
| Drift card says "Audit unavailable" | Monitor `/drift` not deployed/answering, `NEXT_PUBLIC_MONITOR_API_URL` missing at build, offline, or GitHub rate-limited the Worker (a missing/expired `GITHUB_TOKEN` leaves only the shared 60 req/h budget); it retries on the next load/refresh |
| Drift card says "Audit error" | The latest completed drift run failed — open `View audit run` and read the plan/init error |
| `terraform apply` complains about the monitor bundle | Build `infra/monitor` first — same `try(file(...))` + precondition pattern |
| `terraform validate` fails on a fresh clone | Run `terraform init -backend=false` first |
| `terraform apply` complains about the bundle | Build `infra/worker` first (`try(file(...))` → `""` → precondition) |
| `terraform apply` uploads stale code | Terraform doesn't build; rerun `npm run build` then apply |
| Build fails: `TypeError: Invalid URL` (`input: ''`) | `NEXT_PUBLIC_SITE_URL` arrived empty (CI passes an unset Variable as `""`); `lib/site-meta.ts` treats blank as unset |
| Build fails: `NEXT_PUBLIC_SITE_URL must be an absolute URL` | The Variable holds a relative/invalid value; set an absolute `https://…` URL or clear it |
| CI Terraform fails on checksums | Lock file is platform-specific; regenerate with `terraform providers lock -platform=...` |
| CI Terraform asks for an HCP Terraform token | `-backend=false` was dropped; it must stay so the `cloud` block is skipped |
| `terraform init` fails: workspace not found | Create `portfolio-cloudflare` in `shaban-portfolio` first; `workspaces.name` does not create it |
| Drift workflow: "Worker bundle not found" | Workspace is in Remote execution mode; set it to Local (§6.5) |
| Drift workflow can't open/close issues | Repo Actions token is read-only; allow write or keep `issues: write` |
| Drift plan shows only `Changes to Outputs` | State predates `workers_subdomain`; apply once with the same variable (§6.6) |
| Chrome warns "Multiple readback operations using getImageData" | Only the grain pass reads pixels; it must stay on the offscreen `willReadFrequently` canvas in `renderWorkTexture`, and results must stay cached — never add a per-frame `getImageData` on a visible canvas |
| Fog looks blocky / banded | Backing store is intentionally 0.75 DPR (`FogScene.MAX_DPR`); raise it only together with a re-measure of `qa/perf-draws.cjs` |
| Cursor or hover preview stuck | Their loops park when idle and restart on `pointermove`/`visibilitychange`; do not add a second always-on loop |

---

## 10. File → responsibility quick index

| If you need to change… | Edit |
| --- | --- |
| Any global copy | `content/site.json` |
| A project | `content/projects/*.json` |
| Project ordering/imports | `scripts/build-content.mjs` (logic); never the generated file |
| Hero layout/markup/motion | `components/hero/Hero.tsx` + `.hero-*` rules in `globals.css` |
| Ticker speed/copy | `StatusTicker.tsx` (interval) + `site.ticker` |
| About tokens | `About.tsx` + `site.intro*` |
| Interlude grid | `Interlude.tsx` + `site.interlude` |
| Studio accent wrapping | `Studio.tsx` (`StudioCopy`) |
| Confidential card | `ConfidentialCard.tsx` + `site.confidential` |
| Header progress/socials/status | `Header.tsx` (+ `StatusPill.tsx`) |
| Footer cells/copy/email copy | `Footer.tsx` |
| Preloader timings | `Preloader.tsx` (+ `README.md` motion inventory) |
| Lenis setup | `SmoothScroll.tsx` |
| Theme behaviour | `ThemeProvider.tsx` + `globals.css` tokens + `FogScene.ts` |
| Cursor | `CustomCursor.tsx` |
| Grid overlay | `GridToggle.tsx` |
| Scroll reveal | `Reveal.tsx` |
| Work rows/titles/hover | `WorkList.tsx` + `.work-*` CSS |
| Work dialog/links | `WorkDialog.tsx` (+ `Project.liveUrl/repoUrl`) |
| Case-study copy | `lib/case-studies.ts` (joins `Project` metadata by slug) |
| Case-study pages/JSON-LD | `app/projects/[slug]/page.tsx` |
| Project art | `lib/workTextures.ts` |
| Fog shader | `FogScene.ts`; boot in `WebGLStage.tsx` (mounted in `app/layout.tsx`) |
| Metadata/JSON-LD | `app/layout.tsx`, `lib/site-meta.ts` |
| Robots/sitemap | `app/robots.ts`, `app/sitemap.ts` |
| AI/GEO summary | `public/llms.txt` |
| Rewrites/headers | `next.config.ts` |
| CMS fields | `public/admin/config.yml` (+ JSON + types) |
| Counter API | `infra/worker/src/index.ts` |
| Counter client (hero readout) | `components/ui/VisitorCount.tsx` |
| Monitor probes/cron/API | `infra/monitor/src/index.ts` |
| D1 schema/retention | `infra/monitor/schema.sql` + `runChecks()` |
| Status page shell/SEO | `app/status/page.tsx` + `app/sitemap.ts` |
| Status dashboard/strip | `components/status/StatusDashboard.tsx` (titles, readout, refresh) |
| Terraform drift card | `components/status/InfraDriftCard.tsx` (+ `.github/workflows/terraform-drift.yml`) |
| Status timestamp format | `components/status/format.ts` |
| Footer status pill | `components/status/StatusPill.tsx` (mounted in `Header.tsx`) |
| Monitor payload types/fetch | `components/status/types.ts`, `components/status/api.ts` |
| Status colours | `--c-ok` / `--c-down` in `globals.css` |
| Infrastructure | `infra/terraform/*.tf` |
| CI | `.github/workflows/ci.yml` |
| Drift detection/issues | `.github/workflows/terraform-drift.yml` + HCP Terraform workspace |

---

*End of PROJECT_CONTEXT. If a fact here disagrees with the code, the code wins —
update this file in the same change.*
