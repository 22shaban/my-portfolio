/**
 * Canonical address of the deployed site.
 *
 * `NEXT_PUBLIC_SITE_URL` overrides this at build time; otherwise the custom
 * domain is used so canonical links, Open Graph images and the sitemap all
 * point at the public address.
 *
 * Missing, empty and whitespace-only values all count as "not configured".
 * CI exports the variable as an empty string when the repository Variable is
 * unset, and passing `""` to `new URL()` in `app/layout.tsx` fails the build
 * while Next collects page data.
 */
const DEFAULT_SITE_URL = "https://shabanshaikh.me";

function resolveSiteUrl(value: string | undefined): string {
  const candidate = value?.trim();
  if (!candidate) return DEFAULT_SITE_URL;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new Error(
      `NEXT_PUBLIC_SITE_URL must be an absolute URL such as ${DEFAULT_SITE_URL}; received "${candidate}".`,
    );
  }

  // Trailing slashes would turn `${SITE_URL}/status` into `//status`.
  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
}

export const SITE_URL = resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);

export const SITE_NAME = "Shaban Shaikh";

export const SITE_TITLE =
  "Shaban Shaikh — Cloud, DevOps & Infrastructure Engineer";

export const SITE_TAGLINE =
  "Cloud infrastructure, automation and systems built to stay online.";
