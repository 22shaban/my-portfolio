type Stamp = { day: string; month: string; year: string; time: string };

/**
 * Deterministic clock readout for a given zone. `en-GB` + `hour12: false` is
 * pinned so the browser locale cannot change the shape, and `formatToParts`
 * avoids relying on the locale's connector text.
 */
function stamp(date: Date, timeZone: string): Stamp {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const fields: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") fields[part.type] = part.value;
  }

  return {
    day: fields.day,
    month: fields.month.toUpperCase(),
    year: fields.year,
    time: `${fields.hour}:${fields.minute}`,
  };
}

/** `<DD MMM YYYY, HH:MM> UTC · <HH:MM> IST`, e.g. `06 DEC 2026, 12:15 UTC · 17:45 IST`. */
export function formatTimestamp(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";

  const utc = stamp(date, "UTC");
  const ist = stamp(date, "Asia/Kolkata");

  return `${utc.day} ${utc.month} ${utc.year}, ${utc.time} UTC · ${ist.time} IST`;
}

export function formatIstTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return `${stamp(date, "Asia/Kolkata").time} IST`;
}
