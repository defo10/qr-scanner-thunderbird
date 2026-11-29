import type { ScanEntry } from '../../shared/types';

export interface CodeGroup {
  readonly entry: ScanEntry;
  readonly included: readonly ScanEntry[];
}

interface Bundle {
  readonly entry: ScanEntry;
  readonly urls: ReadonlySet<string>;
}

// E-prescription codes carry {"urls": [...]}: one URL per single prescription,
// up to three in the collective code that bundles them.
function parseUrlBundle(text: string): ReadonlySet<string> | null {
  if (!text.trimStart().startsWith('{')) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const urls = (value as { urls?: unknown }).urls;
  if (!Array.isArray(urls) || urls.length === 0 || !urls.every(u => typeof u === 'string')) return null;
  return new Set(urls);
}

const strictlyContains = (outer: ReadonlySet<string>, inner: ReadonlySet<string>) =>
  outer.size > inner.size && [...inner].every(url => outer.has(url));

// - Computed from all entries on every render instead of incrementally, so an
//   aggregate found on a later page still absorbs codes streamed before it.
// - A code covered by several bundles goes to the largest one (first seen on ties).
export function groupCodes(entries: readonly ScanEntry[]): CodeGroup[] {
  const bundles: Bundle[] = entries.flatMap(entry => {
    const urls = parseUrlBundle(entry.text);
    return urls ? [{ entry, urls }] : [];
  });
  const parentOf = new Map<ScanEntry, ScanEntry>();
  for (const child of bundles) {
    const parent = bundles
      .filter(b => strictlyContains(b.urls, child.urls))
      .reduce<Bundle | null>((best, b) => (best && best.urls.size >= b.urls.size ? best : b), null);
    if (parent) parentOf.set(child.entry, parent.entry);
  }
  const groups = entries
    .filter(entry => !parentOf.has(entry))
    .map(entry => ({ entry, included: entries.filter(e => parentOf.get(e) === entry) }));
  return [...groups.filter(g => g.included.length > 0), ...groups.filter(g => g.included.length === 0)];
}
