/**
 * CiteGuard Scholarly API Clients (100% browser-local, zero backend).
 * Queries public free endpoints:
 * - Crossref REST API (api.crossref.org)
 * - OpenAlex Works API (api.openalex.org)
 */

export interface ScholarRecord {
  source: "crossref" | "openalex";
  doi?: string;
  title: string;
  authors: string[];
  year?: number;
  venue?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  publisher?: string;
  workType?: "article" | "inproceedings" | "book" | "misc";
  isRetracted: boolean;
  retractionNotice?: string;
  retractionDate?: string;
  isPreprint: boolean;
}

export interface ApiLookupResult {
  found: boolean;
  notFound404?: boolean;
  transientError?: string;
  record?: ScholarRecord;
}

const TIMEOUT_MS = 10000;

async function fetchJson(url: string, fetchFn: typeof fetch): Promise<{ ok: boolean; status: number; data?: any; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetchFn(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) {
      return { ok: false, status: res.status, error: `HTTP ${res.status}` };
    }
    const data = await res.json();
    return { ok: true, status: res.status, data };
  } catch (err: unknown) {
    clearTimeout(timer);
    return { ok: false, status: 0, error: err instanceof Error ? err.message : "Network error" };
  }
}

function parseCrossrefWork(msg: any): ScholarRecord {
  const title = Array.isArray(msg.title) ? String(msg.title[0] ?? "") : String(msg.title ?? "");
  const authors: string[] = Array.isArray(msg.author)
    ? msg.author
        .map((a: any) => {
          const family = a.family || a.name || "";
          const given = a.given || "";
          return given && family ? `${family}, ${given}` : family || given;
        })
        .filter(Boolean)
    : [];

  const dateParts =
    msg.published?.["date-parts"]?.[0] ||
    msg["published-print"]?.["date-parts"]?.[0] ||
    msg["published-online"]?.["date-parts"]?.[0] ||
    msg.issued?.["date-parts"]?.[0];
  const year = Array.isArray(dateParts) && typeof dateParts[0] === "number" ? dateParts[0] : undefined;

  const venue = Array.isArray(msg["container-title"]) ? String(msg["container-title"][0] ?? "") : undefined;
  const rawType = String(msg.type || "").toLowerCase();
  const workType: ScholarRecord["workType"] =
    rawType.includes("proceedings") || rawType.includes("conference")
      ? "inproceedings"
      : rawType.includes("journal")
        ? "article"
        : rawType.includes("book")
          ? "book"
          : "misc";

  // Check retraction signals in Crossref metadata
  let isRetracted = false;
  let retractionNotice: string | undefined;
  let retractionDate: string | undefined;

  const updates = [...(Array.isArray(msg["update-to"]) ? msg["update-to"] : []), ...(Array.isArray(msg["updated-by"]) ? msg["updated-by"] : [])];
  for (const upd of updates) {
    const typeStr = String(upd.type || upd.label || "").toLowerCase();
    if (/retract|withdraw|expression-of-concern/.test(typeStr)) {
      isRetracted = true;
      retractionNotice = String(upd.label || upd.type || "Retraction notice");
      if (upd.updated?.["date-parts"]?.[0]) {
        retractionDate = upd.updated["date-parts"][0].join("-");
      }
      break;
    }
  }

  if (!isRetracted && /^\s*(retracted|withdrawn)\s*[:\-]/i.test(title)) {
    isRetracted = true;
    retractionNotice = "Title marked as retracted/withdrawn in Crossref";
  }

  const doi = typeof msg.DOI === "string" ? msg.DOI : undefined;
  const isPreprint =
    rawType === "posted-content" ||
    Boolean(doi && /^10\.48550\/arxiv\./i.test(doi)) ||
    Boolean(venue && /arxiv|biorxiv|medrxiv|ssrn/i.test(venue));

  return {
    source: "crossref",
    doi,
    title,
    authors,
    year,
    venue: venue || undefined,
    volume: msg.volume ? String(msg.volume) : undefined,
    issue: msg.issue ? String(msg.issue) : undefined,
    pages: msg.page ? String(msg.page) : undefined,
    publisher: msg.publisher ? String(msg.publisher) : undefined,
    workType,
    isRetracted,
    retractionNotice,
    retractionDate,
    isPreprint,
  };
}

function parseOpenAlexWork(work: any): ScholarRecord {
  const title = String(work.display_name || work.title || "");
  const authors: string[] = Array.isArray(work.authorships)
    ? work.authorships
        .map((a: any) => String(a?.author?.display_name || ""))
        .filter(Boolean)
    : [];

  const doiRaw = typeof work.doi === "string" ? work.doi.replace(/^https?:\/\/doi\.org\//i, "") : undefined;
  const loc = work.primary_location || {};
  const sourceName = loc?.source?.display_name ? String(loc.source.display_name) : undefined;
  const sourceType = String(loc?.source?.type || "").toLowerCase();
  const workTypeRaw = String(work.type || "").toLowerCase();

  const workType: ScholarRecord["workType"] =
    sourceType === "conference" || workTypeRaw.includes("proceedings")
      ? "inproceedings"
      : sourceType === "journal" || workTypeRaw === "article"
        ? "article"
        : workTypeRaw === "book"
          ? "book"
          : "misc";

  const biblio = work.biblio || {};
  const pages =
    biblio.first_page && biblio.last_page
      ? `${biblio.first_page}--${biblio.last_page}`
      : biblio.first_page || undefined;

  const isRetracted = Boolean(work.is_retracted);
  const isPreprint =
    workTypeRaw === "preprint" ||
    Boolean(doiRaw && /^10\.48550\/arxiv\./i.test(doiRaw)) ||
    Boolean(sourceName && /arxiv|biorxiv|medrxiv|ssrn/i.test(sourceName));

  return {
    source: "openalex",
    doi: doiRaw,
    title,
    authors,
    year: typeof work.publication_year === "number" ? work.publication_year : undefined,
    venue: sourceName,
    volume: biblio.volume ? String(biblio.volume) : undefined,
    issue: biblio.issue ? String(biblio.issue) : undefined,
    pages,
    publisher: loc?.source?.host_organization_name ? String(loc.source.host_organization_name) : undefined,
    workType,
    isRetracted,
    retractionNotice: isRetracted ? "Flagged as retracted in OpenAlex" : undefined,
    isPreprint,
  };
}

export async function fetchCrossrefByDoi(doi: string, fetchFn: typeof fetch = fetch): Promise<ApiLookupResult> {
  const url = `https://api.crossref.org/works/${encodeURIComponent(doi)}?mailto=citeguard@draftledger.dev`;
  const res = await fetchJson(url, fetchFn);
  if (res.ok && res.data?.message) {
    return { found: true, record: parseCrossrefWork(res.data.message) };
  }
  if (res.status === 404) return { found: false, notFound404: true };
  return { found: false, transientError: res.error };
}

export async function searchCrossrefByTitle(title: string, fetchFn: typeof fetch = fetch): Promise<ScholarRecord[]> {
  const url = `https://api.crossref.org/works?query.bibliographic=${encodeURIComponent(title)}&rows=12&mailto=citeguard@draftledger.dev`;
  const res = await fetchJson(url, fetchFn);
  if (!res.ok || !Array.isArray(res.data?.message?.items)) return [];
  return res.data.message.items.map(parseCrossrefWork);
}

export async function fetchOpenAlexByDoi(doi: string, fetchFn: typeof fetch = fetch): Promise<ApiLookupResult> {
  const url = `https://api.openalex.org/works/https://doi.org/${encodeURIComponent(doi)}?mailto=citeguard@draftledger.dev`;
  const res = await fetchJson(url, fetchFn);
  if (res.ok && res.data?.id) {
    return { found: true, record: parseOpenAlexWork(res.data) };
  }
  if (res.status === 404) return { found: false, notFound404: true };
  return { found: false, transientError: res.error };
}

export async function searchOpenAlexByTitle(title: string, fetchFn: typeof fetch = fetch): Promise<ScholarRecord[]> {
  const url = `https://api.openalex.org/works?search=${encodeURIComponent(title)}&per-page=12&mailto=citeguard@draftledger.dev`;
  const res = await fetchJson(url, fetchFn);
  if (!res.ok || !Array.isArray(res.data?.results)) return [];
  return res.data.results.map(parseOpenAlexWork);
}
