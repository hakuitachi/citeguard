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
  searchOpenAlexByTitle,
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
  if (!recordHasSurname(rec, surname)) return false;
  if (entryYear && rec.year && rec.year < entryYear) return false;
  return true;
}

function recordHasSurname(record: ScholarRecord, surname: string): boolean {
  if (!surname || record.authors.length === 0) return true;
  return record.authors.some((a) => a.toLowerCase().includes(surname));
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
    if (targetType === "inproceedings") {
      fields.booktitle = pub.venue;
      delete fields.journal;
    } else {
      fields.journal = pub.venue;
    }
  }
  if (pub.volume) fields.volume = pub.volume;
  if (pub.issue) fields.number = pub.issue;
  if (pub.pages) fields.pages = pub.pages;
  if (pub.publisher) fields.publisher = pub.publisher;
  if (pub.doi) fields.doi = pub.doi;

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

  if (isArxivEntry && title && status !== "retracted") {
    const [crPubs, oaPubs] = await Promise.all([
      searchCrossrefByTitle(title, fetchFn),
      searchOpenAlexByTitle(title, fetchFn),
    ]);
    const publishedCandidate = [...crPubs, ...oaPubs]
      .filter((rec) => isPublishedVersionCandidate(title, entryYear, surname, rec))
      .sort((a, b) => titleJaccard(title, b.title) - titleJaccard(title, a.title))[0];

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
