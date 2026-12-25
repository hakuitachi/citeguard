import {
  formatAPA,
  formatIEEE,
  formatRIS,
  serializeBibTeXBatch,
} from "./bibtexParser";
import { AuditResult } from "./auditor";

export type ExportFormat = "bibtex" | "csv" | "json" | "apa" | "ieee" | "ris";

function csvEscape(v: string): string {
  if (/[",\n\r]/.test(v)) {
    return `"${v.replace(/"/g, '""')}"`;
  }
  return v;
}

export function exportAuditResults(
  results: AuditResult[],
  format: ExportFormat,
  opts: { useUpgraded?: boolean } = {}
): { content: string; mimeType: string; filename: string } {
  const useUpgraded = opts.useUpgraded ?? true;
  const entries = results.map((r) => (useUpgraded && r.upgradedEntry ? r.upgradedEntry : r.fixedEntry));

  switch (format) {
    case "bibtex":
      return {
        content: serializeBibTeXBatch(entries),
        mimeType: "application/x-bibtex;charset=utf-8",
        filename: "citeguard-cleaned.bib",
      };
    case "apa":
      return {
        content: entries.map(formatAPA).join("\n\n"),
        mimeType: "text/plain;charset=utf-8",
        filename: "citeguard-apa.txt",
      };
    case "ieee":
      return {
        content: entries.map((e, i) => `[${i + 1}] ${formatIEEE(e)}`).join("\n"),
        mimeType: "text/plain;charset=utf-8",
        filename: "citeguard-ieee.txt",
      };
    case "ris":
      return {
        content: entries.map(formatRIS).join("\n\n"),
        mimeType: "application/x-research-info-systems;charset=utf-8",
        filename: "citeguard-export.ris",
      };
    case "csv": {
      const header = ["key", "status", "title", "year", "doi", "venue", "issues"];
      const rows = results.map((r) => {
        const e = useUpgraded && r.upgradedEntry ? r.upgradedEntry : r.fixedEntry;
        return [
          e.key,
          r.status,
          (e.fields.title || "").replace(/[{}]/g, ""),
          e.fields.year || "",
          e.fields.doi || "",
          e.fields.journal || e.fields.booktitle || "",
          r.issues.map((i) => `[${i.severity}] ${i.title}`).join(" | "),
        ]
          .map(csvEscape)
          .join(",");
      });
      return {
        content: [header.join(","), ...rows].join("\n"),
        mimeType: "text/csv;charset=utf-8",
        filename: "citeguard-audit-report.csv",
      };
    }
    case "json":
      return {
        content: JSON.stringify(
          {
            tool: "CiteGuard",
            version: "1.0.0",
            exportedAt: new Date().toISOString(),
            summary: {
              total: results.length,
              verified: results.filter((r) => r.status === "verified").length,
              retracted: results.filter((r) => r.status === "retracted").length,
              hallucinated: results.filter((r) => r.status === "hallucinated").length,
              mismatch: results.filter((r) => r.status === "mismatch").length,
              preprintUpgradable: results.filter((r) => r.status === "preprint_upgradable").length,
            },
            results: results.map((r) => ({
              key: r.fixedEntry.key,
              status: r.status,
              issues: r.issues,
              entry: useUpgraded && r.upgradedEntry ? r.upgradedEntry : r.fixedEntry,
            })),
          },
          null,
          2
        ),
        mimeType: "application/json;charset=utf-8",
        filename: "citeguard-audit-report.json",
      };
  }
}
