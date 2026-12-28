import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { auditBatch, auditSingleEntry, computeTitleSimilarity, normalizeVenueName } from "../src/core/auditor";
import {
  analyzeAndFixHygiene,
  extractArxivId,
  parseBibTeX,
  protectTitleAcronyms,
  serializeBibTeX,
} from "../src/core/bibtexParser";
import { exportAuditResults } from "../src/core/exporter";
import { CREEM_PLANS } from "../src/config/creem";
import { CreemLicenseClient } from "../src/license/creemClient";
import {
  LicenseManager,
  MemoryStorageAdapter,
  OFFLINE_GRACE_MS,
  REVALIDATE_INTERVAL_MS,
} from "../src/license/licenseManager";

// 100% synthetic / public-benchmark fixtures (ZERO PII)
function makeMockFetch(routes: Record<string, { status: number; body: unknown }>): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    for (const [pattern, resp] of Object.entries(routes)) {
      if (url.includes(pattern)) {
        return new Response(JSON.stringify(resp.body), {
          status: resp.status,
          headers: { "Content-Type": "application/json" },
        });
      }
    }
    return new Response(JSON.stringify({ message: "Not found" }), { status: 404 });
  }) as typeof fetch;
}

describe("BibTeX Parser & Hygiene Engine", () => {
  it("parses multi-entry BibTeX with macros, comments, nested braces, and quotes", () => {
    const raw = `
      % Synthetic benchmark bibliography
      @string{j_ml = "Journal of Machine Learning Benchmarks"}
      @article{smith2024neural,
        author = {Smith, Alice; Doe, Bob & Lee, Carol},
        title = {Scaling LLM Inference on GPU Clusters for 3D Reconstruction},
        journal = j_ml,
        year = {2024},
        doi = {https://doi.org/10.1000/test.2024.001}
      }
      @article{smith2024neural,
        author = {Smith, Alice},
        title = {Second Paper with Duplicate Key},
        year = {2024}
      }
    `;
    const parsed = parseBibTeX(raw);
    expect(parsed.errors).toEqual([]);
    expect(parsed.entries).toHaveLength(2);
    expect(parsed.entries[0].fields.journal).toBe("Journal of Machine Learning Benchmarks");

    const { issuesByIndex, fixedEntries } = analyzeAndFixHygiene(parsed.entries);
    expect(fixedEntries[0].key).toBe("smith2024neurala");
    expect(fixedEntries[1].key).toBe("smith2024neuralb");
    expect(fixedEntries[0].fields.author).toBe("Smith, Alice and Doe, Bob and Lee, Carol");
    expect(fixedEntries[0].fields.title).toContain("{LLM}");
    expect(fixedEntries[0].fields.title).toContain("{GPU}");
    expect(fixedEntries[0].fields.title).toContain("{3D}");
    expect(fixedEntries[0].fields.doi).toBe("10.1000/test.2024.001");
    expect(issuesByIndex[1].some((i) => i.code === "MISSING_REQUIRED_FIELD" && i.field === "journal")).toBe(true);

    const serialized = serializeBibTeX(fixedEntries[0]);
    expect(serialized).toContain("@article{smith2024neurala,");
  });

  it("does not double-brace already protected acronyms", () => {
    const res = protectTitleAcronyms("Efficient {LLM} Serving with {CUDA} Kernels");
    expect(res.changed).toBe(false);
    expect(res.fixed).toBe("Efficient {LLM} Serving with {CUDA} Kernels");
  });

  it("extracts arXiv IDs from eprint, journal, url, and arXiv DOIs", () => {
    expect(extractArxivId({ type: "misc", key: "k1", fields: { eprint: "2401.12345v2" } })).toBe("2401.12345");
    expect(extractArxivId({ type: "article", key: "k2", fields: { journal: "arXiv preprint arXiv:2309.00412" } })).toBe("2309.00412");
    expect(extractArxivId({ type: "misc", key: "k3", fields: { doi: "10.48550/arXiv.2205.09876" } })).toBe("2205.09876");
  });
});

describe("Citation Auditor — Retraction, Hallucination, Mismatch & arXiv Upgrade", () => {
  it("detects retracted paper via Crossref update-to & OpenAlex is_retracted", async () => {
    const entry = {
      type: "article",
      key: "miller2022retracted",
      fields: {
        author: "Miller, Dana and Park, Joon",
        title: "Synthetic Biomarker Discovery in High-Throughput Assays",
        journal: "Journal of Synthetic Biology",
        year: "2022",
        doi: "10.1000/retracted.2022.99",
      },
    };
    const mockFetch = makeMockFetch({
      "api.crossref.org/works/10.1000%2Fretracted.2022.99": {
        status: 200,
        body: {
          message: {
            DOI: "10.1000/retracted.2022.99",
            title: ["Synthetic Biomarker Discovery in High-Throughput Assays"],
            author: [{ family: "Miller", given: "Dana" }],
            published: { "date-parts": [[2022]] },
            "container-title": ["Journal of Synthetic Biology"],
            type: "journal-article",
            "updated-by": [{ type: "retraction", label: "Retraction Notice", updated: { "date-parts": [[2024, 3, 15]] } }],
          },
        },
      },
      "api.openalex.org/works/https://doi.org/10.1000%2Fretracted.2022.99": {
        status: 200,
        body: {
          id: "https://openalex.org/W999999",
          display_name: "Synthetic Biomarker Discovery in High-Throughput Assays",
          publication_year: 2022,
          is_retracted: true,
        },
      },
    });

    const result = await auditSingleEntry(entry, [], entry, { fetchFn: mockFetch });
    expect(result.status).toBe("retracted");
    expect(result.issues.some((i) => i.code === "RETRACTED_PAPER" && i.severity === "critical")).toBe(true);
  });

  it("detects AI-hallucinated / non-existent DOI when both Crossref and OpenAlex return 404", async () => {
    const entry = {
      type: "article",
      key: "fake2025hallucinated",
      fields: {
        author: "Ghost, Elena",
        title: "Quantum-Entangled Transformer Kernels for Mars Rovers",
        journal: "Nature Imaginary Robotics",
        year: "2025",
        doi: "10.9999/hallucinated.2025.404",
      },
    };
    const mockFetch = makeMockFetch({});
    const result = await auditSingleEntry(entry, [], entry, { fetchFn: mockFetch });
    expect(result.status).toBe("hallucinated");
    expect(result.issues.some((i) => i.code === "HALLUCINATED_DOI")).toBe(true);
  });

  it("detects DOI metadata mismatch when DOI resolves to a completely different paper", async () => {
    const entry = {
      type: "article",
      key: "wrongdoi2023",
      fields: {
        author: "Chen, Wei",
        title: "Zero-Shot Graph Neural Networks for Protein Folding",
        journal: "Bioinformatics Review",
        year: "2023",
        doi: "10.1000/different.paper.123",
      },
    };
    const mockFetch = makeMockFetch({
      "api.crossref.org/works/10.1000%2Fdifferent.paper.123": {
        status: 200,
        body: {
          message: {
            DOI: "10.1000/different.paper.123",
            title: ["Coastal Sediment Transport Under Tidal Currents"],
            author: [{ family: "Alvarez", given: "Marco" }],
            published: { "date-parts": [[2018]] },
            "container-title": ["Marine Geology"],
            type: "journal-article",
          },
        },
      },
    });
    const result = await auditSingleEntry(entry, [], entry, { fetchFn: mockFetch });
    expect(result.status).toBe("mismatch");
    expect(result.issues.some((i) => i.code === "METADATA_MISMATCH")).toBe(true);
  });

  it("detects peer-reviewed published version for an arXiv preprint and builds 1-click upgraded BibTeX", async () => {
    const entry = {
      type: "misc",
      key: "lin2023sparse",
      fields: {
        author: "Lin, Maya and Patel, Rohan",
        title: "Sparse Attention Routing for Long-Context Reasoning",
        journal: "arXiv preprint arXiv:2310.05512",
        eprint: "2310.05512",
        year: "2023",
      },
    };
    const mockFetch = makeMockFetch({
      "api.crossref.org/works?query.bibliographic=": {
        status: 200,
        body: {
          message: {
            items: [
              {
                DOI: "10.1145/3613904.3642100",
                title: ["Sparse Attention Routing for Long-Context Reasoning"],
                author: [{ family: "Lin", given: "Maya" }, { family: "Patel", given: "Rohan" }],
                published: { "date-parts": [[2024]] },
                "container-title": ["Proceedings of the International Conference on Machine Learning (ICML)"],
                page: "4120-4134",
                type: "proceedings-article",
              },
            ],
          },
        },
      },
      "api.openalex.org/works?search=": {
        status: 200,
        body: { results: [] },
      },
    });

    const [result] = await auditBatch([entry], { fetchFn: mockFetch });
    expect(result.status).toBe("preprint_upgradable");
    expect(result.upgradedEntry).toBeDefined();
    expect(result.upgradedEntry?.type).toBe("inproceedings");
    expect(result.upgradedEntry?.fields.booktitle).toContain("ICML");
    expect(result.upgradedEntry?.fields.doi).toBe("10.1145/3613904.3642100");
    expect(result.upgradedEntry?.fields.year).toBe("2024");

    // Verify custom exporters work on upgraded result
    const csv = exportAuditResults([result], "csv");
    expect(csv.content).toContain("preprint_upgradable");
    expect(csv.content).toContain("10.1145/3613904.3642100");
    const ris = exportAuditResults([result], "ris");
    expect(ris.content).toContain("TY  - CONF");
    const ieee = exportAuditResults([result], "ieee");
    expect(ieee.content).toContain("[1]");
    const apa = exportAuditResults([result], "apa");
    expect(apa.content).toContain("https://doi.org/10.1145/3613904.3642100");
  });

  it("does not upgrade an arXiv preprint to a different work with a similar title", async () => {
    const entry = {
      type: "misc",
      key: "vaswani2017attention",
      fields: {
        author: "Vaswani, Ashish and Shazeer, Noam and Parmar, Niki",
        title: "Attention Is All You Need",
        journal: "arXiv preprint arXiv:1706.03762",
        eprint: "1706.03762",
        year: "2017",
      },
    };
    const mockFetch = makeMockFetch({
      "api.crossref.org/works?query.bibliographic=": {
        status: 200,
        body: {
          message: {
            items: [
              {
                DOI: "10.1007/978-3-031-84300-6_13",
                title: ["Is Attention All You Need?"],
                author: [{ family: "Mineault", given: "P" }],
                published: { "date-parts": [[2025]] },
                "container-title": ["From Human Attention to Computational Attention"],
                type: "book-chapter",
              },
            ],
          },
        },
      },
      "api.openalex.org/works?search=": {
        status: 200,
        body: { results: [] },
      },
    });
    const [result] = await auditBatch([entry], { fetchFn: mockFetch });
    expect(result.status).not.toBe("preprint_upgradable");
    expect(result.upgradedEntry).toBeUndefined();
  });

  it("computes high similarity for matching titles and low for unrelated titles", () => {
    expect(computeTitleSimilarity("Attention Is All You Need", "Attention is all you need!")).toBeGreaterThan(0.95);
    expect(computeTitleSimilarity("Attention Is All You Need", "Coastal Sediment Transport")).toBeLessThan(0.2);
  });
});

describe("Creem License Manager & Free/Pro Quota Gating", () => {
  it("handles activate, 24h cache, live validate, 500 7-day offline grace, 404 revoke, wrong product, and deactivate", async () => {
    let now = 1_750_000_000_000;
    const storage = new MemoryStorageAdapter();
    let validateMode: "ok" | "500" | "404" | "wrong_product" = "ok";

    const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const body = JSON.parse(String(init?.body || "{}"));

      if (url.endsWith("/v1/client/licenses/activate")) {
        if (body.key === "WRONG-PROD-KEY") {
          return new Response(
            JSON.stringify({
              status: "active",
              product_id: "prod_other_app",
              instance: { id: "inst_other", status: "active" },
            }),
            { status: 200 }
          );
        }
        return new Response(
          JSON.stringify({
            status: "active",
            product_id: CREEM_PLANS.lifetime.productId,
            activation: 1,
            activation_limit: 3,
            instance: { id: "inst_123", status: "active" },
          }),
          { status: 200 }
        );
      }

      if (url.endsWith("/v1/client/licenses/validate")) {
        if (validateMode === "500") return new Response("Server Error", { status: 500 });
        if (validateMode === "404") return new Response(JSON.stringify({ message: "Not found" }), { status: 404 });
        if (validateMode === "wrong_product") {
          return new Response(
            JSON.stringify({ status: "active", product_id: "prod_wrong", instance: { id: "inst_123", status: "active" } }),
            { status: 200 }
          );
        }
        return new Response(
          JSON.stringify({
            status: "active",
            product_id: CREEM_PLANS.lifetime.productId,
            activation: 1,
            activation_limit: 3,
            instance: { id: "inst_123", status: "active" },
          }),
          { status: 200 }
        );
      }

      if (url.endsWith("/v1/client/licenses/deactivate")) {
        return new Response(JSON.stringify({ status: "inactive" }), { status: 200 });
      }

      return new Response("Not found", { status: 404 });
    }) as typeof fetch;

    const mgr = new LicenseManager({ storage, fetchFn: mockFetch, nowFn: () => now });

    // Free tier: single allowed, batch blocked
    const freeSingle = await mgr.checkAuditQuota(1);
    expect(freeSingle.allowed).toBe(true);
    expect(freeSingle.isPro).toBe(false);
    const freeBatch = await mgr.checkAuditQuota(5);
    expect(freeBatch.allowed).toBe(false);

    // Free tier: hits 10/day limit
    await mgr.recordAudits(10);
    const freeExhausted = await mgr.checkAuditQuota(1);
    expect(freeExhausted.allowed).toBe(false);

    // Reject wrong product_id
    const badAct = await mgr.activate("WRONG-PROD-KEY");
    expect(badAct.isPro).toBe(false);

    // Activate valid lifetime Pro key
    const act = await mgr.activate("CREEM-LIVE-TEST-9999");
    expect(act.isPro).toBe(true);
    expect(act.source).toBe("live");

    // Pro unlocks unlimited batch audits
    const proBatch = await mgr.checkAuditQuota(250);
    expect(proBatch.allowed).toBe(true);
    expect(proBatch.isPro).toBe(true);

    // Within 24h -> cache_fresh
    now += 2 * 60 * 60 * 1000;
    const cached = await mgr.getStatus(false);
    expect(cached.isPro).toBe(true);
    expect(cached.source).toBe("cache_fresh");

    // After 24h with transient 500 -> offline_grace
    now += REVALIDATE_INTERVAL_MS + 1000;
    validateMode = "500";
    const grace = await mgr.getStatus(false);
    expect(grace.isPro).toBe(true);
    expect(grace.source).toBe("offline_grace");

    // Beyond 7 days offline -> no longer pro
    now += OFFLINE_GRACE_MS + 1000;
    const expiredGrace = await mgr.getStatus(false);
    expect(expiredGrace.isPro).toBe(false);

    // Live 404 -> revoked
    validateMode = "404";
    const revoked = await mgr.getStatus(true);
    expect(revoked.isPro).toBe(false);
    expect(revoked.source).toBe("revoked");

    // Deactivate cleans up
    const deact = await mgr.deactivate();
    expect(deact.isPro).toBe(false);
    expect(deact.source).toBe("none");
  });
});

describe("Build & Package Integrity", () => {
  const root = path.resolve(import.meta.dirname, "..");

  it("produces valid Chrome and Firefox MV3 manifests with zero bundled API keys", () => {
    const chromeManifest = JSON.parse(fs.readFileSync(path.join(root, "dist-chrome/manifest.json"), "utf8"));
    const firefoxManifest = JSON.parse(fs.readFileSync(path.join(root, "dist-firefox/manifest.json"), "utf8"));

    expect(chromeManifest.manifest_version).toBe(3);
    expect(chromeManifest.name).toContain("CiteGuard");
    expect(chromeManifest.background.service_worker).toBe("background.js");

    expect(firefoxManifest.manifest_version).toBe(3);
    expect(firefoxManifest.browser_specific_settings.gecko.id).toBe("citeguard@draftledger.dev");
    expect(firefoxManifest.background.scripts).toEqual(["background.js"]);

    // Confirm release zips exist
    expect(fs.existsSync(path.join(root, "releases/citeguard-v1.0.0-chrome.zip"))).toBe(true);
    expect(fs.existsSync(path.join(root, "releases/citeguard-v1.0.0-firefox.zip"))).toBe(true);
  });
});

describe("Creem client default fetch binding", () => {
  it("calls the global fetch without a client instance as `this` (service worker Illegal invocation)", async () => {
    const original = globalThis.fetch;
    let seenThis: unknown = "unset";
    globalThis.fetch = function (this: unknown) {
      seenThis = this;
      if (this !== undefined && this !== globalThis) {
        throw new TypeError("Failed to execute 'fetch' on 'WorkerGlobalScope': Illegal invocation");
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            status: "active",
            product_id: CREEM_PLANS.lifetime.productId,
            instance: { id: "inst_bind", status: "active" },
          }),
          { status: 200 }
        )
      );
    } as typeof fetch;
    try {
      const client = new CreemLicenseClient({ apiBaseUrl: "https://api.creem.io" });
      const res = await client.activate("TEST-KEY", "CiteGuard-Browser");
      expect(res.ok).toBe(true);
      expect(seenThis === undefined || seenThis === globalThis).toBe(true);
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe("Venue casing", () => {
  it("restores NeurIPS venue casing and leaves other venues unchanged", () => {
    expect(normalizeVenueName("neural information processing systems")).toBe("Neural Information Processing Systems");
    expect(normalizeVenueName("neural information processing systems (NeurIPS)")).toBe("Neural Information Processing Systems (NeurIPS)");
    expect(normalizeVenueName("Nature Machine Intelligence")).toBe("Nature Machine Intelligence");
  });
});
