# Public, machine-readable requirement sources for the onplan catalog

Researched 2026-12-22. Question: "are we missing something? are there public repos for this?"

Already covered elsewhere in /home/user/research (not repeated here): OWASP ASVS 5.0, MASVS, Cheat Sheets, NIST 800-63B-4, GDPR, CCPA, Apple and Google store rules, CAN-SPAM, Gmail sender rules, COPPA, WCAG 2.2, ISO 25010, 12-factor, SRE book and workbook, Stripe, PCI SAQ A, OAuth RFCs, Google AIPs, OpenTelemetry, NN/g, GOV.UK, USWDS.

How each source was checked:
- "VERIFIED (file)": downloaded the file into its own empty temp dir and parsed it with `python3 -I`; counts and ids come from that parse.
- "VERIFIED (page)": read the live page with a fetch tool; wording is a paraphrase.
- "NOT VERIFIED": could not reach it. The reason is given.

Network limits in this session: github.com HTML, the GitHub REST API (bad token, and the API is blocked for unlisted repos), opencre.org via curl, www.w3.org via curl, and docs.aws.amazon.com via curl were all refused. raw.githubusercontent.com worked. The WebFetch tool could reach opencre.org, w3.org, AWS docs and learn.microsoft.com. **Because the GitHub API was out, "last commit" dates for repos were not checked.** Where a file carries its own date, that date is given instead.

---

## Summary table

| id | what | format | license | own date / version | importable? | worth importing? |
|---|---|---|---|---|---|---|
| OPENCRE | OWASP OpenCRE: hub that links standards to common requirement ids | REST JSON + OpenAPI; CSV export via `cre.py --export` | CC0 (repo LICENSE) | live; ASVS mapped at **v4.0.3** | yes | **yes**, as a crosswalk / citation layer |
| ASVS-MAP | ASVS v4.0.3 → v5.0.0 mapping (bridge for OPENCRE) | YAML, 559 lines | CC BY-SA (ASVS) | 5.0.0 | yes | **yes** (needed to use OPENCRE with our ASVS5 ids) |
| OSCAL-80053 | NIST SP 800-53 Rev 5.2.0 catalog + LOW baseline (usnistgov/oscal-content) | OSCAL JSON (10.4 MB) | US public domain + CC0 | 5.2.0, last-modified 2026-10-22 | yes | **yes**, for ~45 citable app-level control ids |
| WCAG-JSON | Official WCAG 2.2 JSON | JSON (principles → guidelines → successcriteria → techniques) | W3C | built from w3c/wcag | yes (WebFetch only; curl to w3.org refused) | **yes**: replace hand-typed WCAG rows |
| ACT-MAP | W3C ACT rules → WCAG mapping (w3c/wcag-act-rules) | JSON, 94 rules (87 live) | W3C | main | yes | yes, as test hooks for screen slots |
| AXE | axe-core rule list (dequelabs/axe-core doc/rule-descriptions.md) | markdown table | MPL-2.0 | axe 4.14 | yes (parse table) | yes, for the "best practice" a11y rules WCAG lacks |
| LIGHTHOUSE | Lighthouse default config (GoogleChrome/lighthouse core/config/default-config.js) | JS, regex-parseable | Apache-2.0 | 13.9.1 | yes | **yes**: SEO, trust/safety, agentic-browsing audit ids |
| SECHEADERS | OWASP Secure Headers Project ci/headers_add.json + headers_remove.json | JSON | CC BY-SA (OWASP) | last_update_utc 2026-11-23 | yes | yes, as default header values |
| MERCARI-PRC | Mercari production readiness checklist | markdown tables, generated ("DO NOT EDIT") | MIT | repo date not checked | yes (tables) | yes, for ops/data items + readiness levels |
| MSVC-PRC | kgoralski microservice production readiness checklist | markdown checkboxes | Apache-2.0 | not checked | partly | some items |
| SRE-LAUNCH | Google SRE book App. E launch checklist + ch. 27 launch questions | web page | book license (read-only) | c. 2005 checklist, abridged | no | yes, a few items |
| FEC | Front-End Checklist (thedaviddias) | markdown, 386 rules, each with a rule page; hosted MCP server | MIT | not checked | yes (README) | **yes** for SEO, privacy, images, i18n, testing |
| API-SEC | shieldfy API-Security-Checklist | markdown checkboxes | MIT (per repo) | not checked | yes | a few items (GraphQL, XML, fingerprint headers) |
| OSPS | OpenSSF OSPS Baseline (ossf/security-baseline) | YAML (Gemara layer 2), 40 controls in 8 families | Apache-2.0 | main | **yes** | yes, for repo / release / disclosure slots |
| LLM-TOP10 | OWASP GenAI LLM Top 10 **2026** (GenAI-Security-Project/GenAI-LLM-Top10) | markdown, one file per risk; CITATION.cff | CC BY-SA 4.0 | published 2026-08-04 | yes (headings) | **yes: biggest gap found** |
| MASWE | OWASP Mobile App Security Weakness Enumeration | markdown | CC BY-SA 4.0 | main | yes | optional; sits between MASVS and MASTG |
| AWS-WA | AWS Well-Architected question ids (REL 1-13 etc.) | HTML docs only; WA Tool API needs an AWS account | AWS docs | latest not dated on page | no (no open data file found) | cite ids only |
| AZURE-WAF | Azure Well-Architected checklists (RE:01-RE:10 …) | HTML | MS docs | reliability checklist updated 2026-05-29 | no | cite a few ids |
| WITHALL | Withall, *Software Requirement Patterns* (2007), 8 domains / ~37 patterns | book TOC (sample PDF) | copyrighted | 2007 | no | **yes as design input** (entity kinds) |
| EARS | Easy Approach to Requirements Syntax (Mavin et al., RE'09) | 6 sentence templates | n/a | 2009 | n/a | yes, as the wording rule for slot text |
| IEEE830-29148 | SRS outline (IEEE 830 → ISO/IEC/IEEE 29148:2018) | outline | paywalled standard | 2018 | no | a few section ideas |
| ARC42 | arc42 template, 12 sections | asciidoc/markdown | CC BY-SA 4.0 | live | template only (repo raw paths 404) | a few sections |
| C4 | C4 model levels | web | CC BY 4.0 (site) | live | n/a | as an export view, not slots |
| PURE | PURE dataset, 79 public SRS documents, 34,268 sentences | zip (originals) + XML subset | CC BY 4.0 | Zenodo v1.0 2018-09-12 (newer version exists) | yes | low: no labels |
| PROMISE-NFR | tera-PROMISE NFR + PROMISE_exp (labelled NFR sentences) | CSV/ARFF in research repos | research use | 2005 / 2017 | yes | low: categories only |
| DPV | W3C DPV 2.3 + DPV-PD (personal data) + purposes | Turtle / JSON-LD / RDF/XML | W3C Document License | 2.3 | **yes** | **yes**: field PII category + purpose enums |
| SCHEMAORG | schema.org vocabulary | Turtle (data/schema.ttl, 759 KB) | Apache-2.0 | 30.1 (2026-09-16) | **yes** | **yes**: entity field defaults + status enums |
| WEB-FEATURES | web-platform-dx/web-features (Baseline) | npm package / YAML | Apache-2.0 | main | yes | yes, for a "supported browsers" slot |
| RFC9116 | security.txt | RFC | IETF | 2022 | n/a | yes, one slot |
| EU-AIACT-50 | EU AI Act Art. 50 transparency | law + Commission FAQ | EU | applies 2026-08-02 | n/a | **yes** if plan has AI features |
| EU-DSA-16 | EU Digital Services Act Art. 16 notice and action | law | EU | in force | n/a | yes if plan hosts user content |
| SAAS-CK | slashdotdash/saas-startup-checklist, zlwaterfield/maker-saas-guide | markdown | various | old | no | **no** (thin, dated) |
| GRUNTWORK | Gruntwork production readiness checklist | web page only (gruntwork.io/devops-checklist) | proprietary | — | no repo found | no (AWS-infra specific) |
| MOBILE-RC | "mobile app release checklist" repos | blog posts and one-off repo docs only | — | — | none credible found | no |
| SAMM | OWASP SAMM | process maturity model | CC BY-SA | — | — | no (process, not product slots) |

---

## 1. OPENCRE: OWASP OpenCRE (Common Requirement Enumeration)

- URL: https://opencre.org ; API spec https://raw.githubusercontent.com/OWASP/OpenCRE/main/docs/api/openapi.yaml ; repo OWASP/OpenCRE (README read via raw).
- Format: REST JSON. Endpoints confirmed in the OpenAPI file: `/rest/v1/root_cres`, `/rest/v1/id/{creid}`, `/rest/v1/name/{crename}`, `/rest/v1/standard/{name}?page=N`, `/rest/v1/{ntype}/{name}/sectionid/{sectionID}`, `/rest/v1/text_search`, `/rest/v1/all_cres`, `/rest/v1/standards`, `/rest/v1/map_analysis`, `/rest/v1/cre_csv` (template). Bulk export: `python cre.py --export --csv out.csv`. There is also a local stdio MCP server (docs/api/mcp.md).
- License: CC0 1.0 (repo LICENSE file).
- VERIFIED (page) through WebFetch of the live API:
  - `/root_cres` returns 5 roots: 546-564 Cross-cutting concerns; 616-305 Development processes for security; 567-755 Governance processes for security; 862-452 Operating processes for security; **636-660 Technical application security controls**.
  - 636-660 contains 12 children: 633-428 Authentication; 233-748 Configuration hardening; 503-455 Input and output protection; 842-876 Logging and error handling; 854-643 Robust business logic; 278-646 Secure communication; 126-668 Secure data storage; 708-355 Secure implemented architecture; 586-842 Secure user management; 177-260 Session management; 724-770 Technical application access control; **663-200 Technical AI security controls**.
  - `/standards` lists 25 linked standards: OWASP AI Exchange, CWE, OWASP Top10 for ML, OWASP Top 10 2021, ENISA, CAPEC, MITRE ATLAS, NIST 800-63, OWASP Cheat Sheets, WSTG, Secure Headers, Proactive Controls, OWASP Top10 for LLM, NIST SSDF, NIST AI 100-2, ISO 27001, BIML, **NIST 800-53 v5**, ASVS, ETSI, Cloud Controls Matrix, PCI DSS, DSOMM, SAMM, OpenCRE.
  - **ASVS links are to v4.0.3** (hyperlinks point at `OWASP/ASVS/blob/v4.0.3/...`, ids like V1.1.1), 14 pages. Our catalog uses ASVS 5.0 ids.
- Can we cite CRE ids? **Yes, as a secondary id.** Each security/privacy slot can carry `cre: ["633-428", ...]`. One lookup then returns the matching ISO 27001, 800-53, PCI DSS, CWE and cheat sheet sections for free. To get there from ASVS5 ids, use **ASVS-MAP**: `5.0/mappings/mapping_v4.0.3_to_v5.0.0.yml` in OWASP/ASVS (VERIFIED (file), 559 lines). Entries look like `v4.0.3-1.1.5: tag-v5.0.0: MOVED TO v5.0.0-13.1.1`, `DELETED, NOT IN SCOPE`, or `DELETED, MERGED TO …`. Reverse it to go ASVS5 → 4.0.3 → CRE.
- What it adds beyond our list (child CREs we have no slot for):
  - 854-643 Robust business logic → 552-588 **Detect and prevent unusual activity**; 356-282 **Minimize sensitive data scattering and retention**; 601-182 **Parallel execution robustness** (race conditions on business actions); 447-083 Privacy-preserving personal data logic. Linked to ISO 27001 8.11 Data masking, 8.12 Data leakage prevention.
  - 586-842 Secure user management → 235-658 **Notify user about credential change**; 808-425 **Notify users about anomalies in their usage patterns**; 138-448 Inform users for authentication renewal; 065-183 Disallow default credentials; 813-610 Do not use static secrets.
  - 842-876 Logging and error handling → 843-841 Log discretely; 148-420 Log integrity; 402-706 Log relevant; 141-555 Fail securely. Links to 800-53 AU-1, AU-4, AU-5 (response to logging failure), AU-6, AU-7, AU-11, AU-12, AU-16, SI-11.
  - 663-200 Technical AI security controls → 382-481 Secure AI inference; 041-173 AI engineering controls; 436-325 AI impact reduction controls; 582-035 Conventional AI security controls on AI assets; 637-021 Watermarking AI models.

## 2. OSCAL-80053: NIST SP 800-53 Rev 5 in OSCAL

- URL: https://raw.githubusercontent.com/usnistgov/oscal-content/main/nist.gov/SP800-53/rev5/json/NIST_SP-800-53_rev5_catalog.json (and `..._LOW-baseline_profile.json`).
- VERIFIED (file). Metadata: "Electronic (OSCAL) Version of NIST SP 800-53 Rev 5.2.0 Controls and SP 800-53A Rev 5.2.0 Assessment Procedures", version 5.2.0, last-modified 2026-10-22. License: public domain in the US, plus a CC0 waiver worldwide.
- Families, counting controls and enhancements: AC 147, AT 17, AU 69, CA 32, CM 66, CP 56, IA 74, IR 42, MA 30, MP 30, PE 59, PL 17, PM 37, PS 18, **PT 21**, RA 26, SA 147, SC 162, SI 119, SR 27.
- JSON ids are lowercase (`ac-2`, `ac-2.3`). The display label is zero-padded (`AC-02`, `AC-02(03)`). The statement prose holds `{{ insert: param, … }}` placeholders. **Those placeholders map well onto "required slot values"**: the control fixes the rule, the plan fills in the parameter. Examples: AC-07 *number* of failed logins and lockout *action*; AU-11 retention *period*; AC-12 session-end *condition*.
- Controls worth citing (paraphrased; LOW = in the LOW baseline):

| control | title | slot it feeds | LOW? | what it adds beyond ASVS/NIST63B |
|---|---|---|---|---|
| AC-02 | Account Management | role, admin | LOW | Define account *types* allowed and prohibited, who approves them, and when they are disabled or removed |
| AC-02(03) | Disable Accounts | role/admin | – | Disable accounts that are expired, orphaned, in breach of policy or **inactive for N days** |
| AC-02(05) | Inactivity Logout | session | – | Users log out on a defined condition |
| AC-03 | Access Enforcement | action | LOW | Enforce approved authorizations (overlaps ASVS V8) |
| AC-05 | Separation of Duties | role | – | Name the duties no single role may combine (e.g. create payee + approve payment) |
| AC-06 | Least Privilege | role | – | Least privilege for users and processes |
| AC-07 | Unsuccessful Logon Attempts | auth | LOW | Parameters: N attempts per time window → action |
| AC-10 | Concurrent Session Control | session | – | **Cap on concurrent sessions per account/type**: new slot value |
| AC-12 | Session Termination | session | – | Auto-terminate after a defined condition |
| AC-14 | Permitted Actions Without Identification or Authentication | **action** | LOW | **Every action lists whether it runs unauthenticated, with a reason**: a strong cross-link rule |
| AC-16 | Security and Privacy Attributes | field | – | Attach classification labels to data that travel with it |
| AC-21 | Information Sharing | feature (sharing) | – | User can tell whether a share target is allowed to see the item |
| AU-02 | Event Logging | observability | LOW | Name the event types that must be logged |
| AU-03 | Content of Audit Records | audit log entity | LOW | **Audit record fields: event type, time, where, source, outcome, subject/object identity** |
| AU-05 | Response to Audit Logging Process Failures | observability | LOW | What happens (alert, fail closed) when logging breaks |
| AU-08 | Time Stamps | audit log | LOW | Timestamps in UTC or with offset |
| AU-09 | Protection of Audit Information | audit log | LOW | Logs protected from change and deletion; alert on tampering |
| AU-10 | Non-repudiation | action | – | Mark actions that need proof of who did them (approvals, signatures) |
| AU-11 | Audit Record Retention | audit log | LOW | Retention period parameter |
| CM-02 | Baseline Configuration | hosting | LOW | Documented, version-controlled baseline config |
| CM-07 | Least Functionality | hosting | LOW | Disable unused ports, services, functions |
| CM-08 | System Component Inventory | hosting | LOW | Inventory of components (feeds SBOM) |
| CP-02 | Contingency Plan | reliability | LOW | Plan lists essential functions, recovery objectives and **restoration priority order** |
| CP-04 | Contingency Plan Testing | reliability | LOW | Test the plan on a schedule |
| CP-09 | System Backup | backups | LOW | Back up user data, system data **and documentation**; protect the copies |
| CP-09(01) | Testing for Reliability and Integrity | backups | – | Restore-test backups on a schedule |
| CP-10 | System Recovery and Reconstitution | reliability | LOW | Recover to a known state within a set time |
| IA-02(01) | MFA to Privileged Accounts | admin | LOW | MFA required for admin/privileged roles |
| IA-05(01) | Password-based Authentication | auth | LOW | Breached-password list (same as NIST63B) |
| IA-06 | Authentication Feedback | auth screen | LOW | Obscure secrets while typing (show/hide rules) |
| IA-11 | Re-authentication | action | LOW | Condition list for re-auth |
| IA-12 | Identity Proofing | auth | – | Only when the plan needs verified real identity (KYC) |
| IR-04 / IR-06 / IR-08 | Incident Handling / Reporting / Plan | support, security | LOW | Who handles incidents, the reporting window, a written plan |
| PM-05(01) | Inventory of PII | privacy | – | List of every place PII is processed (= our field-level PII tags rolled up) |
| PM-25 | Minimize PII in Testing, Training, Research | privacy, hosting | – | **No production PII in dev/test/seed data**: new rule |
| PT-02 | Authority to Process PII | privacy | – | Legal basis per processing (GDPR Art 6 equivalent) |
| PT-03 | PII Processing Purposes | privacy, field | – | Purpose per PII use, shown in notice; no use beyond it |
| PT-04 | Consent | privacy | – | Consent captured before collection |
| PT-05 | Privacy Notice | privacy | – | Notice at first interaction and on change, plain language |
| PT-07 | Specific Categories of PII | field | – | Extra handling for special categories |
| RA-05 | Vulnerability Monitoring and Scanning | security | LOW | Scan schedule |
| SA-08 | Security and Privacy Engineering Principles | — | LOW | — |
| SA-09 | External System Services | integration | LOW | **Each third-party service: required controls and who oversees it** |
| SA-22 | Unsupported System Components | hosting | LOW | **Replace end-of-life components**: new slot "EOL policy for runtime/framework/DB versions" |
| SC-05 | Denial-of-service Protection | performance | LOW | Name the DoS event types and the control used |
| SC-07 | Boundary Protection | hosting | LOW | Public components separated from internal ones |
| SC-08 / SC-13 / SC-28 | Transmission / Crypto / At-rest protection | security | – / LOW / – | Overlaps ASVS |
| SI-02 | Flaw Remediation | security | LOW | **Install security patches within N days**: patch SLA parameter |
| SI-04 | System Monitoring | observability | LOW | Monitor for attacks and unauthorized use |
| SI-05 | Security Alerts, Advisories | security | LOW | Subscribe to advisories for the stack |
| SI-07 | Software, Firmware, Information Integrity | hosting | – | Detect unauthorized changes |
| SI-10 / SI-11 | Input Validation / Error Handling | action | – | Overlaps ASVS |
| SI-12 | Information Management and Retention | data entity | LOW | Retention per data type |
| SI-12(01) | Limit PII Elements | field | – | Only the listed PII fields may be processed |
| SI-12(03) | Information Disposal | data entity | – | **How data is destroyed at end of retention** (hard delete, crypto-shred) |
| SI-18 | PII Quality Operations | field, privacy | – | **Check accuracy and correct/delete stale PII** (GDPR rectification analogue) |
| SR-03 | Supply Chain Controls | hosting | LOW | Supply chain process |

## 3. WCAG-JSON and ACT-MAP: W3C machine-readable accessibility

- **WCAG 2.2 JSON: https://www.w3.org/WAI/WCAG22/wcag.json**. VERIFIED (page) via WebFetch; curl to w3.org was refused. It is generated by the w3c/wcag build: package.json script `publish-w3c` runs with `WCAG_VERSION=22 WCAG_JSON=1`. **There is no checked-in `guidelines/wcag.json` in the repo** (404). Structure: `principles[] → guidelines[] → successcriteria[]`. Each criterion has `id` (slug, e.g. `non-text-content`), `num` ("1.1.1"), `alt_id`, `content` (HTML), `handle`, `title`, `versions` (["2.0","2.1","2.2"]), `level` (A/AA/AAA), `details`, `techniques {sufficient, advisory, failure}` with technique ids (G94, C18, F30…). License: W3C. Action: import it to replace the hand-made WCAG rows. The `techniques.failure` ids (F-numbers) make good "check" hooks.
- Community mirror: tenon-io/wcag-as-json `wcag.json` (VERIFIED (file), 144 KB, list of principles with `ref_id`, URLs to WCAG22). Use only as a fallback.
- **ACT rules mapping: https://raw.githubusercontent.com/w3c/wcag-act-rules/main/wcag-mapping.json**. VERIFIED (file). `{"act-rules": [...]}`, 94 rules, 87 not deprecated. Each has `title`, `permalink`, `successCriteria` (slugs), `wcagTechniques`, `deprecated`, `proposed`, and `frontmatter.id` (e.g. `5f99a7`). Most-mapped criteria: name-role-value 15, info-and-relationships 13, non-text-content 8, link-purpose-link-only 5. Use: each WCAG criterion attached to a screen slot can point to ACT rule ids, which are the automatable tests.

## 4. OWASP extras

- ASVS JSON: already used. New here: the 4.0.3 → 5.0.0 mapping (see §1).
- **MASWE** (OWASP/maswe, CC BY-SA 4.0). The weakness list between MASVS controls and MASTG tests: MASVS → MASWE → MASTG. Optional: only adds value if onplan generates mobile test plans. The individual MASWE ids were not enumerated here (no directory listing without the GitHub API).
- MASTG (OWASP/mastg) now tests MASWE weaknesses, not a flat checklist. Our MASVS rows already cover the slots.
- **SECHEADERS**: OWASP Secure Headers Project. VERIFIED (file): `https://raw.githubusercontent.com/OWASP/www-project-secure-headers/master/ci/headers_add.json`, `last_update_utc` 2026-11-23. Recommended values for: Cache-Control `no-store, max-age=0`; Clear-Site-Data `"cache","cookies","storage"` (on logout); a CSP with `default-src 'self'; form-action 'self'; base-uri 'self'; object-src 'none'; frame-ancestors …`; COEP `require-corp`; COOP `same-origin`; CORP `same-origin`; a Permissions-Policy that turns off every feature; Referrer-Policy `no-referrer`; HSTS `max-age=63072000; includeSubDomains`; X-Content-Type-Options `nosniff`; X-DNS-Prefetch-Control `off`; X-Frame-Options `deny`; X-Permitted-Cross-Domain-Policies `none`. `headers_remove.json` lists **88 fingerprinting headers to strip** (Server, X-Powered-By, X-AspNet-Version, SourceMap, …). Adds: machine defaults for a "security headers" slot, **Clear-Site-Data on sign-out**, and a strip list.
- SAMM: maturity model for the team's process. It does not produce product slots. Skip.
- **LLM-TOP10 (biggest gap)**. OWASP GenAI LLM Top 10 **2026**, published 2026-08-04. Repo GenAI-Security-Project/GenAI-LLM-Top10, `2026/final/LLM0x_*.md`, CC BY-SA 4.0. The old repo OWASP/www-project-top-10-for-large-language-model-applications now points here and calls 2025 the archived release. VERIFIED (file) for the list and mitigation headings:
  - LLM01:2026 Prompt Injection; LLM02 Sensitive Information Disclosure; LLM03 Excessive Agency; LLM04 Supply Chain; LLM05 Data and Model Poisoning; LLM06 Unbounded Consumption; LLM07 Misinformation; LLM08 Hidden Context Exposure; LLM09 Vector and Embedding Weaknesses; LLM10 Improper Output Handling.
  - Our research has essentially nothing on this (one passing mention). Any planned app with an AI feature needs the slots in §10 ("AI feature" node type).

## 5. PURE and PROMISE-NFR (research datasets)

- **PURE**: https://zenodo.org/records/1414117. VERIFIED (page). 79 public natural-language requirements documents, 34,268 sentences. requirements.zip (33.6 MB) plus requirements-xml.zip (a subset ported to a common XML). CC BY 4.0. v1.0 published 2018-09-12; the page says a newer version exists. **No category labels.** Use: a corpus to test onplan's gap finder ("would our catalog flag what these SRSs specify?"), not a slot source.
- **PROMISE NFR** (tera-PROMISE, Sayyad Shirabad & Menzies 2005; label table VERIFIED (file) in quality-attributes/datasets README): 625 requirements from 15 projects. Functional 255; Availability 21; Fault Tolerance 10; **Legal 13**; **Look & Feel 38**; Maintainability 17; **Operational 62**; Performance 54; Portability 1; Scalability 21; Security 66; Usability 67. **PROMISE_exp** (Lima et al. 2017; AleksandarMitrevski/se-requirements-classification) has 969 requirements (444 F / 525 NFR) in the same 12 classes. Portability went from 1 to 12.
- Do they suggest a category we lack? The categories are Volere-derived. Two are thin in our catalog:
  - **Operational** (the biggest NFR class): the environment the product runs in and with. Supported browsers/OS/devices, coexistence with existing systems, operator tasks. → candidate app-wide slot "operating environment / supported platforms" (see WEB-FEATURES).
  - **Look & Feel**: brand, visual style, tone. Our screen slots cover a11y, not brand. → candidate "brand & visual style" slot (design tokens, tone of voice). It also matches FEC "design tokens".
  - Legal is covered by privacy/legal. Scalability is partly covered (ISO 25010 capacity).

## 6. Production readiness and launch checklists

### MERCARI-PRC: https://github.com/mercari/production-readiness-checklist
- Files read: README, docs/references/design-checklist.md, pre-production-checklist.md (generated, "DO NOT EDIT"), production-readiness-level.md. MIT (© 2020 Mercari). Repo last-commit date not checked (API blocked).
- Structure: two phases, Design and Pre-production. Items are gated by **Production Readiness Level**, chosen by SLO: A > 99.9% (critical, or handles PII), B 99–99.9% (standard), C 95–99% (experimental). Categories: General, Security, Sustainability (design); Maintainability, Observability, Reliability, Security, "Accessibility" (meaning discoverability/docs), Data Storage, plus per-DB (Cloud SQL, Spanner).
- Items not covered by our sources:
  1. **Readiness level picked from SLO, which switches items on.** Our catalog could add `app.tier = A|B|C` driving which slots are required.
  2. Exclusive data ownership: only this service touches its data store (design).
  3. Deploy order: deploys need no strict ordering (design).
  4. Dependency SLA known: the team knows the SLA of each dependency (design). → integration slot `vendor_sla`.
  5. No `latest`/`master` image tags (pinned artifacts).
  6. Automated rollback; gradual deploy (A).
  7. Warning alerts go to chat/tickets, critical alerts go to paging; on-call rotation and **on-call playbooks**.
  8. Logs carry a request ID annotation; logs are JSON to stdout.
  9. Profiling enabled (B+).
  10. Graceful shutdown, preStop hook, liveness **and** readiness probes (separate endpoints).
  11. Network timeout set on every outbound call; smart retries (A).
  12. Capacity: load test done, *or* traffic is capped at a gateway.
  13. Data: **minimal operator privileges, and operator access is auditable**; restore tested; **fast recovery < 2 h, practised every 6 months** (A); **PITR < 2 h** (A).
  14. DB: maintenance window in core hours; automatic storage increase; replication-lag alert > 300 s; CPU < 50% at peak with an alert at 80%; app DB user is not root; reads keep working when the primary is down (A).
  15. Service catalog entry: description, owner contact, source repo, user docs, SLO on the dashboard.

### MSVC-PRC: https://github.com/kgoralski/microservice-production-readiness-checklist (Apache-2.0)
- Adds beyond the above: RFC/design review published before building; "one-hop rule"; C4 diagrams and a service catalog (Backstage); **openapi.yaml in repo root**; contract tests (Pact); **uptime, domain-expiry and SSL-expiry monitoring**; **public status page**; latency measured as percentiles (p99 known); staging environment; rolling strategy; **DNS cache TTL**; **dead-letter queues / bad-message tolerance**; **feature flags**; locked dependency versions with committed lockfile; ≥ 2 replicas; **license compliance check of dependencies**; PII not logged without a reason (ask the DPO); **cost: resource tags, a weekly/monthly cost dashboard, a rightsizing plan**.

### SRE-LAUNCH: Google SRE book, Appendix E and chapter 27
- https://sre.google/sre-book/launch-checklist/ and https://sre.google/sre-book/reliable-product-launches/ (VERIFIED (page)).
- Adds: **launch tied to a press release/ad, so expect a launch spike**; traffic estimate 6 months out; "impact on other services"; **N+2 redundancy**; DNS/new domain names; "monitoring the monitoring"; **financially important alerts and logs**; "don't email yourself alerts from the server you're alerting on"; **spam risk**; prelaunch visibility / access control (dark launch, allowlists); **10x growth plan, growth alerts**; **avoid overrunning third-party services** (respect their rate limits); **hard deadlines, avoid Monday/Friday launches**; SOPs. Chapter 27: separate user-facing from background requests; request deadlines; shed load early; **client auto-save/heartbeat → exponential backoff + jitter**; document every manual step; release branches; **launch plan with an owner per step and contingencies**; invite systems / daily signup caps for phased launch; dormant client features switchable server-side.

### FEC: Front-End Checklist, https://github.com/thedaviddias/Front-End-Checklist (MIT)
- README has **386 rules** in 11 categories: HTML, CSS, JavaScript, Performance, Accessibility, SEO, Security, Images, Testing, Privacy, Internationalization. Each rule has a priority (Critical/High/Medium/Low) and a page under frontendchecklist.io/rules/…. A hosted MCP server (mcp.frontendchecklist.io, 11 tools) is advertised. The per-rule source files probably live in the repo but could not be listed without the API.
- Items not in our sources:
  - SEO: **XML sitemap at /sitemap.xml**; **robots.txt**; **canonical URLs**; no conflicting index signals (robots vs meta robots vs canonical); **audit every noindex page**; **custom 404 page**; no multi-hop redirect chains; no broken links; Organization / Product / FAQPage / LocalBusiness / Review / VideoObject JSON-LD; **Open Graph + Twitter Card tags**; unique meta descriptions; **About page, Contact page, physical address** (trust); author bylines; **disclaimers on medical/legal/financial content**.
  - Security: **leaked env vars / API keys in JS bundles**; no stack traces in production errors; CAPTCHA/bot protection on public unauthenticated forms; `rel="noopener noreferrer"` on target=_blank; Permissions-Policy; **link to Terms of Service in every footer**; tokens in httpOnly cookies, not localStorage.
  - Privacy: avoid third-party cookies; **privacy policy linked in the footer**; **user-facing data deletion mechanism**; cookie consent; **Google Consent Mode v2** (listed under Performance).
  - Images: explicit width/height (CLS); srcset; AVIF/WebP; graceful broken-image fallback; CDN.
  - Testing: **performance budgets enforced in CI**; consumer-driven contract tests; **E2E tests for critical journeys**.
  - i18n: text expansion room; ICU plural rules; Intl number/date/currency formatting; RTL `dir`; CSS logical properties; culture-neutral imagery.
  - Other: favicons and web app manifest; **offline fallback page / service worker**; **dark mode (prefers-color-scheme)**; print stylesheet; loading indicators; virtualize long lists; **source maps for production debugging** (kept private); remove console/debug code.

### API-SEC: shieldfy API-Security-Checklist, https://github.com/shieldfy/API-Security-Checklist (MIT)
- Adds beyond ASVS/API Top 10: turn off directory listing; **validate Accept and Content-Type and reject others**; avoid auto-increment ids, use UUIDs; **`/me/...` routes instead of user ids in URLs**; disable XML entity expansion / YAML anchors (billion laughs); **DEBUG off**; **strip fingerprinting headers**; force the response content-type; **GraphQL: introspection off in production, query depth limit, query cost analysis, persisted-query allowlist**; key rotation schedule; secret scanning in CI; code review with no self-approval; IDS/IPS.

### GRUNTWORK, SAAS-CK, MOBILE-RC
- Gruntwork's checklist lives only on its website (www.gruntwork.io/devops-checklist and a blog post). No public repo was found, and it is AWS-infrastructure focused. Not imported.
- SaaS checklists (slashdotdash/saas-startup-checklist, zlwaterfield/maker-saas-guide): thin link lists (domain, hosting, backups, status page, feedback form, analytics, social). The only new items: **status page**, **in-app feedback form**, **social accounts**. Not worth importing.
- Mobile release checklists: only blog posts and one-off project docs (status-im, VA mobile runbook). Nothing credible or machine-readable. Our Apple/Google store research is a better source.

## 7. Requirement pattern catalogs and templates

- **WITHALL**: Stephen Withall, *Software Requirement Patterns* (Microsoft Press, 2007). TOC VERIFIED from Pearson's sample PDF (https://ptgmedia.pearsoncmg.com/images/9780735623989/samplepages/9780735623989.pdf). Eight domains:
  - Fundamental: Inter-System Interface, Inter-System Interaction, Technology, Comply-with-Standard, Refer-to-Requirements, Documentation
  - Information: Data Type, Data Structure, **ID**, **Calculation Formula**, **Data Longevity**, **Data Archiving**
  - Data Entity: **Living Entity, Transaction, Configuration, Chronicle** (+ Information Storage infrastructure)
  - User Function: **Inquiry, Report**, Accessibility (+ UI and Reporting infrastructures)
  - Performance: Response Time, Throughput, **Dynamic Capacity, Static Capacity**, Availability
  - Flexibility: Scalability, **Extendability, Unparochialness, Multiness, Multi-Lingual, Installability**
  - Access Control: User Registration, User Authentication, Specific Authorization, Configurable Authorization, **Approval**
  - Commercial: **Multi-Organization Unit, Fee/Tax**
  - What it adds:
    - (a) **entity kind** as a required slot on every data entity, which drives companions:
      - Living Entity (user, customer): lifecycle states, merge/dedupe, deletion/anonymisation
      - Transaction (order, payment): immutable once posted, corrections by reversal, numbering
      - Configuration (settings, price lists): versioned, effective-dated, audited
      - Chronicle (logs, history, events): append-only, retention, archiving
    - (b) **ID pattern**: the format, generation, uniqueness scope and human-readability of every identifier (order numbers etc.)
    - (c) **Calculation Formula**: any derived number (totals, tax, scores) states its formula, rounding and precision
    - (d) Data Longevity / Archiving per entity
    - (e) **Report and Inquiry** as node types: list/search/report screens need filter, sort, export, pagination, data freshness
    - (f) **Approval** (maker-checker) as a feature pattern
    - (g) **Multiness**: multi-currency, multi-timezone, multi-company, multi-language decided up front
    - (h) **Unparochialness**: no hidden country/locale assumptions (address formats, name order, phone formats)
    - (i) **Dynamic vs Static capacity**: concurrent users vs total records
- **EARS** (Mavin et al., Rolls-Royce, RE'09; verified via Wikipedia). Templates:
  - Ubiquitous: "The <system> shall <response>"
  - Event-driven: "When <trigger>, the <system> shall …"
  - State-driven: "While <state> …"
  - Optional feature: "Where <feature is included> …"
  - Unwanted behaviour: "If <trigger>, then …"
  - Complex: "While … when …"
  - Use: a wording rule for slot values. The program can lint plan text so each behaviour statement matches one template. **Unwanted behaviour (If/Then) per action** is a natural required slot: what happens on each failure.
- **IEEE830-29148**: SRS outline (IEEE 830 superseded by ISO/IEC/IEEE 29148:2011, revised 2018; verified via Wikipedia's outline). Sections our catalog lacks: **User characteristics** (who uses it: skill, frequency, context); **Constraints, assumptions and dependencies** as an explicit list; **Site adaptation requirements**; **Logical database requirements** (types, access frequency, integrity constraints, retention); **Environment characteristics**.
- **ARC42**: 12 sections (VERIFIED (page) docs.arc42.org): Introduction and Goals, Constraints, Context and Scope, Solution Strategy, Building Block View, Runtime View, Deployment View, Crosscutting Concepts, **Architecture Decisions**, Quality Requirements (quality scenarios), **Risks and Technical Debt**, **Glossary**. CC BY-SA 4.0. Raw paths in arc42/arc42-template returned 404, so the template files were not read. Adds: **Glossary** (domain terms defined once, used consistently by every model), **Constraints** (technical/organisational), **Risks** list, **Quality scenarios** (stimulus → response → measure).
- **C4**: levels System Context, Container, Component, Code, plus System Landscape, Dynamic and Deployment diagrams (site CC BY 4.0). Adds no slots. It is a good *view* to generate from the plan tree (System Context = roles + integrations; Container = hosting nodes).

## 8. Data and privacy vocabularies

- **DPV** (W3C DPVCG): repo w3c-cg/dpv (the same README is at w3c/dpv). Files VERIFIED (file): `2.3/pd/pd.ttl`, `2.3/pd/modules/core.ttl`, `2.3/dpv/modules/purposes.ttl`. W3C Document License. Turtle, JSON-LD, RDF/XML. Namespace `https://w3id.org/dpv`, latest 2.3.
  - **Personal data categories (DPV-PD, 231 concepts)**. Top level:
    - External: Behavioural, Citizenship, Demographic, Ethnicity, Identifying, Language, Nationality, Personal Documents, Physical Characteristic, Vehicle
    - Financial: Financial Account, Financial Status, Insurance, Ownership, Transactional
    - Historical; Household
    - Internal: **Authenticating**, Emotion, Knowledge & Beliefs, Mood, Preference
    - Profile
    - Social: Communication, Criminal, Family, Professional, Public Life, Social Network
    - Tracking: Contact, Device Based, Digital Fingerprint, Identifier, **Location**, User agent
    - plus **SpecialCategoryPersonalData**: Biometric, Ethnic Origin, Medical Health, Philosophical/Religious Belief, Political, Race, Sexual, Trade Union
    - and SensitivePersonalData → Vulnerability
  - **Purposes (125 concepts)**. Top level: Account Management; Commercial; Communication Management; Customer Management (care, claims, orders, CRM, solvency monitoring); **Enforce Security** (access control, authentication, misuse prevention and detection, verification); Establish Contractual Agreement; Fulfilment of Obligation (contractual, legal compliance, IP); HR Management; **Marketing** (advertising, direct marketing, PR, social media); Personalisation; Public Benefit; Record Management; R&D; **Service Management** (payment, service provision, registration, monitoring, optimisation); Vendor Management.
  - Use: **enums for field `pii_category` and processing `purpose`**. Every PII field gets a DPV-PD category. Every collection point gets one or more DPV purposes, plus a legal basis (DPV also has legal-basis and rights taxonomies). Then companion rules key off the category: SpecialCategory → explicit consent / DPIA; Authenticating → never logged; Location → permission prompt and purpose string.
- **SCHEMAORG**: schema.org vocabulary, `data/schema.ttl` from schemaorg/schemaorg (VERIFIED (file), 759 KB). Apache-2.0. Version 30.1 released 2026-09-16 (versions.json). Properties per type (pending and superseded terms excluded):
  - Person: givenName, familyName, additionalName, honorificPrefix/Suffix, email, telephone, address, birthDate, jobTitle, worksFor, nationality, knowsLanguage, …
  - Organization: legalName, address/legalAddress, taxID, vatID, leiCode, contactPoint, logo, numberOfEmployees, parentOrganization, hasMerchantReturnPolicy, …
  - Event: startDate, endDate, doorTime, duration, eventStatus, eventAttendanceMode, location, organizer, performer, offers, maximumAttendeeCapacity (+ physical/virtual), remainingAttendeeCapacity, isAccessibleForFree, previousStartDate, …
  - Product: sku, gtin8/12/13/14, mpn, brand, category, color, size, weight, offers, isVariantOf, hasMerchantReturnPolicy, …
  - Offer: price, priceCurrency, availability, availabilityStarts/Ends, validFrom/Through, eligibleRegion, inventoryLevel, shippingDetails, warranty, …
  - Order: orderNumber, orderDate, orderStatus, customer, seller, acceptedOffer, orderedItem, billingAddress, discount, discountCode, paymentMethod, paymentDueDate, confirmationNumber, isGift
  - OrderItem: orderItemNumber, orderQuantity, orderItemStatus, orderDelivery
  - Invoice: accountId, billingPeriod, customer, provider, minimumPaymentDue, totalPaymentDue, paymentDueDate, paymentStatus, referencesOrder, scheduledPaymentDate
  - Reservation: reservationId, reservationStatus, reservationFor, underName, bookingTime, modifiedTime, totalPrice, priceCurrency
  - PostalAddress: streetAddress, extendedAddress, addressLocality, addressRegion, postalCode, addressCountry, postOfficeBoxNumber
  - Base Thing: name, description, identifier, image, url, sameAs
  - **Status enums** (state-machine defaults):
    - OrderStatus: Cancelled, Delivered, InTransit, PaymentDue, PickupAvailable, Problem, Processing, Returned
    - EventStatusType: Scheduled, Cancelled, MovedOnline, Postponed, Rescheduled
    - ReservationStatusType: Pending, Hold, Confirmed, Cancelled
    - PaymentStatusType: Due, PastDue, Complete, Declined, AutomaticallyApplied
    - ItemAvailability: InStock, OutOfStock, PreOrder, BackOrder, SoldOut, Discontinued, …
  - Use: when the plan has an entity named like a schema.org type, propose its fields and status values as defaults for the user to accept or trim. The same mapping powers the SEO JSON-LD slot (FEC, LIGHTHOUSE `structured-data`).

## 9. Other credible sources

- **LIGHTHOUSE**: `core/config/default-config.js` in GoogleChrome/lighthouse, v13.9.1 (VERIFIED (file); parsed 166 weighted audit refs). Category audit ids:
  - best-practices: trust-safety (`is-on-https`, `redirects-http`, **`geolocation-on-start`**, **`notification-on-start`**, `csp-xss`, `has-hsts`, `origin-isolation`, `clickjacking-mitigation`, **`trusted-types-xss`**); UX (**`paste-preventing-inputs`**, `image-aspect-ratio`, `image-size-responsive`); compat (`doctype`, `charset`, **`baseline`**); general (`js-libraries`, `deprecations`, **`third-party-cookies`**, `errors-in-console`, `valid-source-maps`, `inspector-issues`)
  - seo: `is-crawlable`, `document-title`, `meta-description`, `http-status-code`, `link-text`, `crawlable-anchors`, `robots-txt`, `image-alt`, `hreflang`, `canonical`, `structured-data` (manual)
  - **agentic-browsing (new category)**: `agent-accessibility-tree`, **`webmcp-form-coverage`, `webmcp-registered-tools`, `webmcp-schema-validity`**, `cumulative-layout-shift`, **`llms-txt`**, **`ard-schema`**
  - performance: CWV metrics plus insight audits (`cache-insight`, `third-parties-insight`, `font-display-insight`, `bf-cache`, …)
  - Adds: the SEO slot set, "don't ask for location/notification permission on page load", "don't block paste", "**agent-readiness**" (llms.txt, WebMCP tool registration for forms) as an optional app-wide slot.
- **AXE**: axe-core 4.14 `doc/rule-descriptions.md` (VERIFIED (file), ~105 rules). Sections: WCAG 2.0/2.1/2.2 A&AA, **Best Practices** (not WCAG), AAA, Experimental, Deprecated. Best-practice rules to add as screen checks: `landmark-one-main`, `region`, `landmark-unique`, `page-has-heading-one`, `heading-order`, `skip-link`, `tabindex` (no positive tabindex), `aria-dialog-name`, `empty-heading`, `empty-table-header`, `meta-viewport-large`, `accesskeys`, `label-title-only`.
- **OSPS**: OpenSSF OSPS Baseline, ossf/security-baseline `baseline/OSPS-*.yaml` (VERIFIED (file), 40 controls, Gemara Layer-2 YAML, MUST statements with assessment requirements, Apache-2.0). Families:
  - AC: MFA for sensitive actions, restrict collaborator permissions, **protect primary branch**, least-privilege CI/CD
  - BR: untrusted input in builds, unique version ids, encrypted channels, **changelog with release**, standard dependency tools, **signatures + hashes on releases**, secrets
  - DO: user guides, **defect reporting mechanism**, provenance verification, **support scope and duration**, security update scope, dependency policy, build-from-source
  - GV: roles, discussion, contribution guide, review of permission grants
  - LE: DCO/CLA, OSI licenses, license file
  - QA: source + history, **published dependencies (SBOM)**, pass/fail checks before merge, security requirements on all codebases, no executables in repo, **automated tests in CI**, **merge approvals**
  - SA: design descriptions of actors and actions, external interface descriptions, security assessment
  - VM: **coordinated vulnerability disclosure policy**, reporting contacts, private reporting, publish vulns, **dependency remediation policy**, AppSec testing policy
  - Adds: the "repository / release hygiene" app-wide slot. These ids are easy to cite and machine-checkable against the user's GitHub repo, which fits onplan's `--check` drift mode.
- **WEB-FEATURES** (web-platform-dx/web-features, W3C WebDX CG, Apache-2.0): feature ids with **Baseline** status (widely/newly available), shipped as an npm package. Adds: a concrete value for a "supported browsers" slot ("Baseline widely available" instead of a hand list). Ties to Lighthouse `baseline`.
- **RFC9116** security.txt (VERIFIED (page) rfc-editor): serve `/.well-known/security.txt` over HTTPS. **Contact** (required, one or more) and **Expires** (required, exactly once). Optional: Acknowledgments, Canonical, Encryption, Hiring, Policy, Preferred-Languages. OpenPGP cleartext signature recommended.
- **EU-AIACT-50** (VERIFIED (page) Commission FAQ): applies from **2026-08-02**; the 50(2) marking grace period for systems already on the market runs to **2026-12-02**.
  - 50(1): tell people they are interacting with an AI system unless it is obvious
  - 50(2): **machine-readable marking of AI-generated audio/image/video/text** (short text, code etc. exempt)
  - 50(3): disclose emotion-recognition / biometric categorisation
  - 50(4): visibly label deepfakes; label AI-generated text published to inform the public, unless human-edited under editorial responsibility
- **EU-DSA-16** (VERIFIED (page) prighter.com copy of the regulation): hosting services must provide an **easy electronic notice-and-action mechanism** for illegal content. A notice holds: an explanation, the exact URL, the submitter's name and email (except CSAM cases), and a good-faith statement. **Confirm receipt** if contact details were given; **notify the decision with redress options**; say if automation was used. (Art. 17 statement of reasons to the affected uploader was found in search but not read.)
- **AWS-WA**: question ids are stable and citable, but there is no open machine-readable export (the WA Tool API needs an AWS account; docs.aws.amazon.com was refused to curl). VERIFIED (page): REL 1-13 (2020 version page), e.g. REL 1 service quotas, REL 4 prevent failures in distributed interactions, REL 5 mitigate/withstand failures, REL 7 adapt to demand, REL 8 implement change, REL 9 back up data, REL 10 fault isolation, REL 11 withstand component failure, REL 12 test reliability, REL 13 DR. Current REL09 best practices: BP01 identify and back up all data (or reproduce it), BP02 secure and encrypt backups, BP03 automatic backups, BP04 periodic restore tests, **BP05 cyber resilience for backup data** (immutable/air-gapped copies). Adds: **REL 1 service quotas** (know third-party/provider limits) and **REL09-BP05 immutable backups**. SEC/OPS/COST question lists were NOT VERIFIED (appendix pages came back empty through the fetch tool).
- **AZURE-WAF** reliability checklist (VERIFIED (page) learn.microsoft.com, updated 2026-05-29): RE:01 simplicity; **RE:02 identify and rate user/system flows by criticality**; **RE:03 failure mode analysis**; RE:04 reliability and recovery targets; RE:05 redundancy; RE:06 scaling; RE:07 self-healing/self-preservation; RE:08 chaos testing; RE:09 DR; RE:10 health model. Adds: **criticality rating per feature/flow** and **failure-mode analysis per dependency**. The security (SE:) and ops (OE:) checklists were not read.

### Searched, not found or not credible
- "awesome-checklists" style lists: link aggregators only; nothing to import.
- MDN / Open Web Docs "web app checklist": no such maintained checklist found. Lighthouse plus FEC cover it.
- Heroku Dev Center / Vercel / Netlify production checklists, Laravel/Rails security guides: not fetched. They are framework-specific and overlap ASVS and 12-factor. Low value for a stack-neutral catalog.

---

## 10. Candidate new slots or rules

Format: **slot/rule**: what it requires. Sources.

### New node type: AI feature (any LLM / generative / agent capability)
1. **ai.model_and_provider**: model, provider, data-retention / no-train setting of the provider. LLM-TOP10 LLM02 Tier 1 #7; LLM04.
2. **ai.system_prompt_contents**: what is in hidden context; *no secrets, credentials, roles or regulated data in prompts*. LLM08 #1; LLM02 Tier 1 #4.
3. **ai.untrusted_inputs**: list every channel that feeds the model untrusted content (user text, uploads, web, email, RAG docs, tool output), each with its filtering. LLM01 #3, #6.
4. **ai.output_schema + validation**: structured output, validated in app code before any action; context-aware encoding before render (HTML/Markdown/SQL/shell). LLM01 #2; LLM10 #1-#6, #8-#9.
5. **ai.tools**: each tool lists its scope, permissions, and whether it runs in the user's auth context; no open-ended tools. LLM03 #1-#5, #7.
6. **ai.human_confirmation**: which AI-initiated actions need explicit user confirmation, showing the exact action. LLM01 #7; LLM03 #6; LLM07 #5.
7. **ai.rule_of_two** (cross-link rule): an AI component must not hold untrusted input + sensitive data + state-changing ability at once without human approval. LLM01 #8.
8. **ai.spend_and_rate_caps**: per-user/session rate limit, max input size, max output tokens, **hard monthly spend cap**, loop/fan-out circuit breaker. LLM06 #1, #2, #9; scenario "Denial of Wallet".
9. **ai.retrieval_authz**: RAG authorization enforced inside the index query; per-tenant index segregation; provenance on ingested docs. LLM02 Tier 1 #3; LLM09 #1-#3.
10. **ai.memory_writes**: agent memory writes treated as privileged (logged, approved). LLM01 #9.
11. **ai.grounding / misinformation**: how claims are grounded; mark verified vs assumed; claim-check-act before actions. LLM07 #1-#2, #9.
12. **ai.disclosure**: tell users they're talking to AI; machine-readable marking of generated media/text; label deepfakes. EU-AIACT-50(1), 50(2), 50(4).
13. **ai.eval_plan**: adversarial / prompt-injection test set run in CI. LLM01 #11; LLM07 #10.
14. **ai.third_party_tools (MCP)**: pin, sign and verify tool packages; audit tool descriptions. LLM01 #10; LLM04.

### Data entity / field
15. **entity.kind** ∈ {living, transaction, configuration, chronicle}, with companion rules: transaction → immutable + reversal + numbering; configuration → versioned + effective-dated + audit; chronicle → append-only + retention + archive; living → lifecycle + merge/dedupe + anonymise. WITHALL Data Entity.
16. **field.pii_category**: enum from DPV-PD (incl. special-category flag) → companions (special category ⇒ explicit consent + DPIA; authenticating ⇒ never logged/exported). DPV; OSCAL PT-07, SI-12(01).
17. **field/collection.purpose + legal_basis**: DPV purposes enum. DPV; OSCAL PT-02, PT-03.
18. **entity.id_scheme**: format, generator, uniqueness scope, whether exposed to users, whether guessable (prefer UUID, no sequential public ids). WITHALL ID; API-SEC "Don't auto-increment IDs".
19. **field.calculation**: every derived value states its formula, rounding mode, precision and currency. WITHALL Calculation Formula.
20. **entity.longevity / archive / disposal**: how long it lives, when it is archived, how it is destroyed (hard delete, crypto-shred). WITHALL Data Longevity/Archiving; OSCAL SI-12, SI-12(03).
21. **entity.schemaorg_type** (optional): if set, propose schema.org fields and status enums as defaults. SCHEMAORG.
22. **entity.status_enum default** from schema.org (OrderStatus, ReservationStatusType, PaymentStatusType, EventStatusType). SCHEMAORG.
23. **PII data quality**: the user can see and correct stored PII; stale PII is reviewed. OSCAL SI-18.
24. **audit_log entity required fields**: event type, UTC timestamp, where, source, outcome, actor/object ids; tamper-protected; retention. OSCAL AU-03, AU-08, AU-09, AU-11; OPENCRE 148-420.

### Action / API endpoint
25. **action.auth_required** (bool + reason if false); program rule: every action marked public must carry a reason. OSCAL AC-14.
26. **action.failure_behaviour (EARS "If … then")**: each action states what the system does on each failure (validation, dependency down, timeout, conflict). EARS unwanted-behaviour; SRE ch.27 "failure modes"; AZURE-WAF RE:03.
27. **action.concurrency**: race handling on business actions (double submit, double spend, stock): idempotency key / locking. OPENCRE 601-182; MSVC-PRC idempotent calls.
28. **action.non_repudiation**: mark actions needing proof of actor (approvals, payments, consent). OSCAL AU-10.
29. **action.outbound_timeout + retry policy** for every call to an integration (timeout, retry count, backoff + jitter, only on retryable errors). MERCARI-PRC Timeout/Smart retry; SRE ch.27.
30. **API content negotiation**: accept only declared Content-Types, return a forced content-type. API-SEC Input/Output.
31. **GraphQL companion** (if API style = GraphQL): introspection off in prod, depth limit, cost limit, persisted queries. API-SEC GraphQL.
32. **`/me` routes** for the caller's own resources. API-SEC Processing.

### Role / admin / user management
33. **role.separation_of_duties**: list incompatible permission pairs. OSCAL AC-05; WITHALL Approval.
34. **feature: approval (maker-checker)** pattern node with approver role, limits, audit. WITHALL Approval.
35. **account inactivity policy**: disable after N days inactive; concurrent session cap. OSCAL AC-02(03), AC-10.
36. **security notifications to users**: email on credential/email/MFA change and on unusual activity (new device/location). OPENCRE 235-658, 808-425.
37. **operator (staff) access**: least privilege, every staff access to customer data is audited. MERCARI-PRC Minimal Operator Privileges; OSCAL AC-06.
38. **MFA mandatory for admin roles**. OSCAL IA-02(01); OSPS-AC-01.

### Screen
39. **screen.kind ∈ {inquiry/list, report, form, detail, …}**: list/report screens need filter, sort, pagination, export, freshness. WITHALL Inquiry/Report.
40. **landmarks/headings**: one main landmark, one h1, logical heading order, skip link, no positive tabindex. AXE best-practice rules.
41. **no paste blocking**; **no permission prompts (location/notifications) on page load**. LIGHTHOUSE `paste-preventing-inputs`, `geolocation-on-start`, `notification-on-start`.
42. **WCAG slot values imported from wcag.json**, each criterion linking to its ACT rule ids as tests. WCAG-JSON; ACT-MAP.
43. **loading, empty and broken-image states** declared. FEC Performance "loading indicators", Images "graceful fallback".

### Integration
44. **integration.vendor_sla + quotas/rate limits + what we do when we exceed them** (don't overrun third parties). MERCARI-PRC Dependency SLA; SRE App. E external dependencies; AWS-WA REL 1; OSCAL SA-09.
45. **integration.fallback / graceful degradation**: behaviour when the dependency is down. MERCARI-PRC Graceful degradation; MSVC-PRC fallback.
46. **integration.criticality** (blocks core flow or not). AZURE-WAF RE:02.

### App-wide: new or expanded categories
47. **app.tier (readiness level)** chosen from SLO (A > 99.9 / B / C), switching on stricter slots (PITR, fast recovery, gradual deploy, on-call playbooks). MERCARI-PRC readiness levels.
48. **feature.criticality rating** (critical/important/nice) feeding reliability targets and test depth. AZURE-WAF RE:02.
49. **SEO / discoverability** (public web apps): sitemap.xml, robots.txt, canonical URLs, unique title + meta description, Open Graph/Twitter cards, JSON-LD structured data, crawlable links, hreflang, custom 404, no redirect chains, noindex audit. LIGHTHOUSE seo; FEC SEO.
50. **agent readiness** (optional): llms.txt, WebMCP tool registration for key forms, accessible tree. LIGHTHOUSE agentic-browsing.
51. **trust pages**: About, Contact, address, Terms + Privacy links in every footer; disclaimers on medical/legal/financial content. FEC SEO/Security/Privacy.
52. **security.txt** at /.well-known with Contact + Expires; **vulnerability disclosure policy**. RFC9116; OSPS-VM-01/02/03.
53. **security headers default set + strip list** (incl. Clear-Site-Data on sign-out, Permissions-Policy, COOP/CORP). SECHEADERS; FEC Security.
54. **secrets never in client bundles**; secret scanning in CI. FEC "Leaked Environment Variables"; API-SEC Secrets.
55. **patch / EOL policy**: security patches within N days; replace end-of-life runtime/framework/DB versions; dependency remediation policy. OSCAL SI-02, SA-22; OSPS-VM-05.
56. **repository & release hygiene**: protected main branch, required review (no self-approval), CI tests must pass, changelog per release, signed artifacts + hashes, SBOM published, lockfile committed, pinned image tags (no `latest`). OSPS AC-03, QA-03, QA-06, QA-07, BR-04, BR-06, QA-02; MERCARI-PRC No latest tag; MSVC-PRC locked versions.
57. **dependency license compliance**. MSVC-PRC "Does not violate any licenses"; OSPS-LE.
58. **no production PII in dev/test/seed data**. OSCAL PM-25.
59. **PII inventory** rolled up from field tags (generated, not authored). OSCAL PM-05(01).
60. **supported platforms / operating environment**: browsers as a Baseline level, OS/device minimums, screen sizes, offline needs. PROMISE "Operational"; WEB-FEATURES; IEEE830 environment characteristics; LIGHTHOUSE `baseline`.
61. **brand & visual style** (look & feel): design tokens, dark mode yes/no, tone of voice. PROMISE "Look & Feel"; FEC CSS design tokens, dark mode.
62. **user characteristics**: who uses it, skill level, frequency, device context. IEEE830-29148.
63. **glossary**: domain terms defined once; the program checks plan text uses them consistently. ARC42 §12.
64. **constraints & assumptions list** and **risks list**. ARC42 §2, §11; IEEE830 "constraints, assumptions and dependencies".
65. **multiness / unparochialness decisions**: currencies, time zones, organisations, languages, address/name/phone formats decided explicitly. WITHALL Flexibility.
66. **capacity split**: static capacity (total records/storage) vs dynamic (concurrent users/requests). WITHALL Performance; SRE App. E storage capacity.
67. **launch plan**: expected launch spike (tied to promo?), 6-month and 10x growth estimate, phased access (invite/waitlist/signup cap), dark launch / allowlist, launch-day avoidance (Mon/Fri), owner per step + contingency. SRE App. E; SRE ch.27.
68. **feature flags**: which features ship behind flags, with a kill switch. MSVC-PRC; SRE ch.27.
69. **deploy safety**: staging env, zero-downtime deploys, automated rollback, gradual/canary for tier A, graceful shutdown, separate liveness/readiness checks. MERCARI-PRC Reliability; MSVC-PRC.
70. **monitoring extras**: uptime + **domain-expiry + TLS-expiry** monitoring, **public status page**, p99 latency target, "monitoring the monitoring", warning vs paging alert routing, on-call playbooks, financially important alerts. MSVC-PRC; MERCARI-PRC; SRE App. E.
71. **client retry etiquette**: auto-save/heartbeat/polling clients back off exponentially with jitter; server can tune it remotely. SRE ch.27.
72. **backups extras**: immutable/air-gapped copy, restore drill every 6 months, documented recovery < N h, PITR for tier A, backups include config and docs. AWS-WA REL09-BP05; MERCARI-PRC Fast/PIT Recovery; OSCAL CP-09, CP-09(01).
73. **DB operations**: maintenance window, app DB user isn't root/owner, storage auto-grow, replication-lag and CPU alerts, connection pool sized. MERCARI-PRC Cloud SQL; MSVC-PRC Database.
74. **cost**: monthly cost estimate, resource tagging, cost dashboard/alerts, rightsizing. MSVC-PRC Costs.
75. **performance budgets in CI** (bundle size, Lighthouse/CWV thresholds) and **E2E tests for critical journeys**, contract tests at API boundaries. FEC Testing.
76. **offline / PWA** (if mobile web matters): manifest, offline fallback page, service worker. FEC HTML/Performance.

### User-generated content (if the plan hosts user content)
77. **notice-and-action (report content)** mechanism: explanation, URL, reporter name/email, good-faith statement; receipt confirmation; decision + redress notice; disclose automated moderation. EU-DSA-16.

### Process / citation rules for the program
78. **Each security/privacy slot carries `asvs5`, `cre` and optional `nist80053` ids**, resolved via ASVS-MAP → OPENCRE. OPENCRE; ASVS-MAP; OSCAL-80053.
79. **OSCAL-style parameters**: slots that are "rule + value" (lockout N, retention period, patch window, session timeout) store the value separately from the rule, so `--check` can diff values. OSCAL `{{ insert: param }}` pattern.
80. **EARS lint on behaviour statements**: each requirement sentence fits one of six templates. EARS.
81. **Corpus test**: run onplan's gap finder against PURE documents to measure recall. PURE.
