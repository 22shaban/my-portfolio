import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { ArrowUpRight } from "@/components/ui/icons";
import { SITE_NAME, SITE_URL } from "@/lib/site-meta";
import {
  caseStudies,
  caseStudySlugs,
  getCaseStudy,
  type CaseStudy,
} from "@/lib/case-studies";

type PageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return caseStudySlugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const study = getCaseStudy(slug);
  if (!study) return {};

  const title = `${study.title} — Case Study | ${SITE_NAME}`;
  const url = `${SITE_URL}/projects/${study.slug}`;

  return {
    title: { absolute: title },
    description: study.summary,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      url,
      siteName: SITE_NAME,
      title,
      description: study.summary,
      images: [
        {
          url: "/og.png",
          width: 1200,
          height: 630,
          alt: `${study.title} — case study by ${SITE_NAME}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: study.summary,
      images: ["/og.png"],
    },
  };
}

function schemaFor(study: CaseStudy) {
  const url = `${SITE_URL}/projects/${study.slug}`;

  const article = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: study.title,
    description: study.summary,
    url,
    mainEntityOfPage: url,
    inLanguage: "en",
    author: {
      "@type": "Person",
      name: SITE_NAME,
      url: SITE_URL,
    },
    publisher: {
      "@type": "Person",
      name: SITE_NAME,
      url: SITE_URL,
    },
    about: study.stack,
    keywords: study.stack.join(", "),
    image: `${SITE_URL}/og.png`,
  };

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: SITE_URL,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Projects",
        item: `${SITE_URL}/#work`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: study.title,
        item: url,
      },
    ],
  };

  const faq = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: study.faq.map((entry) => ({
      "@type": "Question",
      name: entry.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: entry.answer,
      },
    })),
  };

  return { article, breadcrumb, faq };
}

export default async function CaseStudyPage({ params }: PageProps) {
  const { slug } = await params;
  const study = getCaseStudy(slug);
  if (!study) notFound();

  const { article, breadcrumb, faq } = schemaFor(study);

  return (
    <>
      <Header />
      <main
        id="main"
        className="min-h-svh px-[var(--grid-margin)] pb-[12svh] pt-[max(22svh,128px)]"
      >
        <div className="mx-auto w-full max-w-[1400px]">
          <Link
            href="/"
            className="inline-flex items-center gap-[0.45em] text-xxs text-muted transition-colors duration-300 hover:text-fg"
            data-cursor="BACK"
          >
            <span aria-hidden="true">←</span>
            Back to portfolio
          </Link>

          <p className="label mt-[2em] text-muted">
            Case study · {study.year}
          </p>
          <h1 className="display mt-[0.6em] max-w-[18ch] text-l">
            {study.title}
          </h1>
          <p className="mt-[1.2em] max-w-[58ch] text-xs leading-[1.7] normal-case text-muted tab:text-s">
            {study.summary}
          </p>

          <dl className="mt-[2.4em] grid max-w-[720px] grid-cols-2 gap-y-[0.7em] hairline-t pt-[1.4em] text-xxs">
            <dt className="text-muted">Domain</dt>
            <dd>{study.domain}</dd>
            <dt className="text-muted">Focus</dt>
            <dd>{study.focus}</dd>
          </dl>

          <div className="mt-[1.4em] flex flex-wrap gap-[0.35em]">
            {study.stack.map((tag) => (
              <span className="pill" key={tag}>
                {tag}
              </span>
            ))}
          </div>

          <div className="mt-[1.8em] flex flex-wrap gap-[0.6em]">
            {study.liveUrl ? (
              <a
                href={study.liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-[0.5em] border border-line bg-panel px-[1em] py-[0.7em] text-xxs text-muted transition-colors duration-300 hover:border-fg hover:text-fg"
                data-cursor="VISIT"
              >
                Live site
                <ArrowUpRight className="h-[0.85em] w-[0.85em]" />
              </a>
            ) : null}
            {study.repoUrl ? (
              <a
                href={study.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-[0.5em] border border-line bg-panel px-[1em] py-[0.7em] text-xxs text-muted transition-colors duration-300 hover:border-fg hover:text-fg"
                data-cursor="VISIT"
              >
                Source code
                <ArrowUpRight className="h-[0.85em] w-[0.85em]" />
              </a>
            ) : null}
          </div>

          <div className="mt-[4em] max-w-[760px]">
            <section
              className="hairline-t pt-[1.6em]"
              aria-labelledby="case-problem"
            >
              <p className="label text-muted">01 / Problem</p>
              <h2 id="case-problem" className="display mt-[0.7em] text-m">
                Why it exists
              </h2>
              <div className="mt-[1.4em] space-y-[1em] text-xs leading-[1.75] normal-case tab:text-s">
                {study.problem.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </section>

            <section
              className="mt-[3.4em] hairline-t pt-[1.6em]"
              aria-labelledby="case-architecture"
            >
              <p className="label text-muted">02 / Architecture &amp; data flow</p>
              <h2
                id="case-architecture"
                className="display mt-[0.7em] text-m"
              >
                How it works
              </h2>
              <p className="mt-[1.4em] text-xs leading-[1.75] normal-case tab:text-s">
                {study.architecture.intro}
              </p>
              <pre className="mt-[1.6em] max-w-full overflow-x-auto border border-line bg-panel p-[1.2em] text-[11px] leading-[1.6] normal-case tab:text-xxs">
                <code>{study.architecture.diagram}</code>
              </pre>
              <div className="mt-[1.4em] space-y-[1em] text-xs leading-[1.75] normal-case tab:text-s">
                {study.architecture.notes.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </section>

            <section
              className="mt-[3.4em] hairline-t pt-[1.6em]"
              aria-labelledby="case-decisions"
            >
              <p className="label text-muted">03 / Key engineering decisions</p>
              <h2 id="case-decisions" className="display mt-[0.7em] text-m">
                Trade-offs
              </h2>
              <div className="mt-[1.6em] space-y-[1.4em]">
                {study.decisions.map((decision, index) => (
                  <div
                    key={decision.title}
                    className="grid gap-[0.4em] tab:grid-cols-[2.6em_1fr] tab:gap-[1.2em]"
                  >
                    <span className="label text-muted" aria-hidden="true">
                      0{index + 1}
                    </span>
                    <div>
                      <h3 className="text-xs normal-case">{decision.title}</h3>
                      <p className="mt-[0.45em] text-xs leading-[1.75] normal-case text-muted tab:text-s">
                        {decision.body}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section
              className="mt-[3.4em] hairline-t pt-[1.6em]"
              aria-labelledby="case-verification"
            >
              <p className="label text-muted">04 / Verification &amp; live proof</p>
              <h2
                id="case-verification"
                className="display mt-[0.7em] text-m"
              >
                Running today
              </h2>
              <ul className="mt-[1.4em] space-y-[1em]">
                {study.verification.map((paragraph) => (
                  <li
                    key={paragraph}
                    className="hairline-b pb-[1em] text-xs leading-[1.75] normal-case tab:text-s"
                  >
                    {paragraph}
                  </li>
                ))}
              </ul>
              {study.liveUrl ? (
                <a
                  href={study.liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-[1.4em] inline-flex items-center gap-[0.5em] text-xxs text-muted transition-colors duration-300 hover:text-fg"
                  data-cursor="VISIT"
                >
                  Open the live system
                  <ArrowUpRight className="h-[0.85em] w-[0.85em]" />
                </a>
              ) : null}
            </section>

            <section
              className="mt-[3.4em] hairline-t pt-[1.6em]"
              aria-labelledby="case-faq"
            >
              <p className="label text-muted">05 / FAQ</p>
              <h2 id="case-faq" className="display mt-[0.7em] text-m">
                Common questions
              </h2>
              <div className="mt-[1.6em] space-y-[1.4em]">
                {study.faq.map((entry) => (
                  <div key={entry.question} className="hairline-b pb-[1.2em]">
                    <h3 className="text-xs normal-case">{entry.question}</h3>
                    <p className="mt-[0.5em] text-xs leading-[1.75] normal-case text-muted tab:text-s">
                      {entry.answer}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      </main>
      <Footer />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(article) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faq) }}
      />
    </>
  );
}
