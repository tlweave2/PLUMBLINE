# Laws, assurance frameworks and ops-readiness: requirements catalog

Research date: 2026-12-22. Not legal advice. Every legal row is conditional: it applies only when its condition column is true for the plan.

Status values:
- **VERIFIED**: the id and the substance were read on the page in the url column.
- **SECONDARY**: read on a mirror or a reputable third-party summary, because the official host could not be fetched or is paywalled. The id is right as far as that page shows. Re-check against the official text before relying on it.
- **UNVERIFIED**: not seen on any fetched page (from general knowledge, or the page was cut off). Don't cite it as verified.

Fetch notes:
- Direct curl from this sandbox is blocked for ecfr.gov, cwe.mitre.org and csrc.nist.gov. All reads went through WebFetch, which hands back a model-written summary of the page, not raw text. Ids and titles below are as that summary gave them. Where wording matters (CWE names, SOC 2 titles), check the machine-readable file listed.
- ecfr.gov section 164.502 failed to load. The minimum-necessary rows were read on HHS's own guidance page instead (VERIFIED for the cited ids, since HHS names them).
- ecfr.gov 64.1200 failed. TCPA rule rows were read on Cornell LII's copy of the eCFR (SECONDARY).
- eur-lex.europa.eu returned only navigation. DSA rows were read on springlex.eu, which reproduces the OJ L 277 text (SECONDARY).
- The AICPA TSC PDF needs an account, and Deloitte DART needs a login. SOC 2 rows were read on opensecurityarchitecture.org (paraphrased titles, SECONDARY).
- The fetcher reads about 100,000 characters per call. Long PDFs were read in two parts where needed.

---

## 1. HIPAA: 45 CFR Part 164 (condition: plan stores, processes or transmits PHI for a HIPAA covered entity, or as its business associate)

| source_id | section | title | concrete requirement | condition | url | status |
|---|---|---|---|---|---|---|
| HIPAA-SR | 164.308(a)(1)(ii)(A) | Risk analysis (Required) | Do and keep an accurate, thorough assessment of risks to ePHI confidentiality, integrity and availability. | handles ePHI | https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-C/part-164/subpart-C | VERIFIED |
| HIPAA-SR | 164.308(a)(1)(ii)(B) | Risk management (Required) | Put in place measures that bring the risks found down to a reasonable level. | handles ePHI | same | VERIFIED |
| HIPAA-SR | 164.308(a)(1)(ii)(C) | Sanction policy (Required) | Have sanctions for workforce members who break security policy. | handles ePHI | same | VERIFIED |
| HIPAA-SR | 164.308(a)(1)(ii)(D) | Information system activity review (Required) | Regularly review audit logs, access reports and security incident tracking. | handles ePHI | same | VERIFIED |
| HIPAA-SR | 164.308(a)(2) | Assigned security responsibility | Name one security official responsible for the security program. | handles ePHI | same | VERIFIED |
| HIPAA-SR | 164.308(a)(3)(ii)(A)-(C) | Workforce security (Addressable) | Authorize/supervise staff access, clear staff before access, and remove access at termination. | handles ePHI | same | VERIFIED |
| HIPAA-SR | 164.308(a)(4)(ii)(B)-(C) | Access authorization; access establishment and modification (Addressable) | Grant ePHI access by documented policy, and record how access is set up, reviewed and changed. | handles ePHI | same | VERIFIED |
| HIPAA-SR | 164.308(a)(5)(ii)(A)-(D) | Security awareness and training (Addressable) | Security reminders, malware protection, log-in monitoring and password management for staff. | handles ePHI | same | VERIFIED |
| HIPAA-SR | 164.308(a)(6)(ii) | Response and reporting (Required) | Identify, respond to, mitigate and document security incidents. | handles ePHI | same | VERIFIED |
| HIPAA-SR | 164.308(a)(7)(ii)(A)-(C) | Data backup, disaster recovery, emergency mode (Required) | Keep retrievable exact copies of ePHI, a restore plan, and a plan to keep critical processes running in an emergency. | handles ePHI | same | VERIFIED |
| HIPAA-SR | 164.308(a)(7)(ii)(D)-(E) | Testing and revision; criticality analysis (Addressable) | Test and revise contingency plans; rank which apps and data are most critical. | handles ePHI | same | VERIFIED |
| HIPAA-SR | 164.308(a)(8) | Evaluation | Periodically evaluate technical and non-technical safeguards against the rule. | handles ePHI | same | VERIFIED |
| HIPAA-SR | 164.310(a)(1), (b), (c) | Facility access; workstation use; workstation security | Control physical access to systems with ePHI (largely inherited from the cloud host) and secure workstations. | handles ePHI | same | VERIFIED |
| HIPAA-SR | 164.310(d)(2)(i)-(ii) | Disposal; media re-use (Required) | Destroy ePHI on disposed media and wipe media before re-use. | handles ePHI | same | VERIFIED |
| HIPAA-SR | 164.312(a)(2)(i) | Unique user identification (Required) | Every user gets a unique id; no shared logins for ePHI access. | handles ePHI | same | VERIFIED |
| HIPAA-SR | 164.312(a)(2)(ii) | Emergency access procedure (Required) | Have a documented break-glass way to reach ePHI in an emergency. | handles ePHI | same | VERIFIED |
| HIPAA-SR | 164.312(a)(2)(iii) | Automatic logoff (Addressable) | End sessions after a set idle time. | handles ePHI | same | VERIFIED |
| HIPAA-SR | 164.312(a)(2)(iv) | Encryption and decryption (Addressable) | Encrypt ePHI at rest (or document why an equivalent is used). | handles ePHI | same | VERIFIED |
| HIPAA-SR | 164.312(b) | Audit controls | Record and examine activity in systems that hold ePHI. | handles ePHI | same | VERIFIED |
| HIPAA-SR | 164.312(c)(1)-(2) | Integrity; authenticate ePHI (Addressable) | Protect ePHI from improper change or destruction, with a way to detect it. | handles ePHI | same | VERIFIED |
| HIPAA-SR | 164.312(d) | Person or entity authentication | Verify that whoever seeks ePHI access is who they claim to be. | handles ePHI | same | VERIFIED |
| HIPAA-SR | 164.312(e)(2)(i)-(ii) | Transmission integrity controls; encryption (Addressable) | Protect ePHI in transit from change and encrypt it. | handles ePHI | same | VERIFIED |
| HIPAA-SR | 164.314(a)(2)(i)(A)-(C) | Business associate contracts (security) | The BA contract requires subpart C compliance, flow-down to subcontractors, and reporting of security incidents and breaches. | plan is a BA or uses subprocessors for ePHI | https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-C/part-164/subpart-C/section-164.314 | VERIFIED |
| HIPAA-SR | 164.316(a), (b)(1) | Policies and procedures; documentation | Keep written (or electronic) security policies and a record of required actions and assessments. | handles ePHI | https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-C/part-164/subpart-C | VERIFIED |
| HIPAA-SR | 164.316(b)(2)(i) | Time limit (Required) | Keep that documentation 6 years from creation or last effective date, whichever is later. | handles ePHI | same | VERIFIED |
| HIPAA-PR | 164.502(b), 164.514(d) | Minimum necessary | Limit PHI uses, disclosures and requests to the minimum needed; define role-based access to PHI types; standard protocols for routine disclosures; exceptions incl. treatment, the individual, authorizations, required by law. | handles PHI | https://www.hhs.gov/hipaa/for-professionals/privacy/guidance/minimum-necessary-requirement/index.html | VERIFIED (HHS guidance; CFR page itself failed to load) |
| HIPAA-PR | 164.504(e)(2)(ii)(A)-(J) | Business associate contract content | BAA must limit use to the contract, require safeguards, breach reporting, subcontractor flow-down, access/amendment/accounting support, HHS access to books, and return or destroy PHI at termination. | plan is a BA | https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-C/part-164/subpart-E/section-164.504 | VERIFIED |
| HIPAA-BN | 164.402 (2)(i)-(iv) | Breach definition; 4-factor risk assessment | An impermissible use is presumed a breach unless a documented 4-factor assessment shows low probability of compromise. | handles PHI | https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-C/part-164/subpart-D | VERIFIED |
| HIPAA-BN | 164.404(b) | Notice to individuals: timing | Notify affected individuals without unreasonable delay, max 60 calendar days after discovery. | covered entity | same | VERIFIED |
| HIPAA-BN | 164.404(c)(1)(A)-(E) | Notice content | Notice says what happened and dates, PHI types, steps to take, what the entity is doing, and contact methods; plain language. | covered entity | same | VERIFIED |
| HIPAA-BN | 164.404(d) | Methods of notice | First-class mail, or email if the person agreed; substitute notice (web posting 90 days or media) when 10+ addresses are bad. | covered entity | same | VERIFIED |
| HIPAA-BN | 164.406 | Media notice | Notify prominent media when a breach affects more than 500 residents of a state. | covered entity | same | VERIFIED |
| HIPAA-BN | 164.408(b)-(c) | Notice to HHS | 500+: tell HHS with the individual notices; under 500: keep a log and report within 60 days after year end. | covered entity | same | VERIFIED |
| HIPAA-BN | 164.410 | Notice by a business associate | BA tells the covered entity within 60 days of discovery, naming affected individuals where possible. | plan is a BA | same | VERIFIED |
| HIPAA-BN | 164.414(b) | Burden of proof | Keep evidence that notices went out or that an incident was not a breach. | handles PHI | same | VERIFIED |
| HIPAA-NPRM | Security Rule NPRM (Dec 2024) | Proposed Security Rule update | Proposed: no more addressable specs, asset inventory + network map, 72-hour restore, encryption at rest/in transit, MFA, 6-monthly vuln scans, annual pen test and audit, annual BA verification. Not final; projected final July 2027. Design toward it. | handles ePHI | https://hhs.gov/hipaa/for-professionals/security/hipaa-security-rule-nprm/factsheet?view=full ; status: https://hklaw.com/en/insights/publications/2026/07/hipaa-security-rule-amendments-now-projected-for-july-2027 | VERIFIED (proposed only) |

## 2. TCPA, FCC rules, CTIA, 10DLC (condition: plan sends SMS/MMS or places automated calls to US numbers)

| source_id | section | title | concrete requirement | condition | url | status |
|---|---|---|---|---|---|---|
| TCPA | 47 USC 227(b)(1)(A)(iii) | Autodialed/prerecorded calls to cell numbers | No autodialed or prerecorded calls (texts count, per FCC) to mobile numbers without prior express consent. | sends automated SMS/calls | https://www.law.cornell.edu/uscode/text/47/227 | SECONDARY (LII) |
| TCPA | 47 USC 227(b)(3) | Private right of action | Violations carry $500 per message, up to treble if willful, so store consent proof per number. | sends automated SMS/calls | same | SECONDARY (LII) |
| TCPA | 47 USC 227(c)(5) | Do-not-call private action | More than one solicitation in 12 months to a DNC number is actionable; reasonable DNC procedures are a defense. | sends marketing SMS/calls | same | SECONDARY (LII) |
| FCC-TCPA | 47 CFR 64.1200(a)(2) | Prior express written consent for marketing | Marketing/telemarketing texts or calls with an autodialer or prerecorded voice need prior express written consent. | sends marketing SMS | https://www.law.cornell.edu/cfr/text/47/64.1200 | SECONDARY (LII eCFR copy) |
| FCC-TCPA | 47 CFR 64.1200(f)(9) | Definition: prior express written consent | Signed (e-sign OK) written agreement naming the number, authorizing marketing messages, with a clear disclosure that consent is not a condition of purchase. | sends marketing SMS | same | SECONDARY |
| FCC-TCPA | 47 CFR 64.1200(a)(10)-(a)(11) | Revocation of consent | Honor opt-outs made by any reasonable means (incl. reply words) within 10 business days. FCC delayed part of this 2024 rule; current effective scope of each sentence UNVERIFIED. | sends automated SMS | same | SECONDARY |
| FCC-TCPA | 47 CFR 64.1200(a)(12) | Opt-out confirmation text | One confirmation text after an opt-out is allowed if it has no marketing; within 5 minutes is presumed fine. | sends automated SMS | same | SECONDARY |
| FCC-TCPA | 47 CFR 64.1200(c)(1) | Time-of-day limit | No telephone solicitations before 8 a.m. or after 9 p.m. recipient local time, so marketing sends need recipient time zone. | sends marketing SMS/calls | same | SECONDARY |
| FCC-TCPA | 47 CFR 64.1200(c)(2) | National Do Not Call | Don't solicit numbers on the national DNC registry (safe harbor needs documented procedures). | sends marketing SMS/calls | same | SECONDARY |
| FCC-TCPA | 47 CFR 64.1200(d)(3), (d)(6) | Company-specific DNC | Keep an internal DNC list, honor requests within 10 business days, keep each request 5 years. | sends marketing SMS/calls | same | SECONDARY |
| FCC-TCPA | one-to-one consent rule (2023 order) | Vacated | The one-to-one consent / "logically and topically associated" rule was vacated by the 11th Cir. (Jan 2025) and repealed by the FCC; don't build to it. | info | https://www.womblebonddickinson.com/us/insights/blogs/fcc-repeals-one-one-consent-rule-following-eleventh-circuit-decision | SECONDARY |
| CTIA-MPBP | 5.1 / Exhibit II | Consent by message type | Conversational: implied; informational: express consent; promotional: express written consent. | sends A2P SMS | https://api.ctia.org/wp-content/uploads/2023/05/230523-CTIA-Messaging-Principles-and-Best-Practices-FINAL.pdf | VERIFIED |
| CTIA-MPBP | 5.1.1 | Calls-to-action | Opt-in point discloses program, sender, terms, fees and how to opt out. | sends A2P SMS | same | VERIFIED |
| CTIA-MPBP | 5.1.2 | Opt-in records | Log each opt-in: timestamp, medium, consent wording, campaign, IP, phone number, person. | sends A2P SMS | same | VERIFIED |
| CTIA-MPBP | 5.1.2.1 | Recurring message confirmation | First message confirms program name, HELP/customer care, opt-out, frequency and fees. | sends recurring SMS | same | VERIFIED |
| CTIA-MPBP | 5.1.2.2 | One opt-in per campaign | Consent is not transferable to other campaigns or senders. | sends A2P SMS | same | VERIFIED |
| CTIA-MPBP | 5.1.3 | Opt-out keywords and confirmation | Honor STOP plus stop/end/unsubscribe/cancel/quit and plain-language requests, case-insensitive; send one final confirmation, then nothing. | sends A2P SMS | same | VERIFIED |
| CTIA-MPBP | 5.1.5 | Record retention; deactivations | Keep opt-in/out records; process carrier deactivation files (e.g. daily) and drop those numbers. | sends A2P SMS | same | VERIFIED |
| CTIA-MPBP | 5.3.1-5.3.2 | Prohibited content; embedded links | Block unlawful/deceptive content and age-gate where needed; no shared public URL shorteners hiding the sender. | sends A2P SMS | same | VERIFIED |
| 10DLC | brand + campaign registration | A2P 10DLC registration | Register the brand and each campaign with The Campaign Registry (via the SMS provider) before sending A2P traffic from 10-digit numbers; fees non-refundable, approval days. | sends A2P SMS from US 10-digit numbers | https://learn.microsoft.com/en-us/azure/communication-services/concepts/sms/ten-digit-long-code-guidelines | VERIFIED (vendor doc; carrier requirement, not law) |
| STATE-TCPA | e.g. Florida, Oklahoma mini-TCPAs | Stricter state quiet hours/consent | Some states set narrower hours (e.g. 8am-8pm) and their own consent rules. | sends marketing SMS to those states | (no page read) | UNVERIFIED |

## 3. SOC 2: AICPA 2017 Trust Services Criteria, revised points of focus 2022 (condition: plan sells B2B to enterprises that will ask for a SOC 2 report)

Category list: Security (Common Criteria CC1-CC9, always in scope), Availability (A1), Confidentiality (C1), Processing Integrity (PI1), Privacy (P1-P8). The 2022 revision changed points of focus only, not the criteria (Drata, below). CC1-CC5 follow COSO principles; CC6-CC9 cover access, operations, change, and risk mitigation.

| source_id | section | title | concrete requirement | condition | url | status |
|---|---|---|---|---|---|---|
| SOC2-TSC | CC1.1-CC1.5 | Control environment | Integrity/ethics, board oversight, structure and authority, competent workforce, accountability. | B2B enterprise sales | https://opensecurityarchitecture.org/frameworks/soc2-tsc | SECONDARY |
| SOC2-TSC | CC2.1-CC2.3 | Communication and information | Quality info for control; internal communication; communication with external parties. | same | same | SECONDARY |
| SOC2-TSC | CC3.1-CC3.4 | Risk assessment | Clear objectives; identify/analyse risks; fraud risk; changes that affect control. | same | same | SECONDARY |
| SOC2-TSC | CC4.1-CC4.2 | Monitoring activities | Ongoing/separate control evaluations; report deficiencies in time. | same | same | SECONDARY |
| SOC2-TSC | CC5.1-CC5.3 | Control activities | Choose risk-reducing controls; general IT controls; policies with procedures. | same | same | SECONDARY |
| SOC2-TSC | CC6.1 | Logical access security | Logical access security over information assets (2022 POF: MFA, credential review). | same | same | SECONDARY |
| SOC2-TSC | CC6.2-CC6.3 | User registration; role-based access | Register/authorize users before access; least privilege and separation of duties. | same | same | SECONDARY |
| SOC2-TSC | CC6.4-CC6.5 | Physical access; asset disposal | Restrict physical access; remove data before disposing assets (mostly inherited from cloud host). | same | same | SECONDARY |
| SOC2-TSC | CC6.6-CC6.8 | Boundary protection; data movement; malware | Protect against outside threats; control movement of data; prevent/detect malware. | same | same | SECONDARY |
| SOC2-TSC | CC7.1-CC7.2 | System operations: detection | Detect config changes and new vulnerabilities; monitor components for anomalies. | same | same | SECONDARY |
| SOC2-TSC | CC7.3-CC7.5 | System operations: incidents | Evaluate events, run an incident response program, recover from incidents. | same | same | SECONDARY |
| SOC2-TSC | CC8.1 | Change management | Authorize, test, approve and track changes to infra, data, software. | same | same | SECONDARY |
| SOC2-TSC | CC9.1-CC9.2 | Risk mitigation | Reduce business-disruption risk; manage vendor and business partner risk. | same | same | SECONDARY |
| SOC2-TSC | A1.1-A1.3 | Availability | Capacity vs demand; environmental protection, backup and recovery infrastructure; test recovery plans. | Availability in scope | same; also https://www.smartsuite.com/frameworks/aicpa-tsc-2017-pof-2022 | SECONDARY |
| SOC2-TSC | C1.1-C1.2 | Confidentiality | Identify and keep confidential info; dispose of it (2022 POF: retention). | Confidentiality in scope | same | SECONDARY |
| SOC2-TSC | PI1.1-PI1.5 | Processing integrity | Processing specs; input, processing, output and stored-data controls. | PI in scope | https://opensecurityarchitecture.org/frameworks/soc2-tsc | SECONDARY |
| SOC2-TSC | P1.1; P2.1; P3.1-P3.2 | Privacy: notice; choice/consent; collection | Privacy notice and updates; choice and consent; collect only what's stated; explicit consent where needed. | Privacy in scope | same | SECONDARY |
| SOC2-TSC | P4.1-P4.3 | Privacy: use, retention, disposal | Use PI only for its purposes; retain per policy; dispose securely. | Privacy in scope | same | SECONDARY |
| SOC2-TSC | P5.1-P5.2 | Privacy: access | Data subject access; correction. | Privacy in scope | same | SECONDARY |
| SOC2-TSC | P6.1-P6.7 | Privacy: disclosure and notification | Third-party disclosure; records of authorized and unauthorized disclosures; vendor commitments; vendor breach reporting; breach notification; tell subjects what's held. | Privacy in scope | same | SECONDARY |
| SOC2-TSC | P7.1; P8.1 | Privacy: quality; monitoring/enforcement | Accurate, relevant PI; complaint handling and compliance monitoring. | Privacy in scope | same | SECONDARY |
| SOC2-POF22 | 2022 revised points of focus | What changed | POF only: MFA/zero trust, credential review, config baselines (IaC), data lifecycle and inventory, vendor risk, privacy-by-design and DSR process. | same | https://drata.com/learn/soc-2/trust-services-criteria-revised-points | SECONDARY |

## 4. NIST SSDF: SP 800-218 v1.1 (final, Feb 2022) and SP 800-218r1 IPD = SSDF v1.2 (draft, 17 Dec 2025; comments closed 30 Jan 2026) (condition: always useful; required when selling software to US federal agencies)

| source_id | section | title | concrete requirement | condition | url | status |
|---|---|---|---|---|---|---|
| SSDF-1.1 | PO.1 / PO.1.1 | Define security requirements for software development | Write down security requirements for the dev infrastructure and process (plan slot: security requirements list). | all plans | https://nvlpubs.nist.gov/nistpubs/specialpublications/nist.sp.800-218.pdf | VERIFIED |
| SSDF-1.1 | PO.2 | Implement roles and responsibilities | Name who owns security in development. | all | same | VERIFIED |
| SSDF-1.1 | PO.3 / PO.3.2 | Implement supporting toolchains | Run CI/build tools using recommended security practices. | all | same | VERIFIED |
| SSDF-1.1 | PO.4 / PO.4.1 | Criteria for software security checks | Define pass/fail security gates and track them through the lifecycle. | all | same | VERIFIED |
| SSDF-1.1 | PO.5 / PO.5.1 | Secure development environments | Separate and protect dev, test and prod environments. | all | same | VERIFIED |
| SSDF-1.1 | PS.1 / PS.1.1 | Protect all forms of code | Store code with least-privilege access (branch protection, repo permissions). | all | same | VERIFIED |
| SSDF-1.1 | PS.2 / PS.2.1 | Release integrity verification | Publish a way for users to verify releases (signatures, hashes). | distributes software | same | VERIFIED |
| SSDF-1.1 | PS.3 / PS.3.1-PS.3.2 | Archive releases; provenance | Archive each release and keep provenance data such as an SBOM. | distributes software | same | VERIFIED |
| SSDF-1.1 | PW.1 / PW.1.1 | Design to meet security requirements | Threat-model the design. | all | same | VERIFIED |
| SSDF-1.1 | PW.2 / PW.2.1 | Review the design | Have a qualified reviewer or tool check the design against security requirements. | all | same | VERIFIED |
| SSDF-1.1 | PW.4 / PW.4.1, PW.4.4 | Reuse well-secured software | Prefer maintained, well-secured third-party components and keep verifying them over their life (dependency policy). | all | same | VERIFIED |
| SSDF-1.1 | PW.5 / PW.5.1 | Secure coding practices | Follow secure coding practices for the language. | all | same | VERIFIED |
| SSDF-1.1 | PW.6 / PW.6.1 | Secure build configuration | Use compiler/interpreter/build features that harden output. | all | same | VERIFIED |
| SSDF-1.1 | PW.7 / PW.7.1-PW.7.2 | Code review and analysis | Decide on review and/or static analysis; review against standards; record and triage findings. | all | same | VERIFIED |
| SSDF-1.1 | PW.8 / PW.8.1-PW.8.2 | Test executable code | Decide which security tests run; scope, run and document them; triage results. | all | same | VERIFIED |
| SSDF-1.1 | PW.9 / PW.9.1-PW.9.2 | Secure defaults | Define a secure baseline config and ship it as default, documented for admins. | all | same | VERIFIED |
| SSDF-1.1 | RV.1 / RV.1.1-RV.1.3 | Identify and confirm vulnerabilities | Take in vuln reports from users and public sources; keep looking; have a vulnerability disclosure and remediation policy. | all | same | VERIFIED |
| SSDF-1.1 | RV.2 / RV.2.1-RV.2.2 | Assess, prioritize, remediate | Risk-rate each vuln and plan a response (fix, accept, mitigate). | all | same | VERIFIED |
| SSDF-1.1 | RV.3 / RV.3.1-RV.3.4 | Root cause analysis | Find root causes, spot patterns, fix whole classes, and update the SDLC. | all | same | VERIFIED |
| SSDF-1.2-IPD | PO.6 (new) | Define and implement a continuous process improvement plan | New in draft 1.2 (tasks PO.6.1-PO.6.3). | all | https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-218r1.ipd.pdf | VERIFIED (draft) |
| SSDF-1.2-IPD | PS.4 (new) | Ensure software updates are robust and reliable | New in draft 1.2 (tasks PS.4.1-PS.4.4); maps to an update/rollback slot. | ships updates | same | VERIFIED (draft) |
| SSDF-1.2-IPD | PW.3 -> PO.1.3 / PW.4 | Renumbering | Third-party verification tasks moved (PW.3.1 to PO.1.3; PW.3.2 to PW.4.4; PW.4.3 to PW.1.3). Use 1.1 ids until 1.2 is final. | info | same | VERIFIED (draft) |

## 5. MITRE CWE Top 25 (condition: all plans with code; use as the weakness checklist for review/testing slots)

Machine-readable: downloads page lists Top 25 views as CSV/XML zips. 2026 = view 1477 (https://cwe.mitre.org/data/csv/1477.csv.zip, https://cwe.mitre.org/data/xml/views/1477.xml.zip); 2025 = view 1435 (https://cwe.mitre.org/data/csv/1435.csv.zip); 2024 = view 1430 (obsolete). Full list: https://cwe.mitre.org/data/xml/cwec_latest.xml.zip (CWE 5.1). Source: https://cwe.mitre.org/data/downloads.html (VERIFIED).

The current list is **2026** (page updated 15-16 Dec 2026). Names below are as the fetch summary gave them and may be shortened: take official names from view 1477's CSV.

| source_id | section | title | concrete requirement | condition | url | status |
|---|---|---|---|---|---|---|
| CWE-TOP25-2026 | #1 CWE-79 | Cross-site scripting | Encode output by context; CSP. | web UI | https://cwe.mitre.org/top25/archive/2026/2026_cwe_top25.html | VERIFIED |
| CWE-TOP25-2026 | #2 CWE-78 | OS command injection | No shell with user input; argument arrays. | runs commands | same | VERIFIED |
| CWE-TOP25-2026 | #3 CWE-89 | SQL injection | Parameterized queries only. | has a DB | same | VERIFIED |
| CWE-TOP25-2026 | #4 CWE-306 | Missing authentication for critical function | Every critical action requires auth. | all | same | VERIFIED |
| CWE-TOP25-2026 | #5 CWE-284 | Improper access control | Central access-control check per action. | all | same | VERIFIED |
| CWE-TOP25-2026 | #6 CWE-94 | Code injection | Never eval user/LLM output. | all (esp. AI features) | same | VERIFIED |
| CWE-TOP25-2026 | #7 CWE-22 | Path traversal | Canonicalize and confine file paths. | file access | same | VERIFIED |
| CWE-TOP25-2026 | #8 CWE-502 | Deserialization of untrusted data | No native deserialization of untrusted input. | all | same | VERIFIED |
| CWE-TOP25-2026 | #9 CWE-416 | Use after free | Memory-safe language or tooling. | native code | same | VERIFIED |
| CWE-TOP25-2026 | #10 CWE-862 | Missing authorization | Authorize every object access. | all | same | VERIFIED |
| CWE-TOP25-2026 | #11 CWE-20 | Improper input validation | Validate inputs against schema at boundaries. | all | same | VERIFIED |
| CWE-TOP25-2026 | #12 CWE-787 | Out-of-bounds write | Memory safety. | native code | same | VERIFIED |
| CWE-TOP25-2026 | #13 CWE-918 | SSRF | Allow-list outbound fetch targets; block internal ranges. | fetches URLs (webhooks, link previews, AI tools) | same | VERIFIED |
| CWE-TOP25-2026 | #14 CWE-287 | Improper authentication | Use a vetted auth flow. | all | same | VERIFIED |
| CWE-TOP25-2026 | #15 CWE-434 | Unrestricted file upload | Type/size checks, store outside webroot, scan. | uploads | same | VERIFIED |
| CWE-TOP25-2026 | #16 CWE-122 | Heap-based buffer overflow | Memory safety. | native code | same | VERIFIED |
| CWE-TOP25-2026 | #17 CWE-288 | Auth bypass via alternate path/channel | Every entry point (API, admin, debug) goes through auth. | all | same | VERIFIED |
| CWE-TOP25-2026 | #18 CWE-269 | Improper privilege management | Least privilege; role changes audited. | roles | same | VERIFIED |
| CWE-TOP25-2026 | #19 CWE-121 | Stack-based buffer overflow | Memory safety. | native code | same | VERIFIED |
| CWE-TOP25-2026 | #20 CWE-125 | Out-of-bounds read | Memory safety. | native code | same | VERIFIED |
| CWE-TOP25-2026 | #21 CWE-200 | Sensitive info exposure | Minimize fields in responses, errors, logs. | all | same | VERIFIED |
| CWE-TOP25-2026 | #22 CWE-863 | Incorrect authorization | Test authz per role and object. | roles | same | VERIFIED |
| CWE-TOP25-2026 | #23 CWE-693 | Protection mechanism failure | Security controls (CSRF, headers, rate limits) actually enforced. | all | same | VERIFIED |
| CWE-TOP25-2026 | #24 CWE-77 | Command injection | As CWE-78. | runs commands | same | VERIFIED |
| CWE-TOP25-2026 | #25 CWE-98 | PHP file include | No user-controlled include paths. | PHP | same | VERIFIED |
| CWE-TOP25-2025 | full list | 2025 ranks | 1 CWE-79, 2 CWE-89, 3 CWE-352, 4 CWE-862, 5 CWE-787, 6 CWE-22, 7 CWE-416, 8 CWE-125, 9 CWE-78, 10 CWE-94, 11 CWE-120, 12 CWE-434, 13 CWE-476, 14 CWE-121, 15 CWE-502, 16 CWE-122, 17 CWE-863, 18 CWE-20, 19 CWE-284, 20 CWE-200, 21 CWE-306, 22 CWE-918, 23 CWE-77, 24 CWE-639, 25 CWE-770. Note CWE-352 (CSRF), CWE-639 (IDOR) and CWE-770 (no resource limits) dropped out of 2026 but still belong in web-app checks. | all | https://cwe.mitre.org/top25/archive/2025/2025_top25_list.html | VERIFIED |

## 6. Cloud architecture frameworks (condition: all deployed plans; these are review questions, not law)

### 6a. AWS Well-Architected Framework (framework doc updated 16 Nov 2026; question list read from toc-contents.json stored 12 Oct 2026)

| source_id | section | title | concrete requirement / plan slot | condition | url | status |
|---|---|---|---|---|---|---|
| AWS-WAF | OPS 1 | How do you determine what your priorities are? | Record customer, governance, compliance and threat inputs (OPS01-BP01..06). | all | https://docs.aws.amazon.com/wellarchitected/latest/framework/ops-01.html | VERIFIED |
| AWS-WAF | OPS 2-3 | Organization; culture | Owners per component and process (plan slot: ownership). | team plans | https://docs.aws.amazon.com/wellarchitected/latest/framework/toc-contents.json | VERIFIED |
| AWS-WAF | OPS 4 | How do you implement observability in your workload? | KPIs, app telemetry, user-experience telemetry, dependency telemetry, distributed tracing (OPS04-BP01..05). | all | same | VERIFIED |
| AWS-WAF | OPS 5 | How do you reduce defects, ease remediation, and improve flow into production? | Version control, testing, CI (slot: delivery pipeline). | all | same | VERIFIED |
| AWS-WAF | OPS 6 | How do you mitigate deployment risks? | Plan for failed changes, test deployments, safe deploy strategy, automated rollback (OPS06-BP01..04). | all | same | VERIFIED |
| AWS-WAF | OPS 7 | How do you know that you are ready to support a workload? | Readiness review, runbooks, playbooks, support plan (OPS07-BP01..06). | all | same | VERIFIED |
| AWS-WAF | OPS 8-11 | Use observability; ops health; manage events; evolve ops | Dashboards/alerts, incident handling, learning loop. | all | same | VERIFIED |
| AWS-WAF | SEC 1 | How do you securely operate your workload? | Account separation, patching, threat model. | all | same | VERIFIED |
| AWS-WAF | SEC 2 | How do you manage authentication for people and machines? | Strong sign-in, temp credentials, secret storage, central IdP, rotation (SEC02-BP01..06). | all | same | VERIFIED |
| AWS-WAF | SEC 3 | How do you manage permissions for people and machines? | Least privilege for staff and services. | all | same | VERIFIED |
| AWS-WAF | SEC 4 | How do you detect and investigate security events? | Security logging and alerting. | all | same | VERIFIED |
| AWS-WAF | SEC 5-6 | Protect network; protect compute | Network segmentation, hardened runtime. | all | same | VERIFIED |
| AWS-WAF | SEC 7 | How do you classify your data? | Data classification scheme drives controls and lifecycle (SEC07-BP01..04). | all | same | VERIFIED |
| AWS-WAF | SEC 8-9 | Protect data at rest; in transit | Encryption at rest and TLS. | all | same | VERIFIED |
| AWS-WAF | SEC 10 | How do you anticipate, respond to, and recover from incidents? | Contacts, IR plan, forensics, playbooks, pre-provisioned access, simulations, learning (SEC10-BP01..08). | all | same | VERIFIED |
| AWS-WAF | SEC 11 | How do you incorporate and validate the security properties of applications throughout the design, development, and deployment lifecycle? | AppSec in SDLC (pairs with SSDF). | all | same | VERIFIED |
| AWS-WAF | REL 1 | How do you manage Service Quotas and constraints? | List provider quotas/limits per dependency. | all | same | VERIFIED |
| AWS-WAF | REL 2-5 | Network topology; service architecture; prevent failures; withstand failures | Timeouts, retries with backoff, idempotency, graceful degradation. | all | same | VERIFIED |
| AWS-WAF | REL 6 | How do you monitor workload resources? | Monitor all components, metrics, notifications, automated responses, log analysis, tracing (REL06-BP01..07). | all | same | VERIFIED |
| AWS-WAF | REL 7-8 | Adapt to demand; implement change | Autoscaling; controlled change. | all | same | VERIFIED |
| AWS-WAF | REL 9 | How do you back up data? | Identify data to back up, encrypt backups, automate, test restores (REL09-BP01..04). | has persistent data | same | VERIFIED |
| AWS-WAF | REL 10-11 | Fault isolation; withstand component failures | Redundancy, health checks. | all | same | VERIFIED |
| AWS-WAF | REL 12 | How do you test reliability? | Failure playbooks, post-incident analysis, load tests, chaos, game days (REL12-BP01..05). | all | same | VERIFIED |
| AWS-WAF | REL 13 | How do you plan for disaster recovery (DR)? | RTO/RPO, DR strategy, DR tests, drift, automated recovery (REL13-BP01..05). | all | same | VERIFIED |
| AWS-WAF | PERF 1-5 | Resources/architecture; compute; data; networking; practices | Pick resources by measured need; caching; perf culture. | all | same | VERIFIED |
| AWS-WAF | COST 1-11 | Cloud financial management ... cost of effort | Budgets, cost monitoring and attribution (COST03-BP01..06), decommissioning, pricing models, data transfer. | all | same | VERIFIED |
| AWS-WAF | SUS 1-6 | Regions; demand alignment; software patterns; data policies; hardware; org processes | Optional sustainability slot. | optional | same | VERIFIED |

### 6b. Azure Well-Architected checklists

| source_id | section | title | concrete requirement | condition | url | status |
|---|---|---|---|---|---|---|
| AZ-WAF-RE | RE:01-RE:10 | Reliability checklist | Simplicity; rate user/system flows by criticality; failure mode analysis; reliability and recovery targets; redundancy; scaling; self-healing; chaos testing; tested DR plans; health measurement. | all | https://learn.microsoft.com/en-us/azure/well-architected/reliability/checklist | VERIFIED |
| AZ-WAF-SE | SE:01-SE:12 | Security checklist | Baseline; SDL; data classification labels; segmentation; strict IAM; network filtering; encryption; hardening; secrets with rotation; threat monitoring; security testing; incident response. | all | https://learn.microsoft.com/en-us/azure/well-architected/security/checklist | VERIFIED |
| AZ-WAF-OE | OE:01-OE:11 | Operational excellence checklist | Standard practices; standardized ops; formal SDLC; QA; IaC; automated pipelines; monitoring stack; incident management; testing; automation; safe deployment. | all | https://learn.microsoft.com/en-us/azure/well-architected/operational-excellence/checklist | VERIFIED |
| AZ-WAF | RE:02 | Identify and rate user and system flows | Plan slot: every flow gets a criticality rating that drives targets and redundancy. | all | reliability checklist | VERIFIED |
| AZ-WAF | RE:04 | Define reliability and recovery targets | Plan slot: SLO, RTO, RPO per critical flow. | all | same | VERIFIED |

### 6c. Google Cloud Well-Architected Framework

| source_id | section | title | concrete requirement | condition | url | status |
|---|---|---|---|---|---|---|
| GCP-WAF | pillars | Six pillars + perspectives | Operational excellence; Security, privacy and compliance; Reliability; Cost optimization; Performance optimization; Sustainability. Perspectives: AI and ML, Financial services. Google also publishes `google-cloud-waf-*` agent skills with assessment questions and a validation checklist. | all | https://docs.cloud.google.com/architecture/framework | VERIFIED |
| GCP-WAF | core principles | Framework-wide principles | Design for change; document architecture; simplify and use managed services; decouple; stateless. | all | same | VERIFIED |
| GCP-WAF-REL | reliability principles | Reliability pillar | Reliability from user-experience goals; realistic targets; redundancy; horizontal scale; observability; graceful degradation; test failure recovery; test data-loss recovery; postmortems. | all | https://docs.cloud.google.com/architecture/framework/reliability | VERIFIED |

## 7. Google SRE: production readiness and launch checklist (condition: any plan that goes to production)

| source_id | section | title | concrete requirement | condition | url | status |
|---|---|---|---|---|---|---|
| SRE-32 | PRR production aspects | The SRE Engagement Model | PRR examines: architecture and interservice dependencies; instrumentation, metrics, monitoring; emergency response; capacity planning; change management; performance (availability, latency, efficiency). | production | https://sre.google/sre-book/evolving-sre-engagement-model/ | VERIFIED |
| SRE-32 | Simple PRR Model | PRR phases | Engagement, Analysis, Improvements and Refactoring, Training, Onboarding, Continuous Improvement. | production | same | VERIFIED |
| SRE-27 | Launch checklist | Architecture and dependencies | Map request path; separate user-facing vs background requests; validate volume assumptions. | production | https://sre.google/sre-book/reliable-product-launches/ | VERIFIED |
| SRE-27 | Launch checklist | Integration; capacity planning | DNS, load balancer, monitoring set up; estimate launch traffic incl. promotions; secure capacity. | production | same | VERIFIED |
| SRE-27 | Launch checklist | Failure modes; client behavior | Find single points of failure; request deadlines and load shedding; client retries use exponential backoff with jitter. | production | same | VERIFIED |
| SRE-27 | Launch checklist | Processes/automation; development process | Document and automate manual ops steps; code and config in version control; release branches. | production | same | VERIFIED |
| SRE-27 | Launch checklist | External dependencies; rollout planning | List third-party code/data/services; launch plan with an owner and contingency per step. | production | same | VERIFIED |
| SRE-27 | Techniques | Gradual/staged rollouts; feature flags; abusive clients; load tests | Canary then staged rollout with auto-rollback; feature flags per change; server-side control of client behavior; load test before launch. | production | same | VERIFIED |
| SRE-AppE | Architecture; machines and datacenters | Launch Coordination Checklist | Server types and request kinds; capacity, redundancy, DNS. | production | https://sre.google/sre-book/launch-checklist/ | VERIFIED |
| SRE-AppE | Volume estimates, capacity, and performance | same | Traffic forecast incl. launch spike and 6-month outlook; load/end-to-end tests at max acceptable latency; storage. | production | same | VERIFIED |
| SRE-AppE | System reliability and failover | same | Behavior on node/zone failure; dependency failure detection; restarts without disruption; rate limits, timeouts, retries; backup/restore/DR. | production | same | VERIFIED |
| SRE-AppE | Monitoring and server management | same | Monitor internal state and end-to-end; monitor the monitoring; alerts/logs for financially important events; don't email alerts from server code. | production | same | VERIFIED |
| SRE-AppE | Security | same | Security design review, code audit, spam risk, authentication, TLS; pre-launch access control; blocklists. | production | same | VERIFIED |
| SRE-AppE | Automation and manual tasks | same | Change control for servers/data/config; repeatable builds, canaries, staged rollouts. | production | same | VERIFIED |
| SRE-AppE | Growth issues; external dependencies; schedule and rollout | same | Plan for 10x growth and growth alerts; caching/sharding; third-party limits and graceful degradation; hard deadlines and SOPs. | production | same | VERIFIED |

## 8. EU Digital Services Act, Regulation (EU) 2022/2065, and UK Online Safety Act (condition: plan hosts user-generated content for EU or UK users)

DSA layering: Art. 11-15 apply to all intermediary services; Art. 16-18 add hosting services; Art. 19-28 (Section 3) add online platforms (hosting that disseminates to the public), but Art. 19 exempts micro and small enterprises from Section 3 except Art. 24(3). Art. 15 also exempts micro/small enterprises.

| source_id | section | title | concrete requirement | condition | url | status |
|---|---|---|---|---|---|---|
| DSA | Art. 12(1)-(2) | Points of contact for recipients | Publish an electronic single point of contact users can reach quickly; not automated-only. | any intermediary service for EU users | https://www.springlex.eu/en/packages/dsa/dsa-regulation/article-12/ | SECONDARY |
| DSA | Art. 14(1)-(2) | Terms and conditions | Terms describe content rules, moderation (incl. algorithmic and human review) and complaint handling, in clear machine-readable form; notify significant changes. | any intermediary | https://www.springlex.eu/en/packages/dsa/dsa-regulation/article-14/ | SECONDARY |
| DSA | Art. 14(3) | Terms for minors | Services mainly used by minors explain terms in language minors understand. | aimed at minors | same | SECONDARY |
| DSA | Art. 15(1)-(2) | Transparency reporting | Publish a yearly machine-readable moderation report (orders, notices, own-initiative moderation, complaints, automation); micro/small exempt. | intermediary, not micro/small | https://www.springlex.eu/en/packages/dsa/dsa-regulation/article-15/ | SECONDARY |
| DSA | Art. 16(1)-(2) | Notice and action | Easy electronic form to report illegal content: reason, exact URL, reporter name/email, good-faith statement. | hosts UGC | https://www.springlex.eu/en/packages/dsa/dsa-regulation/article-16/ | SECONDARY |
| DSA | Art. 16(4)-(6) | Notice handling | Confirm receipt; tell the reporter the decision and redress; handle timely and objectively; disclose automated decisions. | hosts UGC | same | SECONDARY |
| DSA | Art. 17(1)-(4) | Statement of reasons | When removing/demoting content, suspending accounts or monetization, send the user reasons: measure, facts, automation used, legal or terms ground, redress. | hosts UGC | https://www.springlex.eu/en/packages/dsa/dsa-regulation/article-17/ | SECONDARY |
| DSA | Art. 19(1)-(2) | Exemption for micro and small enterprises | Online platforms that are micro/small enterprises skip Art. 19-28 except Art. 24(3); 12-month grace after outgrowing; no exemption for VLOPs. | online platform | https://www.springlex.eu/en/packages/dsa/dsa-regulation/article-19/ | SECONDARY |
| DSA | Art. 20(1)-(6) | Internal complaint-handling | Free electronic appeal against moderation decisions for at least 6 months; timely, non-arbitrary; reverse when warranted; reasoned answer; not solely automated. | online platform, not micro/small | https://www.springlex.eu/en/packages/dsa/dsa-regulation/article-20/ | SECONDARY |
| DSA | Art. 22(1), (6) | Trusted flaggers | Prioritize notices from trusted flaggers; report a flagger's repeated weak notices to the DSC. | online platform, not micro/small | https://www.springlex.eu/en/packages/dsa/dsa-regulation/article-22/ | SECONDARY |
| DSA | Art. 23(1)-(4) | Measures against misuse | After a warning, suspend frequent posters of manifestly illegal content and frequent senders of unfounded notices; case-by-case; policy in terms. | online platform, not micro/small | https://www.springlex.eu/en/packages/dsa/dsa-regulation/article-23/ | SECONDARY |
| DSA | Art. 25(1), (3) | Online interface design | No deceptive or manipulative interfaces (e.g. favoured choices, repeated prompts, harder cancellation than sign-up). | online platform, not micro/small | https://www.springlex.eu/en/packages/dsa/dsa-regulation/article-25/ | SECONDARY |
| DSA | Art. 28(1)-(3) | Online protection of minors | High privacy/safety for minors; no profiling-based ads to known minors; no extra data collection just to find age. | online platform accessible to minors | https://www.springlex.eu/en/packages/dsa/dsa-regulation/article-28/ | SECONDARY |
| DSA | Art. 26, 27 | Advertising; recommender transparency | Label ads with advertiser and targeting parameters; explain recommender parameters in terms. | online platform with ads / feeds | (titles only; eur-lex text not read) | UNVERIFIED |
| UK-OSA | duties summary | Online Safety Act 2023 | User-to-user and search services with UK links: illegal content risk assessment (by 16 Mar 2025) and illegal content duties (in force 17 Mar 2025); children's access assessment (16 Apr 2025); children's risk assessment and protections (24 Jul 2025); reporting and removal systems; terms that state age-limit enforcement. | UGC service with UK users | https://www.gov.uk/government/publications/online-safety-act-explainer/online-safety-act-explainer | VERIFIED |
| UK-OSA | s.81 | Part 5 age checks | Services publishing their own pornographic content need robust age checks (from 17 Jan 2025). | publishes porn | same | VERIFIED |

## 9. US state comprehensive privacy laws beyond California (condition: plan processes personal data of residents of those states above each law's thresholds)

| source_id | section | title | concrete requirement | condition | url | status |
|---|---|---|---|---|---|---|
| IAPP-STATES | overview | US State Privacy Laws Overview (updated 27 Oct 2025) | 19 states had comprehensive laws as of July 2025 (CA, VA, CO, UT, CT, DE, IN, IA, MT, OR, TN, TX, NH, NJ, KY, MD, MN, NE, RI). Common rights: access, correct, delete, opt out of sale, targeted ads and profiling; sensitive-data categories; business duties include honoring universal opt-out mechanisms and data protection assessments (state by state). Treat as: same rights set as CCPA + honor GPC-style opt-out signal + DPIA for high-risk processing. | US users in those states above thresholds | https://www.iapp.org/resources/article/us-state-privacy-laws-overview | VERIFIED (summary level; state detail is member-only) |
| IAPP-STATES | per-state thresholds, which states require universal opt-out, sensitive opt-in | state comparison | Per-state detail not read. | same | https://iapp.org/resources/article/state-comparison-table | UNVERIFIED |
| FPF-STATES | 2026 reports | FPF state comprehensive privacy law reports (Dec 2026) | Newer (Dec 2026) landscape reports exist; not read. | same | https://fpf.org/blog/fpf-releases-third-annual-report-on-the-state-comprehensive-privacy-law-landscape/ | UNVERIFIED |

## 10. US state data breach notification (condition: plan stores personal information of US residents)

| source_id | section | title | concrete requirement | condition | url | status |
|---|---|---|---|---|---|---|
| NCSL-BREACH | overview (updated 17 Jan 2022) | Security breach notification laws | All 50 states, DC, Guam, PR and USVI require notice of breaches of personal information; elements: who must comply, PI definition, breach definition, notice timing/method/recipients, exemptions such as encryption. | stores US PI | https://ncsl.org/research/telecommunications-and-information-technology/security-breach-notification-laws.aspx | VERIFIED |
| PRC-BREACH | 2026 50-state survey (28 Jan 2026) | Deadlines and regulator notice | 20 states set numeric deadlines: 30 days (CA, CO, FL, NY, WA), 45 days (AL, AZ, IN, NM, OH, OR, RI, TN, VT, WI), 60 days (CT, DE, LA, SD, TX); 36 states require AG/agency notice; 22 cover biometrics, 24 medical info; 6 require free credit monitoring. Plan for the shortest (30 days). | stores US PI | https://privacyrights.org/resources-tools/reports/data-breach-notification-laws-50-state-survey-2026-edition | SECONDARY |

## 11. Age ratings and app store age-assurance laws (condition: plan ships an iOS or Android app)

| source_id | section | title | concrete requirement | condition | url | status |
|---|---|---|---|---|---|---|
| APPLE-AGE | Updated age ratings | App Store age rating questionnaire | Ratings now 4+, 9+, 13+, 16+, 18+; new required questions (in-app controls, capabilities, medical/wellness, violent themes); count AI chatbot output when rating; answer by 31 Jan 2026. | iOS app | https://developer.apple.com/news/?id=ks775ehf | VERIFIED |
| APPLE-AGE | Texas (posted 4 Nov 2025) | Next steps for apps distributed in Texas | From 1 Jan 2026 for new Texas accounts: use Declared Age Range API (under 13, 13-15, 16-17, 18+); call Significant Change API (PermissionKit) for parental consent on significant changes (age rating change counts); handle consent-revoked server notifications. | iOS app in Texas | https://developer.apple.com/news/?id=2ezb6jhj | VERIFIED |
| APPLE-AGE | Brazil, Australia, Singapore, Utah, Louisiana (24 Feb 2026) | Age requirements by jurisdiction | 18+ apps blocked for unconfirmed adults in AU/SG/BR; loot boxes push Brazil rating to 18+; Utah age categories for accounts from 6 May 2026, Louisiana from 1 Jul 2026; significant-update consent signals. | iOS app in those places | https://developer.apple.com/news/?id=f5zj08ey | VERIFIED |
| TX-SB2420 | App Store Accountability Act | Texas law status | App stores verify age and get parental consent for minors' downloads/purchases; effective 1 Jan 2026; district court enjoined Dec 2025; 5th Cir. stayed the injunction June 2026; Supreme Court declined to reinstate it 6 Jul 2026, so enforceable for now. | app distributed in Texas | https://www.scotusblog.com/2026/07/supreme-court-allows-texas-to-enforce-law-requiring-age-verification-and-parental-consent-on-app/ | VERIFIED (news report) |
| UT-SB142 | Utah App Store Accountability Act | Utah law | Statute text not read; Apple's dated implementation (6 May 2026) is the verified proxy. | app distributed in Utah | (statute not read) | UNVERIFIED |
| GOOGLE-IARC | Content ratings | IARC content rating | Every Play app needs an IARC rating from the Play Console questionnaire; unrated apps are removed; resubmit when content changes; ads no more mature than the app. | Android app | https://support.google.com/googleplay/android-developer/answer/9898843?hl=en | VERIFIED |

## 12. Dark patterns and subscriptions (condition: plan has paid subscriptions, free trials or auto-renewal, or any consent UI)

| source_id | section | title | concrete requirement | condition | url | status |
|---|---|---|---|---|---|---|
| FTC-DARK | I | Design elements that induce false beliefs | No fake countdowns, false scarcity, false social proof, disguised ads. | any marketing UI | https://www.ftc.gov/system/files/ftc_gov/pdf/P214800+Dark+Patterns+Report+9.14.2022+-+FINAL.pdf | VERIFIED |
| FTC-DARK | II | Hide or delay material information | Show total price and mandatory fees up front; no drip pricing; no key terms buried in fine print. | checkout | same | VERIFIED |
| FTC-DARK | III | Lead to unauthorized charges | Clear notice before trial converts; no cancellation roadblocks ("sludge"); express informed consent for charges; no disguised in-app charges for kids. | subscriptions/in-app purchases | same | VERIFIED |
| FTC-DARK | IV | Obscure or subvert privacy choices | Real reject option, no nagging, clear toggles, no greyed-out reject, privacy-protective defaults. | consent UI | same | VERIFIED |
| FTC-DARK | Appendix A | Compilation of digital dark patterns | Checklist: social proof, scarcity, urgency, obstruction, sneaking, interface interference, coerced action, asymmetric choice. | any UI | same | VERIFIED |
| FTC-NEGOPT | Click-to-Cancel rule (16 CFR 425 amendments) | Vacated | 8th Cir. vacated the whole rule on 8 Jul 2025 for procedural failure; FTC still polices subscriptions under its existing powers. Build to state law and ROSCA instead. ROSCA itself not read here. | subscriptions | https://www.fenwick.com/insights/publications/eighth-circuit-vacates-ftcs-click-to-cancel-rule | SECONDARY |
| CA-ARL | B&P 17602(a)(1) | Clear and conspicuous terms | Show renewal terms (and post-trial price) clearly before purchase, near the consent. | CA consumers, auto-renewal | https://california.public.law/codes/business_and_professions_code_section_17602 | SECONDARY |
| CA-ARL | 17602(a)(2), (a)(4)-(a)(5) | Consent | Get affirmative consent before charging and express affirmative consent to the renewal terms; nothing in the contract may undercut it. | same | same | SECONDARY |
| CA-ARL | 17602(a)(3) | Acknowledgment | Send a keepable acknowledgment with terms, cancellation policy and how to cancel (for trials, how to cancel before paying). | same | same | SECONDARY |
| CA-ARL | 17602(a)(6) | Consent records | Keep proof of consent 3 years or 1 year after termination, whichever is longer. | same | same | SECONDARY |
| CA-ARL | 17602(b)(1)-(2) | Advance notices | Trial/promo over 31 days: notice 3-21 days before it ends; terms of 1 year+: notice 15-45 days before renewal. | same | same | SECONDARY |
| CA-ARL | 17602(d)(1), (d)(3) | Online cancellation | If signed up online, cancel online at will via a prominent link/button in account settings (or immediate email), without obstruction; authentication allowed. | same | same | SECONDARY |
| CA-ARL | 17602(e) | Save offers | Retention offers allowed only with a "click to cancel" link shown at the same time; process cancellation promptly. | same | same | SECONDARY |
| CA-ARL | 17602(g)(2) | Price change notice | Notice of fee changes 7-30 days before they take effect, with cancellation info. | same | same | SECONDARY |
| CA-ARL | 17602(h) | Annual reminder | Yearly reminder with product, charge amount/frequency and how to cancel, in the signup medium. | same | same | SECONDARY |
| CA-ARL | 17602(j) | Operative date | Amended rules apply to contracts made, amended or extended on or after 1 Jul 2025. | same | same | SECONDARY |

## 13. EU VAT on digital services (condition: plan sells digital services/subscriptions to EU consumers, B2C)

| source_id | section | title | concrete requirement | condition | url | status |
|---|---|---|---|---|---|---|
| EU-VAT-OSS | place of supply | B2C telecom/broadcasting/electronic (TBE) services | VAT is due where the consumer lives, so capture and keep customer location evidence at checkout. | sells digital services to EU consumers | https://vat-one-stop-shop.ec.europa.eu/one-stop-shop_en | VERIFIED |
| EU-VAT-OSS | non-Union scheme | OSS for non-EU businesses | A business with no EU establishment can register in one member state and file quarterly OSS returns for all EU B2C service sales. | non-EU seller | same | VERIFIED |
| EU-VAT-OSS | EUR 10,000 threshold | Small-seller threshold | Applies only to sellers established in one EU member state; non-EU sellers can't use it. | EU-established seller | same | VERIFIED |
| EU-VAT-OSS | merchant of record | Alternative | Using a merchant-of-record payment provider moves VAT collection to that provider (not read on a source page). | sells to EU consumers | (not read) | UNVERIFIED |

---

## Candidate slots and companion rules

Each rule reads "if the plan has X, it needs Y". Source rows are cited by source_id + section.

### Data-classification slot (every entity field gets a sensitivity tag)
- Companion: if any field is tagged PHI and the plan serves a covered entity -> require the HIPAA bundle below. Sources: HIPAA-PR 164.502(b); AWS-WAF SEC 7; AZ-WAF-SE SE:03; SOC2-TSC C1.1.

### HIPAA bundle (condition: health data for a covered entity or BA)
- `compliance.hipaa.baa`: BAA with customer and with every subprocessor touching ePHI (hosting, email, LLM vendor, logging). Sources: HIPAA-PR 164.504(e)(2)(ii)(A)-(J); HIPAA-SR 164.314(a)(2)(i)(A)-(C).
- `security.unique_ids` + `security.break_glass` + `security.session_timeout`: Sources: HIPAA-SR 164.312(a)(2)(i)-(iii).
- `security.encryption_at_rest/in_transit`: treat as required (addressable today, required in NPRM). Sources: HIPAA-SR 164.312(a)(2)(iv), (e)(2)(ii); HIPAA-NPRM.
- `observability.audit_log` for every ePHI read/write, reviewed regularly. Sources: HIPAA-SR 164.312(b), 164.308(a)(1)(ii)(D).
- `roles.min_necessary`: each role lists which PHI fields it sees. Source: HIPAA-PR 164.502(b), 164.514(d).
- `reliability.backup + dr_plan + emergency_mode`. Source: HIPAA-SR 164.308(a)(7)(ii)(A)-(C).
- `incident.breach_process`: 4-factor assessment, 60-day notices, HHS/media thresholds, BA-to-CE notice. Sources: HIPAA-BN 164.402-164.414.
- `docs.retention = 6 years` for security policies and assessments. Source: HIPAA-SR 164.316(b)(2)(i).
- `security.mfa` (NPRM-ready). Source: HIPAA-NPRM.

### SMS / phone notification channel (condition: notifications include SMS or automated calls)
- `notifications.sms.consent_type` per message type (transactional vs marketing), with marketing requiring written consent and a "not a condition of purchase" line. Sources: FCC-TCPA 64.1200(a)(2), (f)(9); CTIA-MPBP 5.1.
- `entity.sms_consent_record` (number, timestamp, wording, campaign, IP, source). Sources: CTIA-MPBP 5.1.2; TCPA 227(b)(3).
- `notifications.sms.opt_out`: STOP and synonyms, case-insensitive, one non-marketing confirmation, honored within 10 business days (build: immediately). Sources: CTIA-MPBP 5.1.3; FCC-TCPA 64.1200(a)(10)-(a)(12).
- `notifications.sms.quiet_hours` 8am-9pm recipient local time for marketing; needs recipient time zone field. Source: FCC-TCPA 64.1200(c)(1).
- `notifications.sms.dnc`: internal DNC list kept 5 years; national DNC scrub for marketing. Sources: FCC-TCPA 64.1200(c)(2), (d)(3), (d)(6).
- `notifications.sms.welcome_message` with program name, frequency, fees, HELP, STOP. Source: CTIA-MPBP 5.1.2.1.
- `integrations.sms_provider.10dlc_registration` (brand + campaign) before launch. Source: 10DLC.
- `jobs.carrier_deactivation_sync` (daily). Source: CTIA-MPBP 5.1.5.

### Enterprise B2B readiness (condition: target customers include enterprises / security questionnaires)
- `compliance.soc2.scope`: Security always; pick A1/C1/PI1/P from features (uptime promises -> A1; customer confidential data -> C1; processing correctness promises -> PI1; personal data -> P). Source: SOC2-TSC.
- Companions mapping SOC 2 to existing slots: access reviews (CC6.2-CC6.3), change management via PR review + CI (CC8.1), incident response (CC7.3-CC7.5), vendor list with risk review (CC9.2), backups + restore tests (A1.2-A1.3), retention + disposal (C1.2, P4.2-P4.3).

### Secure development lifecycle slot (all plans)
- `sdlc.security_requirements`, `sdlc.threat_model`, `sdlc.dependency_policy`, `sdlc.code_review`, `sdlc.sast/dast`, `sdlc.secure_defaults`, `sdlc.vuln_disclosure_policy` (security.txt / VDP page), `sdlc.root_cause_review`. Sources: SSDF-1.1 PO.1, PW.1, PW.4, PW.7, PW.8, PW.9, RV.1.3, RV.3; AWS-WAF SEC 11; AZ-WAF-SE SE:02, SE:11.
- `release.integrity`: signed artifacts / SBOM. Condition: plan distributes software (mobile app, CLI, SDK). Sources: SSDF-1.1 PS.2, PS.3.
- `release.update_robustness`: rollback-safe updates. Source: SSDF-1.2-IPD PS.4 (draft).
- `testing.weakness_checklist`: one test per applicable Top 25 CWE, filtered by plan features (uploads -> CWE-434; URL fetching/webhooks/AI tools -> CWE-918; DB -> CWE-89; roles -> CWE-862/863/269; AI code exec -> CWE-94). Sources: CWE-TOP25-2026; CWE-TOP25-2025 (CWE-352, CWE-639, CWE-770 kept).

### Reliability and operations slots (all deployed plans)
- `reliability.flows[].criticality` -> `reliability.targets` (SLO, RTO, RPO per critical flow). Sources: AZ-WAF RE:02, RE:04; AWS-WAF REL 13 (REL13-BP01); GCP-WAF-REL.
- `reliability.dependencies[]` with quotas, timeouts, retry/backoff+jitter, degradation mode. Sources: AWS-WAF REL 1-5; SRE-27 Failure modes, Client behavior; SRE-AppE System reliability and failover.
- `reliability.backup` with automated, encrypted backups and periodic restore tests. Sources: AWS-WAF REL 9 (REL09-BP01..04); SOC2-TSC A1.2-A1.3; HIPAA-SR 164.308(a)(7).
- `ops.observability`: KPIs, app/UX/dependency telemetry, tracing, alerts; "monitor the monitoring"; alerts for money events. Sources: AWS-WAF OPS 4, REL 6; SRE-AppE Monitoring and server management; AZ-WAF-OE OE:07.
- `ops.deploy`: staged/canary rollout, feature flags, automated rollback. Sources: AWS-WAF OPS 6; SRE-27 Techniques; AZ-WAF-OE OE:11.
- `ops.readiness_review` (PRR gate before launch): runbooks, playbooks, support plan, capacity estimate incl. launch spike, load test. Sources: AWS-WAF OPS 7; SRE-32 PRR; SRE-AppE Volume estimates; SRE-27 Capacity planning.
- `ops.incident` + `ops.postmortem`. Sources: AWS-WAF SEC 10, REL 12; AZ-WAF-SE SE:12; GCP-WAF-REL postmortems.
- `cost.budget_alerts` + cost attribution tags. Source: AWS-WAF COST 3.

### User-generated content / moderation slot (condition: users post content others can see)
- For EU users: `moderation.report_form` (reason, URL, reporter email, good-faith box), `moderation.receipt_and_decision_notice`, `moderation.statement_of_reasons` to the affected user, `terms.moderation_policy` (machine-readable), `contact.single_point`. Sources: DSA Art. 12, 14, 16, 17.
- Plus, when the plan is an online platform and not micro/small: `moderation.appeals` (6-month window, human-supervised), `moderation.trusted_flagger_priority`, `moderation.repeat_offender_suspension` policy, no manipulative UI, minors protections, yearly transparency report. Sources: DSA Art. 15, 19, 20, 22, 23, 25, 28.
- For UK users: illegal-content risk assessment, children's access assessment, reporting/removal system, terms stating age-limit enforcement. Source: UK-OSA.
- Entity companions: `ModerationNotice`, `ModerationDecision` (measure, ground, automated?, redress), `Appeal`.

### US privacy and breach slots (condition: US users)
- `privacy.us_states`: honor the CCPA-style rights set nationwide, honor GPC/universal opt-out signals, DPIA for targeted ads/profiling/sensitive data. Source: IAPP-STATES (per-state detail UNVERIFIED).
- `incident.breach_notice_us`: notify within 30 days (shortest state deadline), AG notice where required, encryption safe harbor noted. Sources: NCSL-BREACH; PRC-BREACH.

### Mobile age slot (condition: iOS/Android app)
- `mobile.age_rating`: Apple questionnaire (incl. AI chatbot content) + Google IARC questionnaire; re-answer on content change. Sources: APPLE-AGE ks775ehf; GOOGLE-IARC.
- `mobile.age_signals`: if distributed in Texas/Utah/Louisiana (or Brazil/AU/SG for 18+): integrate Declared Age Range API, Significant Change API, consent-revoked notifications; Google equivalent UNVERIFIED. Sources: APPLE-AGE 2ezb6jhj, f5zj08ey; TX-SB2420.

### Subscription / billing UX slot (condition: recurring billing or free trial)
- `billing.subscription.disclosure` before purchase; `billing.subscription.consent_record` (3 yrs / 1 yr post-termination); `billing.subscription.acknowledgment_email`; `billing.subscription.cancel_online` (settings button, no obstruction, save offer only beside a cancel link); `jobs.renewal_reminders` (trial end 3-21 days, annual term 15-45 days, yearly reminder, price change 7-30 days). Sources: CA-ARL 17602(a)-(h); FTC-DARK III; DSA Art. 25(3).
- `ux.dark_pattern_review`: check every pricing, checkout, consent and cancel screen against the FTC appendix. Source: FTC-DARK I-IV, Appendix A.

### EU VAT slot (condition: selling digital services to EU consumers)
- `billing.tax.eu_vat`: collect customer country evidence, charge destination VAT, register for non-Union OSS (or use a merchant of record). Source: EU-VAT-OSS.
