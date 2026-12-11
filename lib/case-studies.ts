/**
 * Case-study copy for the three live systems in the work list.
 *
 * Titles, years, tags and outbound URLs are read from `lib/content.ts` so the
 * dialog, work list and case-study pages can never drift apart. Only the long
 * form copy lives here.
 */
import { projects } from "@/lib/content";

export type CaseStudyFaq = {
  question: string;
  answer: string;
};

export type CaseStudyDecision = {
  title: string;
  body: string;
};

export type CaseStudy = {
  slug: string;
  title: string;
  year: string;
  domain: string;
  focus: string;
  stack: string[];
  liveUrl?: string;
  repoUrl?: string;
  summary: string;
  problem: string[];
  architecture: {
    intro: string;
    diagram: string;
    notes: string[];
  };
  decisions: CaseStudyDecision[];
  verification: string[];
  faq: CaseStudyFaq[];
};

type CaseStudyCopy = Pick<
  CaseStudy,
  "summary" | "problem" | "architecture" | "decisions" | "verification" | "faq"
>;

const copy: Record<string, CaseStudyCopy> = {
  "edge-synthetic-monitor": {
    summary:
      "Five-minute synthetic HTTP probes from Cloudflare Workers, with latency and uptime history in D1 and a live status dashboard.",
    problem: [
      "Portfolio uptime used to be a claim rather than a measurement. The site, its visitor API and the GitHub profile behind it live in three different places, and each failure mode looks different: an edge route can fail while the static build is healthy, a Worker can be reachable while its KV binding is not, and the GitHub profile can rate-limit.",
      "The monitor turns availability into a time series: probe all three endpoints on a fixed cadence, keep enough history to tell a blip from an outage, stay inside Cloudflare's free tier, and surface the result quickly.",
    ],
    architecture: {
      intro:
        "Cloudflare's cron trigger fires every five minutes — 288 invocations a day — and each run probes three targets: the portfolio, the counter API and the GitHub profile. A probe succeeds when the final response, after redirects, is 200–399. Exceptions and timeouts record status 0; requests give up after ten seconds and cancel the body, so a hanging origin cannot stretch the run.",
      diagram: `Cloudflare Cron  (*/5 * * * *)
        |
        +--> https://shabanshaikh.me
        +--> .../count           200-399 = up
        +--> github.com/22shaban
        |
        v
   D1  checks table  -- 24h query -->  GET /status  -->  /status dashboard
        |
        +-- every run deletes rows older than 30 days`,
      notes: [
        "Each result is one row in D1, Cloudflare's serverless SQLite, carrying target, HTTP status, latency and timestamp. An index on (target, checked_at DESC) keeps the 24-hour query bounded, and retention runs on every cron tick.",
        "The /status route returns the latest sample, 24-hour uptime and average latency per target, plus the most recent 24 samples. The dashboard is statically prerendered and fetches that JSON in the browser, so a page view never becomes a database read.",
        "The same Worker proxies the drift workflow through GET /drift, edge-cached for five minutes with an optional GITHUB_TOKEN, so visitors never hit GitHub's 60 requests/hour unauthenticated limit.",
      ],
    },
    decisions: [
      {
        title: "D1 instead of an external time-series store",
        body: "A dedicated metrics service would add an account, a bill and another network hop. D1 already sits beside the Worker, and the free tier's 5M rows read and 100k rows written per day are far above the ~864 writes a day the cron produces.",
      },
      {
        title: "Redirects followed, exceptions recorded as zero",
        body: "Checking the first hop would report a false outage whenever an origin redirects. The probe follows redirects and accepts 200–399; a thrown request is stored as status 0, not a valid HTTP response.",
      },
      {
        title: "A static dashboard that reads the API",
        body: "Rendering the page per request would put D1 behind every visit. The route is prerendered, and a client fetch replaces it with live samples; the page stays cacheable and the database only answers the monitor's own queries.",
      },
      {
        title: "Terraform owns the schedule",
        body: "The Worker, D1 database and cron expression are declared in infra/terraform/monitor.tf. The cadence is reviewable code rather than a dashboard setting; the D1 schema is applied once from the committed schema.sql.",
      },
    ],
    verification: [
      "The system is live at shabanshaikh.me/status: three target cards, 24-slot uptime strips with hover/focus latency detail, a manual refresh and UTC/IST timestamps. The monitor Worker answers GET /status directly at portfolio-edge-monitor.shabanshaikhit.workers.dev.",
      "The repository holds the Worker, D1 schema and Terraform in infra/monitor and infra/terraform. CI validates the HCL; terraform apply stays manual, so infrastructure changes are deliberate.",
      "Discord alerting exists but is not Terraform-managed: Cloudflare rejects an empty secret binding, so it stays off until the webhook is added by hand.",
    ],
    faq: [
      {
        question: "How often does the monitor run, and what does it cost?",
        answer:
          "Every five minutes — 288 times a day — with three probes per run. That fits inside Cloudflare's Workers, D1 and cron free tiers, so the marginal cost is ₹0/month.",
      },
      {
        question: "What counts as an outage?",
        answer:
          "Each target keeps its own uptime percentage and latest sample. The overall status is operational when every target's latest check is OK, degraded when only some are, down when none are, and unknown before the first sample arrives.",
      },
      {
        question: "How much history is kept?",
        answer:
          "D1 retains 30 days of checks; the dashboard reads the last 24 hours, and the uptime strips display the most recent 24 samples per target.",
      },
    ],
  },

  "terraform-drift-bot": {
    summary:
      "A daily GitHub Actions audit that plans Cloudflare's Terraform state, opens an issue when the real account has drifted, and closes it when the plan is clean again — at ₹0/month.",
    problem: [
      "Terraform is only a source of truth while it is the only way infrastructure changes. A console edit, a quick API call or an emergency fix can leave the Cloudflare account different from the state stored in HCP Terraform. The next apply may quietly revert the change, or fail because a resource it expects is gone. Neither outcome is obvious until someone runs a plan.",
      "The drift bot makes that gap visible on a schedule. It has to compare the live account with remote state every day, report a difference without applying anything, and keep the report somewhere a person will actually see it.",
    ],
    architecture: {
      intro:
        "A GitHub Actions workflow runs at 04:30 UTC — 10:00 IST — and can also be started by hand. It checks out the repository, sets up Node 22, and builds both Worker bundles because the Terraform configuration reads them with file(); a missing bundle fails the plan's lifecycle preconditions. Terraform then initialises against the HCP Terraform workspace and runs a plan.",
      diagram: `04:30 UTC cron --> GitHub Actions
                       | build worker + monitor bundles
                       | terraform init (HCP state, locked)
                       v
              terraform plan -detailed-exitcode
                0 |            2 |             1
                  v              v             v
             close issue    open/comment    fail run
                            infra-drift
                                 |
                   GET /drift <--+  (300s cache)
                                 |
                                 v
                     /status . InfraDriftCard`,
      notes: [
        "Exit code 2 opens a labeled infra-drift issue, or comments on the existing one, with the truncated plan diff, commit and workflow run. Exit code 0 comments that drift is resolved and closes every open infra-drift issue. Exit code 1 fails the run.",
        "The monitor Worker proxies the latest completed run and the open issue through GET /drift and caches the answer for five minutes, so the status page can show the audit without browsers calling GitHub.",
      ],
    },
    decisions: [
      {
        title: "Exit codes, not log scraping",
        body: "terraform plan -detailed-exitcode distinguishes a clean plan (0), an error (1) and drift (2). The setup action runs with terraform_wrapper disabled because the wrapper rewrites that code, which would erase the only signal the workflow needs.",
      },
      {
        title: "GitHub issues as the alert channel",
        body: "No extra monitoring service is required. A dedicated label, one issue per drift episode, comments while it persists and automatic closure on a clean plan keep the history in the same place as the change that caused it.",
      },
      {
        title: "Remote state with local execution",
        body: "HCP Terraform supplies remote state and locking. The shaban-portfolio / portfolio-cloudflare workspace runs in Local execution mode because a remote run uploads only infra/terraform, while the configuration reads Worker bundles from sibling directories; local execution keeps those paths valid.",
      },
      {
        title: "One cached proxy for the status page",
        body: "The Worker reads GitHub at most twice per five-minute cache window and rebuilds CORS headers per caller. An optional read-only token raises the rate limit, but the proxy still works unauthenticated.",
      },
    ],
    verification: [
      "The workflow is live in the repository at .github/workflows/terraform-drift.yml, and its runs are public. The HCP Terraform workspace portfolio-cloudflare holds the state that every plan is compared against.",
      "The result is visible on shabanshaikh.me/status through the InfraDriftCard: in sync, drift detected with a link to the issue, audit error, or unavailable when GitHub cannot be read. The card also shows the last audited time and whether the run was scheduled or manual.",
      "The workflow requests only contents: read and issues: write, never applies, and uses a concurrency group with cancel-in-progress disabled so two audits cannot overlap.",
    ],
    faq: [
      {
        question: "Does the bot ever change infrastructure?",
        answer:
          "No. It runs terraform plan only. Applying remains a manual step, so a detected difference is reported for a person to review rather than corrected automatically.",
      },
      {
        question: "What happens when drift persists for several days?",
        answer:
          "The workflow comments on the existing infra-drift issue and links the newest run and commit instead of opening duplicates. The next clean plan comments that drift is resolved and closes the issue.",
      },
      {
        question: "How does the portfolio know the latest audit result?",
        answer:
          "The edge monitor's GET /drift route reads the latest completed workflow run and any open infra-drift issue, caches the summary for five minutes, and returns it to the status page.",
      },
    ],
  },

  "edge-visitor-counter": {
    summary:
      "A zero-cost visits API on Cloudflare Workers and KV, provisioned with Terraform and rendered as a hydration-safe hero badge.",
    problem: [
      "A live visit count usually means an analytics vendor, a cookie notice and a script that outweighs the number it produces. The goal here was a single honest figure — how many times the site has been opened — with no account, no database and no monthly bill.",
      "The constraint that shaped the design was the frontend. The portfolio is statically rendered, so the badge cannot exist in the HTML without causing a hydration mismatch. It also must never leave a broken placeholder when the edge is slow, blocked or offline.",
    ],
    architecture: {
      intro:
        "A Cloudflare Worker exposes two routes. POST /hit reads the views key from Workers KV, adds one, writes it back and returns the new count; GET /count reads the same key without incrementing. Both return JSON with Cache-Control: no-store, CORS headers restricted to shabanshaikh.me and localhost:3000, and Vary: Origin. Trailing slashes are normalised, wrong methods get 405, unknown routes get 404, and a KV failure returns 503.",
      diagram: `React hero badge
   |  sessionStorage: already counted?
   +-- no  --> POST /hit  --+
   +-- yes --> GET /count --+
                           v
                  Cloudflare Worker
                     | read "views" (decimal string)
                     | add 1 on /hit
                     v
                  Workers KV  COUNTER_KV
                     |
                  { "count": 5 }`,
      notes: [
        "The client reads NEXT_PUBLIC_COUNTER_API_URL once. A sessionStorage flag allows one write per browser session; later loads read the count. A module-level promise shares one request per page load, which keeps React Strict Mode's double effect and App Router remounts from double-counting.",
        "The badge renders nothing until a valid count arrives, then shows a bright four-digit, zero-padded number beside a muted VISITS label. A network error, CORS failure or non-numeric response leaves it absent rather than showing an error.",
      ],
    },
    decisions: [
      {
        title: "KV instead of a database or Durable Object",
        body: "The counter needs one key and no query language. KV's free tier — 100k reads a day, 1,000 writes a day and 1 GB of storage — is far above a portfolio's traffic once each browser session writes at most once.",
      },
      {
        title: "Best-effort counting, stated plainly",
        body: "KV has no compare-and-swap and reads are eventually consistent, so two simultaneous hits can lose an increment. That is an accepted trade-off for a decorative metric; a Durable Object would make it exact at the cost of another binding.",
      },
      {
        title: "Fail silent in the interface",
        body: "The badge is never allowed to throw, log or render a placeholder. If the edge does not answer, the hero looks exactly as it did before the feature existed, and the rest of the page is unaffected.",
      },
      {
        title: "Terraform and a tiny bundle",
        body: "The KV namespace and Worker script are declared in infra/terraform/main.tf. The TypeScript source is bundled with esbuild to roughly 1.9 KB and uploaded by Terraform, so the whole service is reproducible from the repository.",
      },
    ],
    verification: [
      "The live endpoint at portfolio-visitor-counter.shabanshaikhit.workers.dev/count returns the current count as JSON, and the same value appears in the hero badge after a first visit increments it. The badge keeps a 100/100 desktop Lighthouse score with 0 ms total blocking time.",
      "The repository's infra/worker directory holds the Worker, local type declarations and esbuild configuration, while infra/terraform provisions the KV namespace and script. The committed Terraform lock pins the Cloudflare provider.",
      "The API contract is exercised directly: GET /hit and POST /count return 405, unknown paths return 404, and a missing KV binding produces 503 rather than an unhandled exception. The whole service runs at ₹0/month.",
    ],
    faq: [
      {
        question: "Does the counter use cookies or fingerprint visitors?",
        answer:
          "No. It stores one sessionStorage flag so a session writes once. There is no cookie, no identifier and no third-party script; later reads only fetch the shared total.",
      },
      {
        question: "Can the count lose an increment?",
        answer:
          "Yes. Workers KV is eventually consistent and has no atomic compare-and-swap, so near-simultaneous hits can overwrite each other. For a portfolio metric that is an acceptable trade-off, and it is documented rather than hidden.",
      },
      {
        question: "Why not use Google Analytics or another vendor?",
        answer:
          "The goal was one number with no account, consent banner or extra network weight. Workers and KV stay inside the free tier, and the client bundle adds no third-party dependency.",
      },
    ],
  },
};

function buildCaseStudy(slug: string): CaseStudy | undefined {
  const project = projects.find((entry) => entry.slug === slug);
  const studyCopy = copy[slug];
  if (!project || !studyCopy) return undefined;

  return {
    slug: project.slug,
    title: project.title,
    year: project.year,
    domain: project.awards[0] || "—",
    focus: project.awards[1] || "—",
    stack: project.tags,
    liveUrl: project.liveUrl,
    repoUrl: project.repoUrl,
    ...studyCopy,
  };
}

export const caseStudies: CaseStudy[] = projects
  .map((project) => buildCaseStudy(project.slug))
  .filter((study): study is CaseStudy => Boolean(study));

export const caseStudySlugs = caseStudies.map((study) => study.slug);

export function getCaseStudy(slug: string): CaseStudy | undefined {
  return caseStudies.find((study) => study.slug === slug);
}
