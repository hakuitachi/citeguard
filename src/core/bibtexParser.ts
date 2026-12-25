/**
 * CiteGuard BibTeX Parser, Hygiene Fixer, Serializer & Custom Format Exporter.
 * 100% browser-local, zero external dependencies.
 */

export interface BibTeXEntry {
  type: string; // e.g. "article", "inproceedings", "misc"
  key: string; // e.g. "vaswani2017attention"
  fields: Record<string, string>;
  raw?: string;
}

export interface HygieneIssue {
  code:
    | "DUPLICATE_KEY"
    | "MISSING_REQUIRED_FIELD"
    | "UNPROTECTED_ACRONYM"
    | "MESSY_AUTHOR_FORMAT"
    | "MALFORMED_DOI"
    | "MISSING_YEAR";
  severity: "warning" | "info";
  field?: string;
  message: string;
}

export interface ParseResult {
  entries: BibTeXEntry[];
  errors: string[];
}

const PROTECTED_ACRONYMS = [
  "IEEE", "ACM", "AAAI", "IJCAI", "ICML", "NeurIPS", "CVPR", "ICCV", "ECCV",
  "ACL", "EMNLP", "NAACL", "ICLR", "SIGIR", "KDD", "WWW", "OSDI", "SOSP",
  "LLM", "LLMs", "NLP", "CNN", "CNNs", "RNN", "GNN", "GNNs", "GAN", "GANs",
  "ViT", "BERT", "RoBERTa", "GPT", "LoRA", "RLHF", "RAG", "MoE", "ResNet",
  "GPU", "GPUs", "CPU", "TPU", "FPGA", "ASIC", "IoT", "UAV", "MRI", "CT",
  "DNA", "RNA", "CRISPR", "COVID-19", "SARS-CoV-2", "3D", "2D", "4D",
  "LaTeX", "BibTeX", "arXiv", "SQL", "NoSQL", "HTTP", "HTTPS", "API",
  "STEM", "SIMD", "CUDA", "OpenAI", "PyTorch", "TensorFlow", "Bayesian",
  "Markov", "Monte Carlo", "Gaussian", "Fourier", "Kalman", "Euler", "Navier-Stokes",
];

const REQUIRED_FIELDS: Record<string, string[]> = {
  article: ["author", "title", "journal", "year"],
  inproceedings: ["author", "title", "booktitle", "year"],
  conference: ["author", "title", "booktitle", "year"],
  book: ["title", "publisher", "year"],
  misc: ["title", "year"],
  phdthesis: ["author", "title", "school", "year"],
  techreport: ["author", "title", "institution", "year"],
  incollection: ["author", "title", "booktitle", "year"],
};

function stripOuterDelimiters(val: string): string {
  const s = val.trim();
  if ((s.startsWith("{") && s.endsWith("}")) || (s.startsWith('"') && s.endsWith('"'))) {
    return s.slice(1, -1);
  }
  return s;
}

export function parseBibTeX(input: string): ParseResult {
  const entries: BibTeXEntry[] = [];
  const errors: string[] = [];
  const strings: Record<string, string> = {};

  let i = 0;
  const len = input.length;

  const skipWsAndComments = () => {
    while (i < len) {
      const ch = input[i];
      if (/\s/.test(ch)) {
        i++;
      } else if (ch === "%") {
        while (i < len && input[i] !== "\n") i++;
      } else {
        break;
      }
    }
  };

  const readBalanced = (openChar: string, closeChar: string): string => {
    let depth = 0;
    const start = i;
    while (i < len) {
      const ch = input[i];
      if (ch === "\\" && i + 1 < len) {
        i += 2;
        continue;
      }
      if (ch === openChar) depth++;
      else if (ch === closeChar) {
        depth--;
        if (depth === 0) {
          i++;
          return input.slice(start, i);
        }
      }
      i++;
    }
    return input.slice(start);
  };

  const readQuoted = (): string => {
    const start = i;
    i++; // skip opening "
    let braceDepth = 0;
    while (i < len) {
      const ch = input[i];
      if (ch === "\\" && i + 1 < len) {
        i += 2;
        continue;
      }
      if (ch === "{") braceDepth++;
      else if (ch === "}") braceDepth = Math.max(0, braceDepth - 1);
      else if (ch === '"' && braceDepth === 0) {
        i++;
        return input.slice(start, i);
      }
      i++;
    }
    return input.slice(start);
  };

  const readValue = (): string => {
    const parts: string[] = [];
    while (i < len) {
      skipWsAndComments();
      if (i >= len) break;
      const ch = input[i];
      if (ch === "{") {
        parts.push(stripOuterDelimiters(readBalanced("{", "}")));
      } else if (ch === '"') {
        parts.push(stripOuterDelimiters(readQuoted()));
      } else {
        const start = i;
        while (i < len && !/[,}#\s)]/.test(input[i])) i++;
        const token = input.slice(start, i).trim();
        if (token) {
          const macro = strings[token.toLowerCase()];
          parts.push(macro !== undefined ? macro : token);
        }
      }
      skipWsAndComments();
      if (input[i] === "#") {
        i++;
        continue;
      }
      break;
    }
    return parts.join("").replace(/\s+/g, " ").trim();
  };

  while (i < len) {
    const atIdx = input.indexOf("@", i);
    if (atIdx === -1) break;
    const entryStart = atIdx;
    i = atIdx + 1;
    skipWsAndComments();

    const typeStart = i;
    while (i < len && /[a-zA-Z0-9_-]/.test(input[i])) i++;
    const rawType = input.slice(typeStart, i).toLowerCase();
    skipWsAndComments();

    if (!rawType || (input[i] !== "{" && input[i] !== "(")) {
      continue;
    }

    const openDelim = input[i];
    const closeDelim = openDelim === "{" ? "}" : ")";

    if (rawType === "comment" || rawType === "preamble") {
      readBalanced(openDelim, closeDelim);
      continue;
    }

    if (rawType === "string") {
      const body = stripOuterDelimiters(readBalanced(openDelim, closeDelim));
      const eq = body.indexOf("=");
      if (eq !== -1) {
        const k = body.slice(0, eq).trim().toLowerCase();
        const v = stripOuterDelimiters(body.slice(eq + 1).trim());
        strings[k] = v;
      }
      continue;
    }

    i++; // skip opening { or (
    skipWsAndComments();

    const keyStart = i;
    while (i < len && input[i] !== "," && input[i] !== closeDelim && !/\s/.test(input[i])) {
      i++;
    }
    const key = input.slice(keyStart, i).trim();
    skipWsAndComments();

    if (input[i] === ",") {
      i++;
    } else if (input[i] !== closeDelim) {
      errors.push(`Malformed entry header near "@${rawType}{${key}"`);
    }

    const fields: Record<string, string> = {};
    while (i < len) {
      skipWsAndComments();
      if (i >= len || input[i] === closeDelim) {
        if (input[i] === closeDelim) i++;
        break;
      }
      const nameStart = i;
      while (i < len && /[a-zA-Z0-9_-]/.test(input[i])) i++;
      const fieldName = input.slice(nameStart, i).trim().toLowerCase();
      skipWsAndComments();
      if (!fieldName) {
        i++;
        continue;
      }
      if (input[i] === "=") {
        i++;
        const value = readValue();
        fields[fieldName] = value;
      }
      skipWsAndComments();
      if (input[i] === ",") i++;
    }

    if (key) {
      entries.push({
        type: rawType,
        key,
        fields,
        raw: input.slice(entryStart, i).trim(),
      });
    } else {
      errors.push(`Skipped @${rawType} entry with empty citation key.`);
    }
  }

  return { entries, errors };
}

export function normalizeDoi(raw?: string): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "")
    .replace(/[\s.,;]+$/, "");
  return /^10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+$/.test(cleaned) ? cleaned : undefined;
}

export function extractArxivId(entry: BibTeXEntry): string | undefined {
  const candidates = [
    entry.fields.eprint,
    entry.fields.arxivid,
    entry.fields.url,
    entry.fields.journal,
    entry.fields.note,
    entry.fields.doi,
  ].filter(Boolean) as string[];

  for (const text of candidates) {
    // New-style arXiv ID: 2401.12345 or 2401.12345v2
    const modern = text.match(/(?:arxiv[:\/.\s]+|abs\/|pdf\/|10\.48550\/arxiv\.)(\d{4}\.\d{4,5})(?:v\d+)?/i);
    if (modern) return modern[1];
    // Standalone eprint field like "2305.10403"
    if (text === entry.fields.eprint) {
      const bare = text.trim().match(/^(\d{4}\.\d{4,5})(?:v\d+)?$/);
      if (bare) return bare[1];
    }
    // Old-style arXiv ID: cs/0601001
    const legacy = text.match(/(?:arxiv[:\/.\s]+|abs\/)([a-z-]+\/\d{7})(?:v\d+)?/i);
    if (legacy) return legacy[1];
  }
  return undefined;
}

export function protectTitleAcronyms(title: string): { fixed: string; changed: boolean } {
  let result = title;
  let changed = false;

  for (const term of PROTECTED_ACRONYMS) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(^|[\\s(\\[/:"'-])(${escaped})(?=[\\s)\\].,;:!?"'/-]|$)`, "g");
    result = result.replace(regex, (match, prefix, word, offset, full) => {
      // Check if already inside braces
      const before = full.slice(0, offset + prefix.length);
      let depth = 0;
      for (let idx = 0; idx < before.length; idx++) {
        if (before[idx] === "{") depth++;
        else if (before[idx] === "}") depth = Math.max(0, depth - 1);
      }
      if (depth > 0) return match;
      changed = true;
      return `${prefix}{${word}}`;
    });
  }

  return { fixed: result, changed };
}

export function normalizeAuthors(author: string): { fixed: string; changed: boolean } {
  let fixed = author
    .replace(/\s*;\s*/g, " and ")
    .replace(/\s+&\s+/g, " and ")
    .replace(/\s+AND\s+/g, " and ")
    .replace(/\s+/g, " ")
    .trim();

  // Fix common ", and " -> " and "
  fixed = fixed.replace(/,\s+and\s+/g, " and ");
  return { fixed, changed: fixed !== author.trim() };
}

export function analyzeAndFixHygiene(entries: BibTeXEntry[]): {
  issuesByIndex: HygieneIssue[][];
  fixedEntries: BibTeXEntry[];
} {
  const keyCounts = new Map<string, number>();
  const keySeen = new Map<string, number>();
  for (const e of entries) {
    keyCounts.set(e.key, (keyCounts.get(e.key) ?? 0) + 1);
  }

  const issuesByIndex: HygieneIssue[][] = [];
  const fixedEntries: BibTeXEntry[] = [];

  for (const entry of entries) {
    const issues: HygieneIssue[] = [];
    const fixedFields: Record<string, string> = { ...entry.fields };
    let fixedKey = entry.key;

    // 1. Duplicate key check
    const totalForKey = keyCounts.get(entry.key) ?? 1;
    if (totalForKey > 1) {
      const seen = keySeen.get(entry.key) ?? 0;
      keySeen.set(entry.key, seen + 1);
      const suffix = String.fromCharCode(97 + (seen % 26));
      fixedKey = `${entry.key}${suffix}`;
      issues.push({
        code: "DUPLICATE_KEY",
        severity: "warning",
        message: `Duplicate BibTeX key "${entry.key}" — suggested unique key "${fixedKey}".`,
      });
    }

    // 2. Required fields
    const req = REQUIRED_FIELDS[entry.type] ?? ["title", "year"];
    for (const field of req) {
      if (!entry.fields[field] || entry.fields[field].trim() === "") {
        issues.push({
          code: field === "year" ? "MISSING_YEAR" : "MISSING_REQUIRED_FIELD",
          severity: "warning",
          field,
          message: `Missing recommended field "${field}" for @${entry.type}.`,
        });
      }
    }

    // 3. Title acronym protection
    if (entry.fields.title) {
      const { fixed, changed } = protectTitleAcronyms(entry.fields.title);
      if (changed) {
        fixedFields.title = fixed;
        issues.push({
          code: "UNPROTECTED_ACRONYM",
          severity: "info",
          field: "title",
          message: "Title contains acronyms/proper nouns without {braces}; BibTeX styles may lowercase them.",
        });
      }
    }

    // 4. Author formatting
    if (entry.fields.author) {
      const { fixed, changed } = normalizeAuthors(entry.fields.author);
      if (changed) {
        fixedFields.author = fixed;
        issues.push({
          code: "MESSY_AUTHOR_FORMAT",
          severity: "info",
          field: "author",
          message: 'Author separator normalized to standard BibTeX "and" syntax.',
        });
      }
    }

    // 5. DOI syntax check
    if (entry.fields.doi) {
      const norm = normalizeDoi(entry.fields.doi);
      if (!norm) {
        issues.push({
          code: "MALFORMED_DOI",
          severity: "warning",
          field: "doi",
          message: `DOI "${entry.fields.doi}" does not match valid 10.xxxx/... syntax.`,
        });
      } else if (norm !== entry.fields.doi.trim()) {
        fixedFields.doi = norm;
      }
    }

    issuesByIndex.push(issues);
    fixedEntries.push({
      type: entry.type,
      key: fixedKey,
      fields: fixedFields,
    });
  }

  return { issuesByIndex, fixedEntries };
}

const FIELD_ORDER = [
  "author",
  "title",
  "journal",
  "booktitle",
  "year",
  "volume",
  "number",
  "pages",
  "publisher",
  "doi",
  "url",
  "eprint",
  "archiveprefix",
  "primaryclass",
  "note",
];

export function serializeBibTeX(entry: BibTeXEntry): string {
  const keys = Object.keys(entry.fields).sort((a, b) => {
    const ia = FIELD_ORDER.indexOf(a);
    const ib = FIELD_ORDER.indexOf(b);
    if (ia === -1 && ib === -1) return a.localeCompare(b);
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });

  const lines = keys
    .filter((k) => entry.fields[k] !== undefined && entry.fields[k] !== "")
    .map((k) => `  ${k.padEnd(13)} = {${entry.fields[k]}}`);

  return `@${entry.type}{${entry.key},\n${lines.join(",\n")}\n}`;
}

export function serializeBibTeXBatch(entries: BibTeXEntry[]): string {
  return entries.map(serializeBibTeX).join("\n\n");
}

function stripBraces(s: string): string {
  return s.replace(/[{}]/g, "").trim();
}

export function formatAPA(entry: BibTeXEntry): string {
  const author = stripBraces(entry.fields.author || "Unknown Author");
  const year = entry.fields.year || "n.d.";
  const title = stripBraces(entry.fields.title || "Untitled");
  const venue = stripBraces(entry.fields.journal || entry.fields.booktitle || "");
  const vol = entry.fields.volume ? `, ${entry.fields.volume}` : "";
  const num = entry.fields.number ? `(${entry.fields.number})` : "";
  const pages = entry.fields.pages ? `, ${entry.fields.pages}` : "";
  const doi = entry.fields.doi ? ` https://doi.org/${normalizeDoi(entry.fields.doi) ?? entry.fields.doi}` : "";
  return `${author} (${year}). ${title}.${venue ? ` ${venue}${vol}${num}${pages}.` : ""}${doi}`;
}

export function formatIEEE(entry: BibTeXEntry): string {
  const author = stripBraces(entry.fields.author || "Unknown Author").replace(/\s+and\s+/g, ", ");
  const title = stripBraces(entry.fields.title || "Untitled");
  const venue = stripBraces(entry.fields.journal || entry.fields.booktitle || "");
  const vol = entry.fields.volume ? `, vol. ${entry.fields.volume}` : "";
  const num = entry.fields.number ? `, no. ${entry.fields.number}` : "";
  const pages = entry.fields.pages ? `, pp. ${entry.fields.pages}` : "";
  const year = entry.fields.year ? `, ${entry.fields.year}` : "";
  const doi = entry.fields.doi ? `, doi: ${normalizeDoi(entry.fields.doi) ?? entry.fields.doi}.` : ".";
  return `${author}, "${title},"${venue ? ` ${venue}` : ""}${vol}${num}${pages}${year}${doi}`;
}

export function formatRIS(entry: BibTeXEntry): string {
  const typeMap: Record<string, string> = {
    article: "JOUR",
    inproceedings: "CONF",
    book: "BOOK",
    phdthesis: "THES",
    misc: "GEN",
  };
  const lines = [`TY  - ${typeMap[entry.type] ?? "GEN"}`];
  if (entry.fields.author) {
    for (const au of entry.fields.author.split(/\s+and\s+/i)) {
      lines.push(`AU  - ${stripBraces(au)}`);
    }
  }
  if (entry.fields.title) lines.push(`TI  - ${stripBraces(entry.fields.title)}`);
  if (entry.fields.journal || entry.fields.booktitle) {
    lines.push(`JO  - ${stripBraces(entry.fields.journal || entry.fields.booktitle)}`);
  }
  if (entry.fields.year) lines.push(`PY  - ${entry.fields.year}`);
  if (entry.fields.volume) lines.push(`VL  - ${entry.fields.volume}`);
  if (entry.fields.number) lines.push(`IS  - ${entry.fields.number}`);
  if (entry.fields.pages) {
    const [sp, ep] = entry.fields.pages.split(/--|-/);
    if (sp) lines.push(`SP  - ${sp.trim()}`);
    if (ep) lines.push(`EP  - ${ep.trim()}`);
  }
  if (entry.fields.doi) lines.push(`DO  - ${normalizeDoi(entry.fields.doi) ?? entry.fields.doi}`);
  lines.push("ER  - ");
  return lines.join("\n");
}
