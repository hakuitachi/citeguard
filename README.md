# CiteGuard — BibTeX One-Click Auditor & Retraction Checker

[![Free Web Auditor](https://img.shields.io/badge/Try%20Online-Free%20BibTeX%20Auditor-0f766e?style=flat-square)](https://citeflow-web-hub.vercel.app/tools/bibtex-retraction-auditor)
[![arXiv Upgrader](https://img.shields.io/badge/Try%20Online-Batch%20arXiv%20Upgrader-1d4ed8?style=flat-square)](https://citeflow-web-hub.vercel.app/tools/arxiv-bibtex-upgrader)
[![License: MIT](https://img.shields.io/badge/License-MIT-slate?style=flat-square)](LICENSE)

![CiteGuard Live Retraction & DOI Audit Demo](assets/demo.gif)

**CiteGuard** is a 100% browser-local Manifest V3 browser extension for **Chrome**, **Firefox**, and **Microsoft Edge** that audits BibTeX citations in one click against live **Crossref** and **OpenAlex** scholarly registries.

> **Try it instantly in your browser (no install, no login):** [BibTeX & DOI Retraction Auditor](https://citeflow-web-hub.vercel.app/tools/bibtex-retraction-auditor) · [Batch arXiv → Published BibTeX Upgrader](https://citeflow-web-hub.vercel.app/tools/arxiv-bibtex-upgrader) · [All CiteFlow Tools](https://citeflow-web-hub.vercel.app)

## Key Features
- **One-Click Extraction & Hygiene**: Extract and normalize BibTeX directly on Google Scholar, arXiv, IEEE Xplore, PubMed, and Overleaf. Automatically protects acronyms (`{LLM}`, `{IEEE}`, `{GPU}`, `{3D}`), normalizes author lists, disambiguates duplicate keys, and flags missing required fields.
- **Live Retraction Checker**: Flags retracted or withdrawn papers using Crossref `update-to`/`updated-by` notices and OpenAlex `is_retracted`.
- **AI-Hallucinated DOI & Mismatch Catcher**: Detects 404 non-existent DOIs and DOIs whose title, year, or author do not match the BibTeX entry.
- **1-Click arXiv → Published Upgrade**: Automatically finds peer-reviewed journal/conference publications for `arXiv` preprints and upgrades your BibTeX in one click.
- **100% Browser-Local Privacy**: Zero backend servers, zero telemetry, zero bundled API keys.

![CiteGuard Hero](store-assets/01-hero.png)

## Free vs. Pro
| Feature | Free ($0) | CiteGuard Pro ($15 Lifetime / $29/yr) |
| --- | :---: | :---: |
| Single-paper BibTeX extraction & copy | ✓ | ✓ |
| Live DOI & retraction audit | Up to 10/day | **Unlimited** |
| Full-page Scholar / Overleaf & batch `.bib` audit | — | ✓ |
| 1-click batch arXiv → Published upgrade | — | ✓ |
| Custom format export (CSV, JSON, APA, IEEE, RIS) | — | ✓ |
| Creem License Key (7-day offline grace) | — | ✓ |

Buy CiteGuard Pro: [Lifetime $15](https://www.creem.io/payment/prod_iJaDsaIoPeL5HyQDk4lAn) · [Annual $29/yr](https://www.creem.io/payment/prod_7RXT66QqYScRTTo9SjhvPE)

## Install from Release
Download the latest prebuilt extension archive from [GitHub Releases](https://github.com/hakuitachi/citeguard/releases):
- **Chrome / Edge**: [citeguard-v1.0.3-chrome.zip](https://github.com/hakuitachi/citeguard/releases/download/v1.0.3/citeguard-v1.0.3-chrome.zip) → unzip and load via `chrome://extensions` (Developer Mode → Load unpacked).
- **Firefox**: [citeguard-v1.0.3-firefox.zip](https://github.com/hakuitachi/citeguard/releases/download/v1.0.3/citeguard-v1.0.3-firefox.zip) → load via `about:debugging#/runtime/this-firefox`.

## Development & Build
```bash
npm install
npm run typecheck
npm test
npm run build
npm run package:zips
```

## License
MIT License — see [LICENSE](LICENSE).
