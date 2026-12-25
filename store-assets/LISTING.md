# CiteGuard — Store Listing Package (Chrome Web Store / Firefox AMO / Edge Add-ons)

## Extension Name
**CiteGuard — BibTeX Auditor & Retraction Checker**

## Short Description (≤ 132 chars)
100% local BibTeX auditor: detect retracted papers, AI-hallucinated DOIs, and arXiv preprints with published peer-reviewed versions.

## Category
Productivity / Developer Tools / Research & Education

## Full Description
**CiteGuard** is a 100% browser-local Manifest V3 extension built for PhD students, academic researchers, and IEEE/ACM/Springer/Elsevier/Overleaf authors.

Stop citing retracted papers, broken or AI-hallucinated DOIs, and stale arXiv preprints that were already published in peer-reviewed venues.

### What CiteGuard Does (100% Locally in Your Browser)
- **One-Click BibTeX Extraction & Hygiene Normalization**: Extract clean BibTeX directly from Google Scholar, arXiv (`arxiv.org/abs/*`), IEEE Xplore, PubMed, and Overleaf. Automatically braces acronyms (`{LLM}`, `{IEEE}`, `{GPU}`, `{3D}`), fixes author separators, flags missing required fields, and disambiguates duplicate keys.
- **Live Retraction Detection**: Cross-checks every DOI against **Crossref** (`update-to` / `updated-by`) and **OpenAlex** (`is_retracted`) in real time so you never cite a retracted or withdrawn paper.
- **AI-Hallucinated DOI & Metadata Mismatch Catcher**: Flags non-existent 404 DOIs and DOIs whose title, year, or first author do not match the paper you think you are citing.
- **1-Click arXiv Preprint → Published Version Upgrade**: Detects when an `arXiv` preprint has been formally published in a peer-reviewed journal or conference and upgrades the BibTeX entry in one click.

### Free vs. CiteGuard Pro
- **Free ($0 forever)**: Single-paper BibTeX extraction + live DOI/retraction audit (up to 10/day) + clean BibTeX copy. No account required.
- **CiteGuard Pro ($15 one-time lifetime or $29/year via Creem License Key)**:
  - Unlimited full-page & batch `.bib` file audits (Google Scholar, arXiv, IEEE Xplore, Overleaf)
  - 1-click batch arXiv-to-published auto-upgrade across your entire bibliography
  - Custom format export: **BibTeX, CSV, JSON, APA, IEEE, RIS** audit reports
  - 7-day offline grace period once activated

### Privacy First — Zero Backend Servers
CiteGuard has **no backend server**, **no analytics**, and **no telemetry**. All parsing runs locally in your browser; live lookups go directly from your browser to the public Crossref and OpenAlex APIs.

---

## Permission Justifications (Chrome Web Store / Firefox AMO Review)
- `storage`: Stores local audit history, daily free audit counter, and (if activated) the user's Creem license activation cache in `chrome.storage.local`.
- `activeTab`: Reads citation metadata (`<meta name="citation_*">` and paper cards) on the currently active scholarly page only when the user opens CiteGuard or clicks the floating badge.
- `host_permissions`:
  - `https://api.crossref.org/*`: Live DOI verification, metadata cross-checking, and retraction notice lookup.
  - `https://api.openalex.org/*`: Live `is_retracted` verification and published-venue discovery for arXiv preprints.
  - `https://export.arxiv.org/*`: arXiv preprint metadata lookup.
  - `https://api.creem.io/*`: Optional public client license key activation/validation (`/v1/client/licenses/*`) only when a user enters a CiteGuard Pro license key.

---

## Privacy Policy
CiteGuard does not collect, store, sell, or transmit any personal data, browsing history, or unpublished manuscripts to any developer-controlled server.
- All BibTeX parsing, hygiene fixes, and export generation run 100% locally in your browser.
- When you trigger a live audit, only the DOI or paper title of the citation you choose to audit is queried directly against the public Crossref (`api.crossref.org`) and OpenAlex (`api.openalex.org`) scholarly APIs.
- If you activate CiteGuard Pro with a Creem License Key, only the license key and a generic browser instance label (`CiteGuard-Browser`) are sent to `https://api.creem.io/v1/client/licenses/*`.
- Local audit history is saved solely in your browser's `chrome.storage.local` and can be cleared in one click at any time.
- Contact: `citeguard@draftledger.dev`

---

## Visual Assets Included
- Icon (512×512 PNG + 16/32/48/128 PNGs + source SVG): `public/icons/icon-512.png`
- Promo Screenshot 1 (1280×800): `store-assets/01-hero.png`
- Promo Screenshot 2 (1280×800): `store-assets/02-retraction-audit.png`
- Promo Screenshot 3 (1280×800): `store-assets/03-arxiv-upgrade.png`
- Promo Screenshot 4 (1280×800): `store-assets/04-free-vs-pro.png`
