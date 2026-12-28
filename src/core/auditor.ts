import {
  BibTeXEntry,
  HygieneIssue,
  analyzeAndFixHygiene,
  extractArxivId,
  normalizeDoi,
  protectTitleAcronyms,
} from "./bibtexParser";
import {
  ScholarRecord,
  fetchCrossrefByDoi,
  fetchOpenAlexByDoi,
  searchCrossrefByTitle,
  searchCrossrefByTitleAndAuthor,
  searchOpenAlexByTitle,
  fetchDataCiteArxivMetadata,
  lookupInspirePublishedVersion,
  isArxivDoi,
} from "./scholarApis";

export type AuditStatus =
  | "verified"
  | "retracted"
  | "hallucinated"
  | "mismatch"
  | "preprint_upgradable"
  | "hygiene_warning"
  | "unverified";

export interface AuditIssue {
  severity: "critical" | "warning" | "info";
  code: string;
  title: string;
  detail: string;
}

export interface AuditResult {
  entry: BibTeXEntry;
  fixedEntry: BibTeXEntry;
  upgradedEntry?: BibTeXEntry;
  status: AuditStatus;
  issues: AuditIssue[];
  hygieneIssues: HygieneIssue[];
  matchedRecord?: ScholarRecord;
  arxivId?: string;
  auditedAt: number;
}

export function normalizeTextTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[{}]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

export function computeTitleSimilarity(a: string, b: string): number {
  const tokA = new Set(normalizeTextTokens(a));
  const tokB = new Set(normalizeTextTokens(b));
  if (tokA.size === 0 || tokB.size === 0) return 0;
  let inter = 0;
  for (const t of tokA) {
    if (tokB.has(t)) inter++;
  }
  const union = tokA.size + tokB.size - inter;
  const jaccard = union === 0 ? 0 : inter / union;
  const containment = inter / Math.min(tokA.size, tokB.size);
  return Math.max(jaccard, containment * 0.9);
}

function firstAuthorSurname(authorField?: string): string {
  if (!authorField) return "";
  const first = authorField.split(/\s+and\s+/i)[0]?.replace(/[{}]/g, "").trim() || "";
  if (first.includes(",")) {
    return first.split(",")[0].trim().toLowerCase();
  }
  const parts = first.split(/\s+/);
  return (parts[parts.length - 1] || "").toLowerCase();
}


function titleJaccard(a: string, b: string): number {
  const tokA = new Set(normalizeTextTokens(a));
  const tokB = new Set(normalizeTextTokens(b));
  if (tokA.size === 0 || tokB.size === 0) return 0;
  let inter = 0;
  for (const t of tokA) {
    if (tokB.has(t)) inter++;
  }
  const union = tokA.size + tokB.size - inter;
  return union === 0 ? 0 : inter / union;
}

/**
 * A published-version upgrade must be the same work, not a later paper that
 * merely reuses the same words. Require a near-identical title token set and
 * the same first-author surname. A missing author is not enough evidence.
 */
function isPublishedVersionCandidate(
  entryTitle: string,
  entryYear: number | undefined,
  surname: string,
  rec: ScholarRecord,
): boolean {
  if (rec.isPreprint || !rec.venue) return false;
  if (titleJaccard(entryTitle, rec.title) < 0.85) return false;
  if (!surname || rec.authors.length === 0) return false;
  if (!recordFirstAuthorMatches(rec, surname)) return false;
  if (rec.venue && /arxiv|biorxiv|medrxiv|ssrn|zenodo|research square|research archive|repository|preprint/i.test(rec.venue)) return false;
  if (entryYear && rec.year && rec.year < entryYear) return false;
  return true;
}

function recordHasSurname(record: ScholarRecord, surname: string): boolean {
  if (!surname || record.authors.length === 0) return true;
  return record.authors.some((a) => a.toLowerCase().includes(surname));
}

function recordFirstAuthorMatches(record: ScholarRecord, surname: string): boolean {
  if (!surname || record.authors.length === 0) return false;
  const first = record.authors[0].replace(/[{}]/g, "").trim();
  const candidate = first.includes(",")
    ? first.split(",")[0].trim().toLowerCase()
    : (first.split(/\s+/).pop() || "").toLowerCase();
  return candidate === surname.toLowerCase();
}

/**
 * Some registries return venue names in lowercase (e.g. INSPIRE lists NeurIPS as
 * "neural information processing systems"). Restore display casing for known venues.
 */
const KNOWN_VENUE_CASING: Record<string, string> = {
  "neural information processing systems": "Neural Information Processing Systems",
  "advances in neural information processing systems": "Advances in Neural Information Processing Systems",
};

export function normalizeVenueName(venue: string): string {
  const trimmed = venue.trim();
  const m = trimmed.match(/^(.*?)(\s*\([^()]*\))?$/);
  const base = (m?.[1] ?? trimmed).trim();
  const suffix = m?.[2] ?? "";
  const fixed = KNOWN_VENUE_CASING[base.toLowerCase()];
  return fixed ? `${fixed}${suffix}` : trimmed;
}

function buildUpgradedEntry(base: BibTeXEntry, pub: ScholarRecord): BibTeXEntry {
  const fields: Record<string, string> = { ...base.fields };
  const targetType = pub.workType === "inproceedings" ? "inproceedings" : pub.workType === "book" ? "book" : "article";

  if (pub.title) {
    fields.title = protectTitleAcronyms(pub.title).fixed;
  }
  if (pub.authors.length > 0 && !fields.author) {
    fields.author = pub.authors.join(" and ");
  }
  if (pub.year) fields.year = String(pub.year);
  if (pub.venue) {
    const venue = normalizeVenueName(pub.venue);
    if (targetType === "inproceedings") {
      fields.booktitle = venue;
      delete fields.journal;
    } else {
      fields.journal = venue;
    }
  }
  if (pub.volume) fields.volume = pub.volume;
  if (pub.issue) fields.number = pub.issue;
  if (pub.pages) fields.pages = pub.pages;
  if (pub.publisher) fields.publisher = pub.publisher;
  if (pub.doi && !isArxivDoi(pub.doi)) {
    fields.doi = pub.doi;
  } else {
    delete fields.doi;
    if (!fields.eprint) {
      const id = extractArxivId(base);
      if (id) fields.eprint = id.replace(/v\d+$/i, "");
    }
  }

  return {
    type: targetType,
    key: base.key,
    fields,
  };
}

export async function auditSingleEntry(
  entry: BibTeXEntry,
  hygieneIssues: HygieneIssue[],
  fixedEntry: BibTeXEntry,
  opts: { fetchFn?: typeof fetch } = {}
): Promise<AuditResult> {
  const fetchFn = opts.fetchFn || fetch;
  const issues: AuditIssue[] = [];
  const doi = normalizeDoi(entry.fields.doi);
  const arxivId = extractArxivId(entry);
  const title = entry.fields.title?.replace(/[{}]/g, "").trim() || "";
  const entryYear = entry.fields.year ? Number.parseInt(entry.fields.year, 10) : undefined;
  const surname = firstAuthorSurname(entry.fields.author);

  let matchedRecord: ScholarRecord | undefined;
  let upgradedEntry: BibTeXEntry | undefined;
  let status: AuditStatus = "unverified";

  // 1. Live DOI check against Crossref + OpenAlex in parallel
  if (doi) {
    const [crRes, oaRes] = await Promise.all([
      fetchCrossrefByDoi(doi, fetchFn),
      fetchOpenAlexByDoi(doi, fetchFn),
    ]);

    const cr = crRes.record;
    const oa = oaRes.record;
    matchedRecord = cr || oa;

    if (!matchedRecord && crRes.notFound404 && oaRes.notFound404) {
      status = "hallucinated";
      issues.push({
        severity: "critical",
        code: "HALLUCINATED_DOI",
        title: "Invalid / Non-Existent DOI",
        detail: `DOI "${doi}" returned 404 from both Crossref and OpenAlex. This citation may be AI-hallucinated or mistyped.`,
      });
    } else if (matchedRecord) {
      const isRetracted = Boolean(cr?.isRetracted || oa?.isRetracted);
      if (isRetracted) {
        status = "retracted";
        const notice = cr?.retractionNotice || oa?.retractionNotice || "Paper marked as retracted";
        const datePart = cr?.retractionDate ? ` (${cr.retractionDate})` : "";
        issues.push({
          severity: "critical",
          code: "RETRACTED_PAPER",
          title: "Retracted Paper Detected",
          detail: `${notice}${datePart}. Citing a retracted paper risks desk rejection or ethics review.`,
        });
      }

      // Check title / year / author mismatch
      if (title && matchedRecord.title) {
        const sim = computeTitleSimilarity(title, matchedRecord.title);
        const yearMismatch = Boolean(entryYear && matchedRecord.year && Math.abs(entryYear - matchedRecord.year) >= 2);
        const authorOk = recordHasSurname(matchedRecord, surname);

        if (sim < 0.45 || (sim < 0.65 && yearMismatch && !authorOk)) {
          if (status !== "retracted") status = "mismatch";
          issues.push({
            severity: "critical",
            code: "METADATA_MISMATCH",
            title: "DOI Metadata Mismatch",
            detail: `DOI "${doi}" actually resolves to "${matchedRecord.title}" (${matchedRecord.year ?? "?"}), not "${title}".`,
          });
        } else {
          if (yearMismatch) {
            issues.push({
              severity: "warning",
              code: "YEAR_MISMATCH",
              title: "Publication Year Mismatch",
              detail: `BibTeX lists year ${entryYear}, while Crossref/OpenAlex reports ${matchedRecord.year}.`,
            });
          }
          if (!authorOk) {
            issues.push({
              severity: "warning",
              code: "AUTHOR_MISMATCH",
              title: "First Author Mismatch",
              detail: `First author surname "${surname}" not found in scholarly record (${matchedRecord.authors.slice(0, 3).join("; ")}).`,
            });
          }
          if (status === "unverified") status = "verified";
        }
      } else if (status === "unverified") {
        status = "verified";
      }
    }
  } else if (title) {
    // 2. No DOI provided: search Crossref + OpenAlex by title
    const [crHits, oaHits] = await Promise.all([
      searchCrossrefByTitle(title, fetchFn),
      searchOpenAlexByTitle(title, fetchFn),
    ]);
    const candidates = [...crHits, ...oaHits];
    let best: { rec: ScholarRecord; sim: number } | undefined;
    for (const rec of candidates) {
      const sim = computeTitleSimilarity(title, rec.title);
      if (!best || sim > best.sim) {
        best = { rec, sim };
      }
    }

    if (best && best.sim >= 0.72) {
      matchedRecord = best.rec;
      if (best.rec.isRetracted) {
        status = "retracted";
        issues.push({
          severity: "critical",
          code: "RETRACTED_PAPER",
          title: "Retracted Paper Detected",
          detail: best.rec.retractionNotice || "Matched scholarly record is flagged as retracted.",
        });
      } else {
        status = "verified";
      }
    } else if (candidates.length > 0) {
      status = "hallucinated";
      issues.push({
        severity: "warning",
        code: "UNMATCHED_TITLE",
        title: "No Exact Match in Crossref / OpenAlex",
        detail: `Could not verify "${title}" in public scholarly registries. Double-check for AI hallucination or typo.`,
      });
    }
  }

  // 3. arXiv Preprint -> Peer-Reviewed Published Version Upgrade Check
  const isArxivEntry =
    Boolean(arxivId) &&
    (!entry.fields.journal || /arxiv/i.test(entry.fields.journal)) &&
    !entry.fields.booktitle;

  if (isArxivEntry && status !== "retracted" && arxivId) {
    let lookupTitle = title;
    let lookupSurname = surname;
    let lookupYear = entryYear;
    if (!lookupTitle || lookupTitle.toLowerCase().startsWith("arxiv:") || !lookupSurname) {
      const meta = await fetchDataCiteArxivMetadata(arxivId, fetchFn);
      if (meta?.title && (!lookupTitle || lookupTitle.toLowerCase().startsWith("arxiv:"))) lookupTitle = meta.title;
      if (meta?.authors?.length && !lookupSurname) lookupSurname = firstAuthorSurname(meta.authors.join(" and "));
      if (!lookupYear && meta?.year) lookupYear = meta.year;
    }

    const [crPubs, crAuthorPubs, oaPubs, oaDirect] = await Promise.all([
      lookupTitle ? searchCrossrefByTitle(lookupTitle, fetchFn) : Promise.resolve([]),
      lookupTitle ? searchCrossrefByTitleAndAuthor(lookupTitle, lookupSurname, fetchFn) : Promise.resolve([]),
      lookupTitle ? searchOpenAlexByTitle(lookupTitle, fetchFn) : Promise.resolve([]),
      fetchOpenAlexByDoi(`10.48550/arXiv.${arxivId.replace(/v\d+$/i, "")}`, fetchFn),
    ]);
    const oaDirectRecords = oaDirect.record ? [oaDirect.record] : [];
    let publishedCandidate = [...crAuthorPubs, ...crPubs, ...oaDirectRecords, ...oaPubs]
      .filter((rec) => isPublishedVersionCandidate(lookupTitle, lookupYear, lookupSurname, rec))
      .sort((a, b) => titleJaccard(lookupTitle, b.title) - titleJaccard(lookupTitle, a.title))[0];

    if (!publishedCandidate) {
      const inspire = await lookupInspirePublishedVersion(arxivId, lookupTitle, lookupSurname, lookupYear, fetchFn);
      if (inspire && isPublishedVersionCandidate(lookupTitle, lookupYear, lookupSurname, inspire)) {
        publishedCandidate = inspire;
      }
    } else if (!publishedCandidate.doi || isArxivDoi(publishedCandidate.doi)) {
      const inspire = await lookupInspirePublishedVersion(arxivId, lookupTitle, lookupSurname, lookupYear, fetchFn);
      if (inspire?.doi && !isArxivDoi(inspire.doi)) publishedCandidate = { ...publishedCandidate, doi: inspire.doi };
    }

    if (publishedCandidate) {
      upgradedEntry = buildUpgradedEntry(fixedEntry, publishedCandidate);
      matchedRecord = publishedCandidate;
      status = "preprint_upgradable";
      issues.push({
        severity: "info",
        code: "ARXIV_PUBLISHED_VERSION",
        title: "Peer-Reviewed Published Version Found",
        detail: `arXiv:${arxivId} was formally published in "${publishedCandidate.venue}" (${publishedCandidate.year ?? ""}). Upgrade with 1 click.`,
      });
    }
  }

  // 4. Add hygiene issues
  for (const h of hygieneIssues) {
    issues.push({
      severity: h.severity,
      code: h.code,
      title: h.code.replace(/_/g, " "),
      detail: h.message,
    });
  }

  if (status === "verified" && hygieneIssues.some((h) => h.severity === "warning")) {
    status = "hygiene_warning";
  }

  return {
    entry,
    fixedEntry,
    upgradedEntry,
    status,
    issues,
    hygieneIssues,
    matchedRecord,
    arxivId,
    auditedAt: Date.now(),
  };
}

export async function auditBatch(
  entries: BibTeXEntry[],
  opts: { fetchFn?: typeof fetch; concurrency?: number } = {}
): Promise<AuditResult[]> {
  const { issuesByIndex, fixedEntries } = analyzeAndFixHygiene(entries);
  const concurrency = Math.max(1, Math.min(opts.concurrency ?? 4, 6));
  const results: AuditResult[] = new Array(entries.length);

  let nextIdx = 0;
  const worker = async () => {
    while (nextIdx < entries.length) {
      const idx = nextIdx++;
      results[idx] = await auditSingleEntry(
        entries[idx],
        issuesByIndex[idx],
        fixedEntries[idx],
        { fetchFn: opts.fetchFn }
      );
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, entries.length) }, worker));
  return results;
}
