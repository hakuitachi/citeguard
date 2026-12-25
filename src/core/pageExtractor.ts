import { BibTeXEntry, normalizeDoi, protectTitleAcronyms } from "./bibtexParser";

export type SupportedSite = "google_scholar" | "arxiv" | "ieee" | "pubmed" | "overleaf" | "generic";

export interface ExtractedPageData {
  site: SupportedSite;
  url: string;
  entries: BibTeXEntry[];
}

function makeCiteKey(authors: string, year: string, title: string): string {
  const firstAuthor = (authors.split(/\s+and\s+|,/i)[0] || "paper")
    .replace(/[^a-zA-Z]/g, "")
    .toLowerCase();
  const titleWord = (title.replace(/[^a-zA-Z0-9\s]/g, "").split(/\s+/).find((w) => w.length > 3) || "work")
    .toLowerCase();
  return `${firstAuthor || "ref"}${year || "nd"}${titleWord}`;
}

function metaAll(doc: Document, name: string): string[] {
  return Array.from(doc.querySelectorAll(`meta[name="${name}"]`))
    .map((el) => el.getAttribute("content")?.trim() || "")
    .filter(Boolean);
}

function metaOne(doc: Document, name: string): string {
  return metaAll(doc, name)[0] || "";
}

export function detectSite(url: string): SupportedSite {
  if (/scholar\.google\./i.test(url)) return "google_scholar";
  if (/arxiv\.org/i.test(url)) return "arxiv";
  if (/ieeexplore\.ieee\.org/i.test(url)) return "ieee";
  if (/pubmed\.ncbi\.nlm\.nih\.gov/i.test(url)) return "pubmed";
  if (/overleaf\.com/i.test(url)) return "overleaf";
  return "generic";
}

function extractFromCitationMetaTags(doc: Document, url: string): BibTeXEntry | null {
  const title = metaOne(doc, "citation_title") || doc.querySelector("h1.title, h1.heading-title, h1.document-title")?.textContent?.replace(/^Title:/i, "").trim() || "";
  if (!title) return null;

  const authorsList = metaAll(doc, "citation_author");
  const author = authorsList.join(" and ");
  const rawDate = metaOne(doc, "citation_publication_date") || metaOne(doc, "citation_date") || metaOne(doc, "citation_online_date");
  const yearMatch = rawDate.match(/\b(19|20)\d{2}\b/);
  const year = yearMatch ? yearMatch[0] : "";

  const journal = metaOne(doc, "citation_journal_title");
  const conference = metaOne(doc, "citation_conference_title");
  const volume = metaOne(doc, "citation_volume");
  const issue = metaOne(doc, "citation_issue");
  const firstPage = metaOne(doc, "citation_firstpage");
  const lastPage = metaOne(doc, "citation_lastpage");
  const pages = firstPage && lastPage ? `${firstPage}--${lastPage}` : firstPage;
  const doi = normalizeDoi(metaOne(doc, "citation_doi"));
  const arxivId = metaOne(doc, "citation_arxiv_id") || url.match(/arxiv\.org\/(?:abs|pdf)\/(\d{4}\.\d{4,5}|[a-z-]+\/\d{7})/i)?.[1] || "";

  const type = conference ? "inproceedings" : journal ? "article" : arxivId ? "misc" : "article";
  const fields: Record<string, string> = {};
  if (author) fields.author = author;
  fields.title = protectTitleAcronyms(title).fixed;
  if (conference) fields.booktitle = conference;
  else if (journal) fields.journal = journal;
  else if (arxivId) fields.journal = `arXiv preprint arXiv:${arxivId}`;
  if (year) fields.year = year;
  if (volume) fields.volume = volume;
  if (issue) fields.number = issue;
  if (pages) fields.pages = pages;
  if (doi) fields.doi = doi;
  if (arxivId) {
    fields.eprint = arxivId;
    fields.archiveprefix = "arXiv";
  }
  fields.url = url;

  return {
    type,
    key: makeCiteKey(author, year, title),
    fields,
  };
}

function extractGoogleScholarList(doc: Document): BibTeXEntry[] {
  const cards = Array.from(doc.querySelectorAll(".gs_r.gs_or.gs_scl, .gs_ri"));
  const seen = new Set<string>();
  const entries: BibTeXEntry[] = [];

  for (const card of cards) {
    const titleEl = card.querySelector(".gs_rt a, .gs_rt");
    const title = titleEl?.textContent?.replace(/^\[[A-Z]+\]\s*/g, "").trim() || "";
    if (!title || seen.has(title)) continue;
    seen.add(title);

    const metaText = card.querySelector(".gs_a")?.textContent?.trim() || "";
    const parts = metaText.split(" - ");
    const authorsRaw = (parts[0] || "").replace(/…/g, "").trim();
    const authors = authorsRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .join(" and ");

    const venueAndYear = parts[1] || "";
    const yearMatch = metaText.match(/\b(19|20)\d{2}\b/);
    const year = yearMatch ? yearMatch[0] : "";
    const venue = venueAndYear.replace(/,?\s*(19|20)\d{2}.*$/, "").trim();

    const href = (card.querySelector(".gs_rt a") as HTMLAnchorElement | null)?.href || "";
    const arxivMatch = href.match(/arxiv\.org\/(?:abs|pdf)\/(\d{4}\.\d{4,5})/i);
    const doiMatch = href.match(/(10\.\d{4,9}\/[^\s?#&]+)/i);

    const fields: Record<string, string> = {
      title: protectTitleAcronyms(title).fixed,
    };
    if (authors) fields.author = authors;
    if (venue) fields.journal = venue;
    if (year) fields.year = year;
    if (doiMatch) {
      const d = normalizeDoi(decodeURIComponent(doiMatch[1]));
      if (d) fields.doi = d;
    }
    if (arxivMatch) {
      fields.eprint = arxivMatch[1];
      fields.archiveprefix = "arXiv";
    }
    if (href) fields.url = href;

    entries.push({
      type: arxivMatch && !venue ? "misc" : "article",
      key: makeCiteKey(authors, year, title),
      fields,
    });
  }

  return entries;
}

export function extractEntriesFromDocument(doc: Document, url: string): ExtractedPageData {
  const site = detectSite(url);

  if (site === "google_scholar") {
    const list = extractGoogleScholarList(doc);
    if (list.length > 0) return { site, url, entries: list };
  }

  const single = extractFromCitationMetaTags(doc, url);
  if (single) {
    return { site, url, entries: [single] };
  }

  return { site, url, entries: [] };
}
