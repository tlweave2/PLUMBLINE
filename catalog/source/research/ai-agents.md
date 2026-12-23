# AI-feature requirements and keeping coding agents on plan

Researched 2026-12-22 for the onplan requirements database. Two parts:
Part 1 is the conditional pack for plans that include an AI feature. Part 2 is how slot values and milestone checks must be worded so coding agents (Claude Code, Codex, Kiro, Spec Kit users) can act on them and a program can check them.

**Status values**
- `VERIFIED (file)`: read in the raw source file downloaded from the publisher's repo.
- `VERIFIED (page)`: read on the publisher's own page (through a fetch that summarises; wording is paraphrased, ids and titles were asked for verbatim).
- `UNVERIFIED`: not read on the source itself (title known from another page, or from memory). Do not ship these without a re-read.

**Overlap with earlier files.** `public-repos.md` §4 and §10 already list OWASP LLM Top 10 2026 titles and 14 candidate `ai.*` slots. This file confirms those, adds the mitigation numbers, and adds the Agentic Top 10, NIST, SAIF, ATLAS, provider policies and the EU dates. `agent-file-templates/GUIDANCE.md` [A1–A3, O1–O4] already covers which agent file each tool reads, what goes in it, hooks, ExecPlans; Part 2 adds only what is missing there.

---

## Source register

| source_id | title | publisher / date | url | status |
|---|---|---|---|---|
| OWASP-LLM26 | OWASP GenAI LLM Top 10 2026 (entries `2026/final/LLM0x_*.md`) | OWASP GenAI Security Project, published 2026-08-04, CC BY-SA 4.0 | https://github.com/GenAI-Security-Project/GenAI-LLM-Top10/tree/main/2026/final | VERIFIED (file) — all 10 files downloaded from raw.githubusercontent.com |
| OWASP-LLM-OLD | Legacy repo README, says it is an archive and points to the repo above; 2025 = archived release | OWASP | https://github.com/OWASP/www-project-top-10-for-large-language-model-applications | VERIFIED (file) |
| OWASP-ASI26 | OWASP Top 10 for Agentic Applications for 2026 | OWASP GenAI, 2025-12-09 | https://genai.owasp.org/resource/owasp-top-10-for-agentic-application ; entries at https://genai.owasp.org/agentic-applications-2026/ | VERIFIED (page) for the 10 titles and for mitigations of ASI01, 02, 03, 05, 06; ASI04, 07–10 mitigations UNVERIFIED (PDF fetch failed) |
| NIST-RMF | AI Risk Management Framework 1.0 (NIST AI 100-1) | NIST, Jan 2023 | https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.100-1.pdf | VERIFIED (page) — subcategory text read from the PDF |
| NIST-GAI | Generative AI Profile (NIST AI 600-1) | NIST, Jul 2024 | https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.600-1.pdf | VERIFIED (page) — 12 risks and the action ids below; first 100k of 120k chars read |
| SAIF | Google Secure AI Framework: Risks page and Risk Map | Google | https://saif.google/secure-ai-framework/risks ; https://saif.google/secure-ai-framework/saif-map | VERIFIED (page) |
| ATLAS | MITRE ATLAS data, v6 format, release 2026.11 (modified 2026-11-27) | MITRE | https://github.com/mitre-atlas/atlas-data/blob/main/dist/v6/ATLAS-2026.11.yaml | VERIFIED (file). Note: `dist/ATLAS.yaml` (v5.6.0) is deprecated; use `dist/ATLAS-latest.yaml` → v6 |
| ANT-AUP | Anthropic Usage Policy | Anthropic; page shows "Dec 8, 2026" | https://www.anthropic.com/legal/aup | VERIFIED (page) |
| ANT-AUP-NEWS | "2026 Usage Policy update" (says it takes effect November 12) | Anthropic | https://www.anthropic.com/news/2026-usage-policy-update | VERIFIED (page). Date conflict with ANT-AUP's "Dec 8, 2026"; treat the AUP page as current |
| ANT-LAUNCH | "I'm planning to launch a product using the Claude API…" | Anthropic Help Center | https://support.claude.com/en/articles/8241216 | VERIFIED (page) |
| ANT-SAFE | "API Safeguards Tools" | Anthropic Help Center | https://support.claude.com/en/articles/9199617-api-safeguards-tools | VERIFIED (page) |
| ANT-MINORS | "Responsible Use of Anthropic's Models: Guidelines for Organizations Serving Minors" | Anthropic Help Center | https://support.claude.com/en/articles/9307344 | VERIFIED (page) |
| ANT-JB | "Mitigate jailbreaks and prompt injections" | Claude Platform docs | https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/mitigate-jailbreaks | VERIFIED (file) — `.md` version downloaded |
| ANT-HALL | "Reduce hallucinations" | Claude Platform docs | https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations | VERIFIED (file) |
| ANT-RL | "Rate limits" (spend limits, workspace limits, headers) | Claude Platform docs | https://platform.claude.com/docs/en/api/rate-limits | VERIFIED (file) |
| ANT-RET | "API and data retention" | Claude Platform docs | https://platform.claude.com/docs/en/manage-claude/api-and-data-retention | VERIFIED (file) |
| OAI-SBP | "Safety best practices" | OpenAI API docs | https://developers.openai.com/api/docs/guides/safety-best-practices | VERIFIED (page) |
| OAI-UP | OpenAI Usage Policies, effective 2026-12-17 | OpenAI | https://openai.com/policies/usage-policies/ | VERIFIED (page) |
| OAI-DATA | "Data controls in the OpenAI platform" | OpenAI API docs | https://developers.openai.com/api/docs/guides/your-data | VERIFIED (page) |
| GEM-TERMS | Gemini API Additional Terms of Service (effective 2026-03-23, updated 2026-04-28) | Google | https://ai.google.dev/gemini-api/terms | VERIFIED (page) |
| GEM-PUP | Generative AI Prohibited Use Policy (last modified 2024-12-17) | Google | https://policies.google.com/terms/generative-ai/use-policy | VERIFIED (page) |
| GEM-SAFE | Gemini API "Safety and factuality guidance" | Google | https://ai.google.dev/gemini-api/docs/safety-guidance | VERIFIED (page) |
| EU-AIA-50 | EU AI Act Art. 50 (marked "amended" by the Digital Omnibus) | artificialintelligenceact.eu (consolidated text site) | https://artificialintelligenceact.eu/article/50/ | VERIFIED (page) |
| EU-AIA-5 | EU AI Act Art. 5 | artificialintelligenceact.eu | https://artificialintelligenceact.eu/article/5/ | VERIFIED (page) |
| EP-OMNIBUS | EP press release "AI Act: EP approves simplification measures and 'nudifier' app ban" (16 Jun 2026) | European Parliament | https://www.europarl.europa.eu/news/en/press-room/20260611IPR45207/ai-act-ep-approves-simplification-measures-and-nudifier-app-ban | VERIFIED (page). Council final sign-off reported by law-firm pages (Jul 2026), not read on a Council page: UNVERIFIED |
| ANT-BEA | "Building effective agents" (2024-12-19) | Anthropic Engineering | https://www.anthropic.com/engineering/building-effective-agents | VERIFIED (page) |
| CC-BP | "Best practices for Claude Code" (anthropic.com/engineering/claude-code-best-practices now serves the same content) | Anthropic | https://code.claude.com/docs/en/best-practices | VERIFIED (page) |
| AGENTSMD | AGENTS.md open format | agents.md | https://agents.md/ | VERIFIED (page) |
| CODEX-BP | Codex "Best practices" (old developers.openai.com/codex/learn/best-practices now 302-redirects here) | OpenAI | https://learn.chatgpt.com/guides/best-practices | VERIFIED (page). GUIDANCE.md [O3] still cites the old URL |
| SK-SPEC / SK-PLAN / SK-TASKS / SK-CONST / SK-CHK | Spec Kit templates `templates/spec-template.md`, `plan-template.md`, `tasks-template.md`, `constitution-template.md`, `checklist-template.md` | GitHub, github/spec-kit main | https://github.com/github/spec-kit/tree/main/templates | VERIFIED (file) |
| SK-CMD-* | Spec Kit command prompts `templates/commands/{specify,clarify,analyze,tasks,implement}.md` | GitHub | https://github.com/github/spec-kit/tree/main/templates/commands | VERIFIED (file) |
| KIRO-FS / KIRO-RF / KIRO-BP | Kiro docs: Feature Specs; Requirements-First; Specs best practices | Kiro (AWS) | https://kiro.dev/docs/specs/feature-specs/ ; https://kiro.dev/docs/specs/feature-specs/requirements-first/ ; https://kiro.dev/docs/specs/best-practices/ | VERIFIED (page) |
| EARS | Easy Approach to Requirements Syntax (Mavin et al., RE'09) | Wikipedia summary of the paper | https://en.wikipedia.org/wiki/Easy_Approach_to_Requirements_Syntax | VERIFIED (page) — secondary source for a published method |
| ISO-29148 | ISO/IEC/IEEE 29148 "characteristics of individual requirements" | ISO (paywalled) | n/a | UNVERIFIED — preview PDF fetch failed; terms below are from memory |

---

# PART 1 — Apps that have an AI feature (conditional pack)

Trigger: the plan contains at least one `ai_feature` node (any LLM, generative, or agent capability).

## 1.1 OWASP GenAI LLM Top 10 2026 (titles confirmed; mitigation numbers as in the files)

| source_id | section | title | concrete requirement (one line, our words) | url | status |
|---|---|---|---|---|---|
| OWASP-LLM26 | LLM01:2026 intro | Prompt Injection | Plan must assume injection cannot be prevented; design to bound blast radius, not only to block | https://github.com/GenAI-Security-Project/GenAI-LLM-Top10/blob/main/2026/final/LLM01_PromptInjection.md | VERIFIED (file) |
| OWASP-LLM26 | LLM01 #1 | Constrain role in system prompt | System prompt states allow/deny scope declaratively; counted as a partial control only | same | VERIFIED (file) |
| OWASP-LLM26 | LLM01 #2 | Strict output schema | Every model response validated structurally in app code (not a second LLM) before anything acts on it | same | VERIFIED (file) |
| OWASP-LLM26 | LLM01 #3 | Filter every modality | Images (OCR), audio (transcribe), structured data filtered, not just text | same | VERIFIED (file) |
| OWASP-LLM26 | LLM01 #4 | Credentials outside the model | Credentials and state-changing power live in app code; a deterministic policy re-checks each privileged call | same | VERIFIED (file) |
| OWASP-LLM26 | LLM01 #5 | Strip invisible characters | Strip U+E0000–E007F, U+FE00–FE0F, U+200B/C/D, U+2060 at every ingest and render boundary | same | VERIFIED (file) |
| OWASP-LLM26 | LLM01 #6 | Separate provenance channel | External content goes through a separate, provenance-labelled channel | same | VERIFIED (file) |
| OWASP-LLM26 | LLM01 #7 | Human confirmation | Privileged, irreversible or externally visible actions need confirmation showing the exact rendered action | same | VERIFIED (file) |
| OWASP-LLM26 | LLM01 #8 | Rule of Two | A component with untrusted input + sensitive data + state change/external comms needs per-action human approval | same | VERIFIED (file) |
| OWASP-LLM26 | LLM01 #9 | Memory writes privileged | Log causing prompt, classify, approve instruction-bearing memories before they persist | same | VERIFIED (file) |
| OWASP-LLM26 | LLM01 #10 | Pin MCP/tool packages | Pin, sign, verify MCP servers and tools; audit tool descriptions for hidden instructions | same | VERIFIED (file) |
| OWASP-LLM26 | LLM01 #11 | Adaptive testing | Red-team with attackers who know the defence; baseline with AgentDojo/JailbreakBench | same | VERIFIED (file) |
| OWASP-LLM26 | LLM02:2026 Tier 1 #2 | Sensitive Information Disclosure — minimise context | Send only task-required fields to the provider; no auto-append of full records | .../LLM02_SensitiveInformationDisclosure.md | VERIFIED (file) |
| OWASP-LLM26 | LLM02 Tier 1 #3 | Authorise before retrieval | Document/chunk-level authorisation inside the index query; per-tenant index for sensitive data | same | VERIFIED (file) |
| OWASP-LLM26 | LLM02 Tier 1 #4 | System-prompt hygiene | No secrets, credentials or regulated data in system prompts | same | VERIFIED (file) |
| OWASP-LLM26 | LLM02 Tier 1 #6 | Query budgets | Per-user and per-session query budgets on sensitive endpoints | same | VERIFIED (file) |
| OWASP-LLM26 | LLM02 Tier 1 #7 | Ops hygiene / no-train | Scrub logs and traces before APM; enforce provider no-train/no-retain technically, not by policy text | same | VERIFIED (file) |
| OWASP-LLM26 | LLM02 Tier 2 #11 | Reasoning traces | Classify/redact reasoning traces; never log raw traces to open observability | same | VERIFIED (file) |
| OWASP-LLM26 | LLM02 Tier 3 #19 | Disclosure incident playbook | Playbook scoped by data class and subject, covering breach-notice duties (GDPR, HIPAA, EU AI Act) | same | VERIFIED (file) |
| OWASP-LLM26 | LLM03:2026 #1–#4 | Excessive Agency — minimise | Fewest tools, least functionality per tool, no open-ended tools (shell, fetch URL), least permissions | .../LLM03_ExcessiveAgency.md | VERIFIED (file) |
| OWASP-LLM26 | LLM03 #5 | Execute in user's context | Tool calls run with the acting user's authorisation scope | same | VERIFIED (file) |
| OWASP-LLM26 | LLM03 #6 | Require user approval | High-impact actions approved by a human | same | VERIFIED (file) |
| OWASP-LLM26 | LLM03 #7 | Complete mediation | Authorisation decided in code/policy, never by the LLM | same | VERIFIED (file) |
| OWASP-LLM26 | LLM03 #8–#9 | Monitor; rate-limit tools | Log tool use; thresholds + circuit breakers on tool invocation | same | VERIFIED (file) |
| OWASP-LLM26 | LLM04:2026 #1, #4, #5 | Supply Chain | Vet providers incl. T&Cs/privacy policy and re-check on change; keep AIBOM/ML-SBOM; models only from verifiable sources | .../LLM04_SupplyChain.md | VERIFIED (file) |
| OWASP-LLM26 | LLM05:2026 #3, #9 | Data and Model Poisoning | RAG trust boundaries and source scoring; human oversight + rate limits on feedback-driven retraining | .../LLM05_DataModelPoisoning.md | VERIFIED (file) |
| OWASP-LLM26 | LLM06:2026 #1 | Unbounded Consumption — limits | Rate limits in tokens/min, tokens/day and est. cost per request, plus input-size checks | .../LLM06_UnboundedConsumption.md | VERIFIED (file) |
| OWASP-LLM26 | LLM06 #2 | Hard spending caps | Non-overridable caps per key/user/team/account that halt inference (not alerts) | same | VERIFIED (file) |
| OWASP-LLM26 | LLM06 #5 | Graceful degradation | Keep partial function under load | same | VERIFIED (file) |
| OWASP-LLM26 | LLM06 #9 | Agentic circuit breakers | Step, recursion-depth, time and per-run cost limits; state hashing to spot loops | same | VERIFIED (file) |
| OWASP-LLM26 | LLM07:2026 #1–#3, #6, #9 | Misinformation | Ground claims; claim-check-act; validate tool args/state; mandatory structured fields; mark verified vs assumed | .../LLM07_Misinformation.md | VERIFIED (file) |
| OWASP-LLM26 | LLM08:2026 #1–#3 | Hidden Context Exposure | Assume system prompt is visible to users; no secrets in it; authz enforced outside the LLM | .../LLM08_HiddenContextExposure.md | VERIFIED (file) |
| OWASP-LLM26 | LLM09:2026 #1, #3, #5 | Vector and Embedding Weaknesses | Tenant scope inside the index query (server-side); segregate trust tiers by index; delete embeddings when source is deleted | .../LLM09_VectorAndEmbeddingWeaknesses.md | VERIFIED (file) |
| OWASP-LLM26 | LLM10:2026 #1, #3–#6 | Improper Output Handling | Treat model as untrusted user; context-aware encoding; parameterised queries; strict CSP | .../LLM10_ImproperOutputHandling.md | VERIFIED (file) |
| OWASP-LLM26 | LLM10 #8–#9 | Control chars; auto-render | Strip ANSI/control bytes before terminals/logs; disable auto-render of Markdown images, link previews, iframes by default | same | VERIFIED (file) |

Note: ASI05 below cites "LLM05:2025" for output handling; in 2026 numbering that is **LLM10:2026**. A program mapping ids across editions needs a 2025→2026 table.

## 1.2 OWASP Top 10 for Agentic Applications for 2026 (ASI)

| source_id | section | title | concrete requirement (one line, our words) | url | status |
|---|---|---|---|---|---|
| OWASP-ASI26 | ASI01 #1, #3, #4 | Agent Goal Hijack | All NL inputs untrusted; system prompt locked and changed only via config management + approval; validate intent before high-impact actions and log goal shifts | https://genai.owasp.org/agentic-applications-2026/asi01-agent-goal-hijack/ | VERIFIED (page) |
| OWASP-ASI26 | ASI01 #6–#8 | Agent Goal Hijack | Sanitise every connected source (RAG, email, invites, files, browsing, peer agents); baseline monitoring; red-team goal override and test rollback | same | VERIFIED (page) |
| OWASP-ASI26 | ASI02 #1, #2 | Tool Misuse and Exploitation | Per-tool permissions, data scope, rate limit and allowed network destinations; auth per call; preview + approval for destructive actions | https://genai.owasp.org/agentic-applications-2026/asi02-tool-misuse-and-exploitation/ | VERIFIED (page) |
| OWASP-ASI26 | ASI02 #3–#8 | Tool Misuse and Exploitation | Sandbox + egress allowlist; check planner output against policy; budgets that auto-throttle; short-lived session creds; version-pinned tool names; tamper-evident tool logs | same | VERIFIED (page) |
| OWASP-ASI26 | ASI03 #1–#4 | Identity & Privilege Abuse | Short-lived, task-scoped creds; own identity per agent; clear state between tasks; re-check each privileged step centrally; human approval for irreversible | https://genai.owasp.org/agentic-applications-2026/asi03-identity-and-privilege-abuse/ | VERIFIED (page) |
| OWASP-ASI26 | ASI03 #7–#8 | Identity & Privilege Abuse | Re-auth on context switch; revoke on idle/anomaly; watch privilege gained through delegation | same | VERIFIED (page) |
| OWASP-ASI26 | ASI04 | Agentic Supply Chain Vulnerabilities | (title only; mitigations not read) | https://genai.owasp.org/agentic-applications-2026/asi04-agentic-supply-chain-vulnerabilities/ | UNVERIFIED (mitigations) |
| OWASP-ASI26 | ASI05 #3–#6 | Unexpected Code Execution (RCE) | No `eval` in production agents; run generated code non-root in sandboxed containers with resource/network limits and a working-dir-only FS; separate generation from execution; allowlist for auto-execution | https://genai.owasp.org/agentic-applications-2026/asi05-unexpected-code-execution-rce/ | VERIFIED (page) |
| OWASP-ASI26 | ASI06 #2, #4, #6, #8 | Memory & Context Poisoning | Screen memory writes; accept memory only from authenticated sources; agent can't write its own outputs into trusted memory; expire unverified memory | https://genai.owasp.org/agentic-applications-2026/asi06-memory-context-poisoning/ | VERIFIED (page) |
| OWASP-ASI26 | ASI06 #3, #7 | Memory & Context Poisoning | Separate sessions/tenants (per-tenant namespaces); snapshots for rollback | same | VERIFIED (page) |
| OWASP-ASI26 | ASI07 | Insecure Inter-Agent Communication | (title only) | https://genai.owasp.org/2025/12/09/owasp-top-10-for-agentic-applications-the-benchmark-for-agentic-security-in-the-age-of-autonomous-ai/ | VERIFIED (title) / UNVERIFIED (mitigations) |
| OWASP-ASI26 | ASI08 | Cascading Failures | (title only) | same | VERIFIED (title) / UNVERIFIED (mitigations) |
| OWASP-ASI26 | ASI09 | Human-Agent Trust Exploitation | (title only) | same | VERIFIED (title) / UNVERIFIED (mitigations) |
| OWASP-ASI26 | ASI10 | Rogue Agents | (title only) | same | VERIFIED (title) / UNVERIFIED (mitigations) |

## 1.3 NIST AI RMF 1.0 (AI 100-1) — subcategories that map to plan slots

Trustworthiness characteristics (VERIFIED (page)): valid and reliable; safe; secure and resilient; accountable and transparent; explainable and interpretable; privacy-enhanced; fair with harmful bias managed.

| source_id | section | title (short) | concrete requirement for an app plan | url | status |
|---|---|---|---|---|---|
| NIST-RMF | GOVERN 1.1 | Legal requirements documented | Plan lists AI-specific laws that apply (e.g. EU AI Act Art. 50) | https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.100-1.pdf | VERIFIED (page) |
| NIST-RMF | GOVERN 4.3 | Testing, incident identification, info sharing | Plan names how AI incidents are found and reported | same | VERIFIED (page) |
| NIST-RMF | GOVERN 5.1 | Collect external feedback | Users have a feedback/report path for AI output | same | VERIFIED (page) |
| NIST-RMF | GOVERN 6.1 | Third-party AI risk | Model provider risks (terms, retention, outages) recorded | same | VERIFIED (page) |
| NIST-RMF | MAP 1.1 | Intended purpose and context | Each ai_feature states intended use and users | same | VERIFIED (page) |
| NIST-RMF | MAP 1.5 | Risk tolerance documented | Each ai_feature states acceptable error / harm level | same | VERIFIED (page) |
| NIST-RMF | MAP 2.1 | Tasks and methods defined | What the model does, step by step | same | VERIFIED (page) |
| NIST-RMF | MAP 2.2 | Knowledge limits and human oversight of output | State what the model must not be relied on for and how output is overseen | same | VERIFIED (page) |
| NIST-RMF | MAP 3.5 | Human oversight processes | Which outputs/actions a human reviews | same | VERIFIED (page) |
| NIST-RMF | MAP 5.1 | Likelihood and magnitude of impacts | Rate each AI harm by likelihood and impact | same | VERIFIED (page) |
| NIST-RMF | MEASURE 2.1 | Test sets, metrics, tools documented | Eval set, metric and pass bar written down | same | VERIFIED (page) |
| NIST-RMF | MEASURE 2.5 | Valid and reliable | Pre-launch demonstration that it meets the bar | same | VERIFIED (page) |
| NIST-RMF | MEASURE 2.6 / 2.7 | Safety; security and resilience evaluated | Safety and adversarial tests before launch | same | VERIFIED (page) |
| NIST-RMF | MEASURE 2.10 | Privacy risk examined | Privacy review of prompts/logs/RAG data | same | VERIFIED (page) |
| NIST-RMF | MEASURE 3.3 | End-user problem reporting and appeal | Users can report a bad output and appeal a decision | same | VERIFIED (page) |
| NIST-RMF | MANAGE 2.4 | Supersede, disengage, deactivate | A kill switch to turn the AI feature off | same | VERIFIED (page) |
| NIST-RMF | MANAGE 3.1 | Third-party resources monitored | Monitor the provider (model changes, deprecations) | same | VERIFIED (page) |
| NIST-RMF | MANAGE 4.1 | Post-deployment monitoring | Monitoring plan capturing inputs/outputs and user feedback | same | VERIFIED (page) |
| NIST-RMF | MANAGE 4.3 | Incidents communicated | Who is told when the AI misbehaves, incl. affected users | same | VERIFIED (page) |

## 1.4 NIST AI 600-1 Generative AI Profile

| source_id | section | title | concrete requirement for an app plan | url | status |
|---|---|---|---|---|---|
| NIST-GAI | 2.1 | CBRN Information or Capabilities | Content policy covers weapons uplift where the domain could touch it | https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.600-1.pdf | VERIFIED (page) |
| NIST-GAI | 2.2 | Confabulation | Grounding / "I don't know" behaviour specified | same | VERIFIED (page) |
| NIST-GAI | 2.3 | Dangerous, Violent, or Hateful Content | Output filtering categories listed | same | VERIFIED (page) |
| NIST-GAI | 2.4 | Data Privacy | What personal data enters prompts, logs, RAG | same | VERIFIED (page) |
| NIST-GAI | 2.5 | Environmental Impacts | (usually info only; model size choice) | same | VERIFIED (page) |
| NIST-GAI | 2.6 | Harmful Bias and Homogenization | Bias checks if output affects people | same | VERIFIED (page) |
| NIST-GAI | 2.7 | Human-AI Configuration | Disclosure and over-reliance risks addressed in UX | same | VERIFIED (page) |
| NIST-GAI | 2.8 | Information Integrity | Provenance/labelling of generated content | same | VERIFIED (page) |
| NIST-GAI | 2.9 | Information Security | Prompt injection, data leakage controls | same | VERIFIED (page) |
| NIST-GAI | 2.10 | Intellectual Property | Copyright of inputs/outputs considered | same | VERIFIED (page) |
| NIST-GAI | 2.11 | Obscene, Degrading, and/or Abusive Content | CSAM/NCII blocked | same | VERIFIED (page) |
| NIST-GAI | 2.12 | Value Chain and Component Integration | Third-party model/component risks | same | VERIFIED (page) |
| NIST-GAI | MP-5.1-003 | Disclose GAI use | Consider disclosing GAI use to end users | same | VERIFIED (page) |
| NIST-GAI | GV-1.4-001 | Prevent unlawful content | Mechanisms to prevent CSAM, NCII, other unlawful output | same | VERIFIED (page) |
| NIST-GAI | GV-4.3-002 | Incident report minimum | Incident reports carry system id, date, description, impacts | same | VERIFIED (page) |
| NIST-GAI | GV-1.2-002 / MS-2.7-007 | Pre-deployment and ongoing evaluation; red-teaming | Evaluate capabilities and safeguard robustness before and after launch | same | VERIFIED (page) |
| NIST-GAI | GV-6.2-004 | Monitor third-party GAI | Continuous monitoring of third-party GAI in deployment | same | VERIFIED (page) |

## 1.5 Google SAIF — risks and controls (Risks page)

Responsibility split from the page: **Model Consumer** = app builder (onplan's users). Page says Assurance and Governance controls apply to all risks and are not in the mapping.

| source_id | section | title | concrete requirement (controls named on page) | url | status |
|---|---|---|---|---|---|
| SAIF | Risk 7 (Consumer) | Denial of ML Service | Application Access Management (input filtering, rate limits per Risk Map) | https://saif.google/secure-ai-framework/risks | VERIFIED (page) |
| SAIF | Risk 8 (Consumer) | Model Reverse Engineering | Application Access Management (rate limiting in the app API) | same | VERIFIED (page) |
| SAIF | Risk 9 (Consumer) | Insecure Integrated Component | Agent Permissions | same | VERIFIED (page) |
| SAIF | Risk 10 (Creator+Consumer) | Prompt Injection | Input Validation and Sanitization; Adversarial Training and Testing; Output Validation and Sanitization | same | VERIFIED (page) |
| SAIF | Risk 12 (Creator+Consumer) | Sensitive Data Disclosure | Privacy Enhancing Technologies; User Data Management; Output Validation and Sanitization; Agent Permissions; Agent User Control; Agent Observability | same | VERIFIED (page) |
| SAIF | Risk 13 | Inferred Sensitive Data | Training Data Management; Output Validation and Sanitization | same | VERIFIED (page) |
| SAIF | Risk 14 (Consumer) | Insecure Model Output | Output Validation and Sanitization | same | VERIFIED (page) |
| SAIF | Risk 15 (Consumer) | Rogue Actions | Agent Permissions; Agent User Control; Agent Observability; Output Validation and Sanitization | same | VERIFIED (page) |
| SAIF | Risks 1–6, 11 | Data Poisoning; Unauthorized Training Data; Model Source Tampering; Excessive Data Handling; Model Exfiltration; Model Deployment Tampering; Model Evasion | Mostly Creator-side; relevant to app builders only if they fine-tune or self-host | same | VERIFIED (page) |
| SAIF | "six core elements" | — | Not shown on the pages read | https://saif.google/secure-ai-framework/saif-map | UNVERIFIED |

## 1.6 MITRE ATLAS (release 2026.11)

Tactics (VERIFIED (file)): AML.TA0000 AI Model Access; TA0001 AI Attack Adaptation; TA0002 Reconnaissance; TA0003 Resource Development; TA0004 Initial Access; TA0005 Execution; TA0006 Persistence; TA0007 Defense Evasion; TA0008 Discovery; TA0009 Collection; TA0010 Exfiltration; TA0011 Impact; TA0012 Privilege Escalation; TA0013 Credential Access; TA0014 Command and Control; TA0015 Lateral Movement.

| source_id | section | title | concrete requirement / why an app plan cares | url | status |
|---|---|---|---|---|---|
| ATLAS | AML.T0051 (.000 Direct, .001 Indirect, .002 Triggered) | LLM Prompt Injection | Threat for every ai_feature; test both direct and indirect | https://github.com/mitre-atlas/atlas-data/blob/main/dist/v6/ATLAS-2026.11.yaml | VERIFIED (file) |
| ATLAS | AML.T0054 | LLM Jailbreak | Content-policy bypass test cases in eval set | same | VERIFIED (file) |
| ATLAS | AML.T0069.002 | Discover LLM System Information: System Prompt | Assume system prompt leaks (pairs with LLM08) | same | VERIFIED (file) |
| ATLAS | AML.T0053 / AML.T0086 / AML.T0101 | AI Agent Tool Invocation; Exfiltration via AI Agent Tool Invocation; Data Destruction via AI Agent Tool Invocation | Tool permission + confirmation slots | same | VERIFIED (file) |
| ATLAS | AML.T0070 / AML.T0071 | RAG Poisoning; False RAG Entry Injection | RAG ingest provenance slot | same | VERIFIED (file) |
| ATLAS | AML.T0080 (.000 Memory) | AI Agent Context Poisoning | Memory-write controls | same | VERIFIED (file) |
| ATLAS | AML.T0077 / AML.T0136 | LLM Response Rendering; Exfiltration via AI User Interface | Output rendering rules (no auto-loaded images/links) | same | VERIFIED (file) |
| ATLAS | AML.T0034 (.000, .001, .002 Agentic Resource Consumption); AML.T0029 | Cost Harvesting; Denial of AI Service | Spend caps and rate limits | same | VERIFIED (file) |
| ATLAS | AML.T0083 / AML.T0098 | Credentials from AI Agent Configuration; AI Agent Tool Credential Harvesting | No credentials in agent config or prompts | same | VERIFIED (file) |
| ATLAS | AML.M0004 | Limit AI Service Query Volume and Rate | Per user/key/tenant rate, burst, concurrency + long-term quotas | same | VERIFIED (file) |
| ATLAS | AML.M0020 | Generative AI Guardrails | Guardrails evaluate prompts, retrieved context, outputs and agent actions | same | VERIFIED (file) |
| ATLAS | AML.M0024 | AI Telemetry Logging and Monitoring | Log security-relevant AI activity with enough context to trace | same | VERIFIED (file) |
| ATLAS | AML.M0029 | Human In-the-Loop for AI Agent Actions | Human approves agent actions; final call by a human | same | VERIFIED (file) |
| ATLAS | AML.M0030 | Restrict AI Agent Tool Invocation on Untrusted Data | Limit tools once untrusted data is in context | same | VERIFIED (file) |
| ATLAS | AML.M0033 | Input and Output Validation for AI Agent Components | Schemas, allowed values, ranges, leakage checks on tool I/O | same | VERIFIED (file) |
| ATLAS | AML.M0036 | Limit AI Workload Resource Consumption | Bound input/output tokens, time; agents: iterations, retries, tool calls, delegation depth | same | VERIFIED (file) |
| ATLAS | AML.M0037 / AML.M0038 | AI Agent Authority Expansion Controls; AI Agent Scope Drift Detection | Max authority granted before runtime; detect drift | same | VERIFIED (file) |
| ATLAS | AML.M0035 | AI Red Team | Red-team before launch | same | VERIFIED (file) |

## 1.7 Model provider policies and developer obligations

### Anthropic

| source_id | section | title | concrete requirement for an app on Claude | url | status |
|---|---|---|---|---|---|
| ANT-AUP | Additional Use Case Guidelines | Consumer-facing chatbots/agents | Disclose to users they are talking to AI, at least at the start of each session or in the interface | https://www.anthropic.com/legal/aup | VERIFIED (page) |
| ANT-AUP | High-risk Use Case Requirements | Human in the loop | In the high-risk areas (incl. legal, medical, finance, credit, insurance, housing; 11 listed) a qualified person reviews the AI recommendation with authority to change it before delivery | same | VERIFIED (page) |
| ANT-AUP | High-risk Use Case Requirements | Disclosure | People receiving high-risk advice/decisions are clearly told AI was used | same | VERIFIED (page) |
| ANT-AUP | Additional Use Case Guidelines | Minors | Minor = under 18 regardless of jurisdiction; products serving minors follow extra guidelines | same | VERIFIED (page) |
| ANT-AUP | Additional Use Case Guidelines | Agentic use | Builder is responsible for actions agents take through tools, browsers, connected systems | same | VERIFIED (page) |
| ANT-AUP-NEWS | 2026 update | Physical/autonomous hardware | Operator can observe and stop; equipment holds a safe state if Claude disconnects | https://www.anthropic.com/news/2026-usage-policy-update | VERIFIED (page) |
| ANT-MINORS | Requirements | Serving under-18s | Age verification, content moderation, monitoring and reporting, educational resources; state COPPA etc. compliance publicly; disclose AI (mandatory) | https://support.claude.com/en/articles/9307344 | VERIFIED (page) |
| ANT-LAUNCH | Steps | Launch checklist | Moderation filter; AI disclosure for external products; professional review before sensitive content reaches consumers | https://support.claude.com/en/articles/8241216 | VERIFIED (page) |
| ANT-SAFE | Basic | User IDs | Store an id with every API call; assign user ids; optionally pass a hashed id in `metadata`; require sign-up; warn/throttle/suspend repeat violators | https://support.claude.com/en/articles/9199617-api-safeguards-tools | VERIFIED (page) |
| ANT-SAFE | Intermediate–Comprehensive | Moderation layers | Restrict to set prompts/corpus; own moderation layer; moderation on prompts before Claude; human review of flagged prompts | same | VERIFIED (page) |
| ANT-JB | Jailbreaks and direct prompt injection | Harmlessness screen | Pre-screen user input with a small model returning structured JSON; input validation; system prompt states how to refuse; throttle/ban repeat offenders | https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/mitigate-jailbreaks | VERIFIED (file) |
| ANT-JB | Indirect prompt injection | Untrusted content placement | Put third-party content only in `tool_result` blocks; label source; state untrusted-content policy in system prompt; JSON-encode untrusted strings; never put your own instructions in tool results | same | VERIFIED (file) |
| ANT-JB | Indirect prompt injection | Least privilege + screening | No unneeded secrets; sandboxed tools; screen tool outputs with a classifier before returning them; red-team with injected documents/emails | same | VERIFIED (file) |
| ANT-JB | Continuous monitoring | Monitor | Regularly analyse outputs for successful injection; refine | same | VERIFIED (file) |
| ANT-HALL | Basic / Advanced | Reduce hallucinations | Allow "I don't know"; extract quotes first for long docs; cite and verify each claim, remove unsupported; best-of-N; restrict to provided documents | https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations | VERIFIED (file) |
| ANT-RL | Spend limits | Monthly cap | Org has a tier spend cap; set your own lower monthly limit; at cap API returns HTTP 429 `rate_limit_error` with **no** `retry-after`; retries fail until next month | https://platform.claude.com/docs/en/api/rate-limits | VERIFIED (file) |
| ANT-RL | Setting lower limits for workspaces | Workspace limits | Per-workspace spend and rate limits (can't exceed org limits); Rate Limits API to set them | same | VERIFIED (file) |
| ANT-RL | Rate limits / Response headers | Token bucket + headers | Handle 429 using `retry-after` and `anthropic-ratelimit-*` headers (requests, input/output tokens) | same | VERIFIED (file) |
| ANT-RET | How Anthropic approaches data retention | No training | Retained API data never used for training without express permission; prompts/outputs not retained by default except Covered Models | https://platform.claude.com/docs/en/manage-claude/api-and-data-retention | VERIFIED (file) |
| ANT-RET | Model-specific data retention requirements | Covered Models | Fable 5.x, Mythos 5.x, Opus 5.6 need 30-day retention (or qualifying ZDR); otherwise 400 `invalid_request_error` | same | VERIFIED (file) |
| ANT-RET | Legacy ZDR | ZDR | ZDR per org via account team; ZDR orgs can't call the API from a browser (CORS rejected) — call from your back end | same | VERIFIED (file) |
| ANT-RET | Retention regardless of arrangement | Flagged content | Even with ZDR, flagged inputs/outputs may be kept up to 2 years; legal holds apply | same | VERIFIED (file) |

### OpenAI

| source_id | section | title | concrete requirement for an app on OpenAI | url | status |
|---|---|---|---|---|---|
| OAI-SBP | Use our free Moderation API | Moderation | Screen inputs/outputs with the Moderation API or own filter | https://developers.openai.com/api/docs/guides/safety-best-practices | VERIFIED (page) |
| OAI-SBP | Adversarial testing | Red-team | Test off-topic and prompt-injection inputs | same | VERIFIED (page) |
| OAI-SBP | Human in the loop (HITL) | HITL | Human review in high-stakes domains and for code, with source material to check against | same | VERIFIED (page) |
| OAI-SBP | Know your customer | KYC | Require sign-up/login; consider card or ID for higher assurance | same | VERIFIED (page) |
| OAI-SBP | Constrain user input and limit output tokens | Limits | Cap input length; cap output tokens (`max_completion_tokens`); prefer validated dropdowns over free text | same | VERIFIED (page) |
| OAI-SBP | Allow users to report issues | Reporting | Public report channel with an owner who responds | same | VERIFIED (page) |
| OAI-SBP | Understand and communicate limitations | Limits disclosure | Tell users about hallucination, bias, offensive output | same | VERIFIED (page) |
| OAI-SBP | Implement safety identifiers | End-user id | Send hashed stable per-user `safety_identifier` (session id for signed-out); Realtime uses `OpenAI-Safety-Identifier` header; `user` deprecated | same | VERIFIED (page) |
| OAI-SBP | Revoke compromised API keys | Key hygiene | Revoke and rotate exposed keys | same | VERIFIED (page) |
| OAI-UP | Empower people / Protect people | High-stakes automation | No automation of high-stakes actions in sensitive areas (education, housing, employment, credit, insurance, legal, medical) without human review | https://openai.com/policies/usage-policies/ | VERIFIED (page) |
| OAI-UP | Keep young people safe | Minors | Never endanger under-18s; no age-inappropriate content to minors | same | VERIFIED (page) |
| OAI-UP | Providing access to our models | Model-access platforms | Letting third parties directly access OpenAI models needs OpenAI's prior approval | same | VERIFIED (page) |
| OAI-UP | AI disclosure | — | Page does not state a general AI-disclosure rule | same | VERIFIED (page) (absence) |
| OAI-DATA | Training | No training | API data not used for training since 2023-03-01 unless opted in | https://developers.openai.com/api/docs/guides/your-data | VERIFIED (page) |
| OAI-DATA | Abuse monitoring | 30-day logs | Abuse-monitoring logs kept up to 30 days; ZDR / Modified Abuse Monitoring by approval only | same | VERIFIED (page) |
| OAI-DATA | Application state | Stored objects | Responses API keeps app state 30 days by default; Assistants/Threads/Vector Stores kept until deleted; plan must delete what it creates | same | VERIFIED (page) |

### Google Gemini

| source_id | section | title | concrete requirement for an app on Gemini API | url | status |
|---|---|---|---|---|---|
| GEM-TERMS | Age Requirements | 18+ / not for minors | Developer 18+; API client must not be directed to or likely accessed by under-18s | https://ai.google.dev/gemini-api/terms | VERIFIED (page) |
| GEM-TERMS | Use Restrictions | Regions / EEA paid only | Only in available regions; for users in EEA, CH, UK use Paid Services only | same | VERIFIED (page) |
| GEM-TERMS | Use Restrictions | No clinical use | No clinical practice or medical advice | same | VERIFIED (page) |
| GEM-TERMS | Unpaid Services | Free tier data use | Free-tier prompts/outputs used to improve products and may be read by human reviewers; send no personal or confidential data | same | VERIFIED (page) |
| GEM-TERMS | Paid Services | Paid data use | Paid prompts not used to improve products; logged for a limited period for abuse/legal | same | VERIFIED (page) |
| GEM-TERMS | Agentic Services | Human confirmation | Builder must not auto-bypass the service's requests for human confirmation | same | VERIFIED (page) |
| GEM-TERMS | Grounding with Google Search/Maps | 30-day storage; own app only | Grounded prompts/outputs stored 30 days; only in apps you own and operate | same | VERIFIED (page) |
| GEM-TERMS | Use of Generated Content | Attribution | Provide attribution where the law requires | same | VERIFIED (page) |
| GEM-PUP | Misinformation, misrepresentation | Provenance | Don't claim generated content was made solely by a human to deceive | https://policies.google.com/terms/generative-ai/use-policy | VERIFIED (page) |
| GEM-SAFE | Steps 1–4 | Safety process | Know risks; block unsafe inputs/filter outputs; adversarial testing; feedback channel and monitoring; use safety settings/filters | https://ai.google.dev/gemini-api/docs/safety-guidance | VERIFIED (page) |

## 1.8 EU AI Act

| source_id | section | title | concrete requirement / date | url | status |
|---|---|---|---|---|---|
| EU-AIA-50 | Art. 50(1) | AI interaction disclosure (providers) | Systems that interact with people must let them know it's AI unless obvious | https://artificialintelligenceact.eu/article/50/ | VERIFIED (page) |
| EU-AIA-50 | Art. 50(2) | Machine-readable marking (providers of generative AI) | Synthetic audio/image/video/text marked machine-readable and detectable, where technically feasible | same | VERIFIED (page) |
| EU-AIA-50 | Art. 50(3) | Emotion recognition / biometric categorisation (deployers) | Inform exposed people | same | VERIFIED (page) |
| EU-AIA-50 | Art. 50(4) | Deepfakes and public-interest text (deployers) | Disclose deepfakes; disclose AI text published on public-interest matters unless human editorial review + responsible publisher | same | VERIFIED (page) |
| EU-AIA-50 | Art. 50(5) | Timing and form | Clear, distinguishable, accessible; no later than first interaction/exposure | same | VERIFIED (page) |
| EU-AIA-50 | Application | Date | Art. 50 applies from **2026-08-02** (Art. 113) | same | VERIFIED (page) |
| EP-OMNIBUS | Digital Omnibus | 50(2) grace | Watermarking for systems placed on market before 2026-08-02 delayed to **2026-12-02** | https://www.europarl.europa.eu/news/en/press-room/20260611IPR45207/ai-act-ep-approves-simplification-measures-and-nudifier-app-ban | VERIFIED (page) |
| EP-OMNIBUS | Digital Omnibus | High-risk dates | Stand-alone high-risk from **2027-12-02**; embedded safety components from **2028-08-02** | same | VERIFIED (page) |
| EU-AIA-5 | Art. 5(1)(a)–(h) | Prohibited practices | Plan must not include: manipulative/subliminal techniques, exploiting vulnerabilities, social scoring, crime prediction by profiling, untargeted face scraping, emotion inference at work/school, sensitive biometric categorisation, real-time remote biometric ID by police (with exceptions). Applies since **2025-02-02** | https://artificialintelligenceact.eu/article/5/ | VERIFIED (page) |
| EU-AIA-5 | Art. 5(1)(ba), (bb) (new) | Intimate imagery / CSAM generation | Ban on generating non-consensual intimate images of identifiable people and CSAM; applies from **2026-12-02** | same | VERIFIED (page) |

---

## Candidate ai_feature slots

Each slot is one fact, required when the plan has an `ai_feature` node unless marked conditional. Slots 1–14 of `public-repos.md` §10 are kept; new ones are marked **new**.

| # | slot | value must state | cites |
|---|---|---|---|
| 1 | `ai.purpose_and_limits` **new** | One-line task the model performs, users it serves, and what it must not be relied on for | NIST-RMF MAP 1.1, MAP 2.1, MAP 2.2 |
| 2 | `ai.pattern` **new** | One of: single call, prompt chain (with gate), routing, parallel, orchestrator-workers, evaluator-optimizer, autonomous agent — and why the simpler one isn't enough | ANT-BEA "Building blocks, workflows, and agents"; "When (and when not) to use agents" |
| 3 | `ai.model_and_provider` | Provider, exact model id, paid/free tier, region | OWASP-LLM26 LLM04 #1; GEM-TERMS Use Restrictions; ANT-RET Model-specific requirements |
| 4 | `ai.provider_data_terms` **new** | Training use (none/opt-in), provider retention (e.g. 30 days abuse logs; 30-day retention for Covered Models), ZDR yes/no, app-state objects the app must delete | ANT-RET; OAI-DATA; GEM-TERMS Paid/Unpaid; OWASP-LLM26 LLM02 T1 #7 |
| 5 | `ai.prompt_sources` | Every input to the prompt: system prompt file, user text, uploads, RAG, tool output, memory — each tagged trusted/untrusted | OWASP-LLM26 LLM01 #3, #6; ASI01 #1, #6; ANT-JB Indirect |
| 6 | `ai.system_prompt_contents` | What the system prompt holds; assert no secrets, credentials, roles or regulated data; prompt versioned and changed only through review | OWASP-LLM26 LLM02 T1 #4, LLM08 #1; ASI01 #3 |
| 7 | `ai.untrusted_input_handling` | For each untrusted source: delivered in `tool_result`/separate channel, JSON-encoded, invisible chars stripped, screened by classifier | ANT-JB Indirect; OWASP-LLM26 LLM01 #5, #6; ATLAS AML.M0020 |
| 8 | `ai.content_filter` | Input screen + output filter, categories blocked (incl. CSAM/NCII), provider moderation used | ANT-JB harmlessness screen; OAI-SBP Moderation; GEM-SAFE step 2; NIST-GAI GV-1.4-001 |
| 9 | `ai.output_schema_and_validation` | JSON schema for output; validated in code before use; context-aware encoding per sink; no auto-render of images/links | OWASP-LLM26 LLM01 #2, LLM10 #3–#9; ATLAS AML.M0033 |
| 10 | `ai.tools` (conditional: tools) | Each tool: name+version, operations allowed, data scope, network destinations, runs as acting user, short-lived creds | OWASP-LLM26 LLM03 #1–#5; ASI02 #1, #6, #7; ASI03 #1 |
| 11 | `ai.authorization_outside_model` | Statement that every privileged action is authorised in code/policy, re-checked per step | OWASP-LLM26 LLM03 #7, LLM08 #3, LLM01 #4; ASI03 #3 |
| 12 | `ai.human_confirmation` | List of actions needing user approval; confirmation shows exact action (preview of change) | OWASP-LLM26 LLM01 #7, LLM03 #6; ASI02 #2; ATLAS AML.M0029; GEM-TERMS Agentic Services |
| 13 | `ai.rule_of_two_check` | Per component: untrusted input? sensitive data? state change/external comms? If all three → per-action approval | OWASP-LLM26 LLM01 #8; ATLAS AML.M0030 |
| 14 | `ai.high_risk_human_review` (conditional: legal, medical, finance, credit, insurance, housing, employment, education) | Qualified reviewer role with authority to change the output before delivery | ANT-AUP High-risk; OAI-UP high-stakes automation; OAI-SBP HITL |
| 15 | `ai.code_execution` (conditional) | Sandbox (container, non-root, resource/network limits, working-dir FS), no `eval`, allowlist for auto-run | ASI05 #3–#6; OWASP-LLM26 LLM03 #3 |
| 16 | `ai.retrieval_authz` (conditional: RAG) | Tenant/permission filter inside the index query; trust-tier index separation; delete embeddings with source | OWASP-LLM26 LLM02 T1 #3, LLM09 #1, #3, #5 |
| 17 | `ai.memory` (conditional: persistent memory) | What is stored, who can write, screening, no self-writes of outputs, expiry, rollback snapshot | OWASP-LLM26 LLM01 #9; ASI06 #2, #6–#8 |
| 18 | `ai.rate_limits` | Per user/session: requests and tokens per minute/day, max input size, max output tokens | OWASP-LLM26 LLM06 #1; OAI-SBP Constrain input; ATLAS AML.M0004, AML.M0036 |
| 19 | `ai.spend_cap` | Hard cap per user/tenant/month that halts calls, plus provider-side spend limit (Anthropic workspace/org limit) | OWASP-LLM26 LLM06 #2; ANT-RL Spend limits, Workspace limits |
| 20 | `ai.agent_loop_limits` (conditional: agent) | Max steps, recursion depth, wall time, cost per run; loop detection | OWASP-LLM26 LLM06 #9; ANT-BEA Agents (stopping conditions); ATLAS AML.M0036 |
| 21 | `ai.provider_failure` **new** | Behaviour on 429 (honour `retry-after`; spend-cap 429 has none → stop, don't retry), 5xx/timeout, model deprecation; user-facing message; degrade path | ANT-RL Response headers, Reaching your spend cap; OWASP-LLM26 LLM06 #5; NIST-RMF MANAGE 3.1 |
| 22 | `ai.kill_switch` **new** | Flag that disables the AI feature without a deploy; who may flip it | NIST-RMF MANAGE 2.4 |
| 23 | `ai.disclosure` | Where/when users are told it's AI (session start or persistent UI); high-risk outputs labelled as AI-produced | ANT-AUP chatbots, High-risk; ANT-MINORS; EU-AIA-50(1), (5); NIST-GAI MP-5.1-003 |
| 24 | `ai.content_marking` (conditional: generates media/public text, EU users) | Machine-readable marking method; deepfake label; dates 2026-08-02 / 2026-12-02 | EU-AIA-50(2), (4); EP-OMNIBUS; GEM-PUP provenance line |
| 25 | `ai.age_policy` **new** | Minimum user age; if under-18s possible: age assurance, extra moderation, provider allows it? (Gemini API: no) | ANT-AUP minors; ANT-MINORS; GEM-TERMS Age; OAI-UP young people |
| 26 | `ai.end_user_id` **new** | Hashed stable user id sent to provider (`metadata` for Claude, `safety_identifier` for OpenAI) and stored with each call | ANT-SAFE Basic; OAI-SBP safety identifiers |
| 27 | `ai.abuse_handling` **new** | Warn → throttle → suspend thresholds for repeat violators; human review of flagged prompts | ANT-SAFE Basic, Comprehensive; ANT-JB repeat offenders |
| 28 | `ai.user_reporting` **new** | In-product "report this output" + owner + response time; appeal for decisions | OAI-SBP Allow users to report; NIST-RMF GOVERN 5.1, MEASURE 3.3; GEM-SAFE step 4 |
| 29 | `ai.logging_and_retention` | What is logged (prompt, output, tool calls, user id, model id), scrubbing before APM, reasoning traces redacted, retention period, who can read | OWASP-LLM26 LLM02 T1 #7, T2 #11; LLM03 #8; ATLAS AML.M0024; ASI02 #8 |
| 30 | `ai.grounding` | Allowed knowledge sources; "I don't know" behaviour; citations required; verify-then-act | ANT-HALL; OWASP-LLM26 LLM07 #1–#2, #9; NIST-GAI 2.2 |
| 31 | `ai.eval_set` | Path to eval cases incl. normal, adversarial (direct + indirect injection, jailbreak), and domain-failure cases; metric; pass bar; run in CI with stub model by default | NIST-RMF MEASURE 2.1, 2.5–2.7; OWASP-LLM26 LLM01 #11; ANT-JB red-team; OAI-SBP Adversarial testing; ATLAS AML.T0051, AML.T0054 |
| 32 | `ai.third_party_tools` (conditional: MCP/plugins) | Pinned versions + hashes, description audit | OWASP-LLM26 LLM01 #10, LLM04 #4–#5; ASI02 #7 |
| 33 | `ai.incident_playbook` **new** | Incident record fields (system id, date, description, impacts), who is notified, breach/serious-incident duties | NIST-GAI GV-4.3-002; NIST-RMF MANAGE 4.3; OWASP-LLM26 LLM02 T3 #19 |
| 34 | `ai.prohibited_use_check` **new** | Assertion the feature is none of EU Art. 5 practices or provider prohibited uses | EU-AIA-5; GEM-PUP; ANT-AUP Universal Usage Standards (heading only) |
| 35 | `ai.monitoring` | Post-launch: injection signals, output drift, cost anomalies, provider changes | NIST-RMF MANAGE 4.1; ANT-JB Continuous monitoring; ASI01 #7 |

Cross-slot rules a program can enforce (deterministic): `ai.tools` non-empty ⇒ `ai.human_confirmation`, `ai.authorization_outside_model`, `ai.rule_of_two_check` required; pattern = agent ⇒ `ai.agent_loop_limits`; RAG source in `ai.prompt_sources` ⇒ `ai.retrieval_authz`; any high-risk domain tag ⇒ `ai.high_risk_human_review`; provider = Gemini and `ai.age_policy` < 18 ⇒ block; EU users + media output ⇒ `ai.content_marking`.

---

# PART 2 — Keeping coding agents on plan

Already in `agent-file-templates/GUIDANCE.md` and `CHECKLIST.md` (not repeated): file locations, size limits, hooks for hard rules, ExecPlans sections, progress truth checks. New material below.

## 2.1 Source findings

| source_id | section | title | concrete requirement (one line, our words) | url | status |
|---|---|---|---|---|---|
| CC-BP | Deterministic and non-deterministic instructions | Two kinds of instruction | Every plan rule is tagged either "model decides" (prompt/CLAUDE.md) or "harness enforces" (hook, deny rule, CI, branch protection); "done" and "budget" belong on the enforced side | https://code.claude.com/docs/en/best-practices | VERIFIED (page) |
| CC-BP | Write a specific prompt | Specific task | Task names the file, the symptom, and what "fixed" looks like; e.g. write a failing test that reproduces it, then fix | same | VERIFIED (page) |
| CC-BP | Brainstorm with Claude first | Interview → SPEC.md | Have the agent interview until it can write SPEC.md, then build in a fresh session | same | VERIFIED (page) |
| CC-BP | Give Claude a check to run | Pass/fail check | Each unit of work has something runnable that returns pass/fail (test, build exit code, lint, fixture diff, screenshot vs mockup) | same | VERIFIED (page) |
| CC-BP | Give Claude a check to run | Evidence | Done report includes the command run and its output, or the screenshot; "all tests pass" alone is not evidence | same | VERIFIED (page) |
| CC-BP | Review against your spec | Spec review | A reviewer subagent checks every requirement is implemented and edge cases have tests, and skips style (otherwise it over-finds) | same | VERIFIED (page) |
| CC-BP | Know what subagents cost | Read-only reviewer | Reviewer agent limited to `tools: Read, Grep, Glob` so the limit is enforced, not requested | same | VERIFIED (page) |
| CC-BP | Let Claude run without you | Five questions before unattended runs | (1) what done looks like; (2) can it check itself; (3) what it may touch; (4) what stops it (`--max-turns`, `--max-budget-usd`, spend limit); (5) where the result goes and who signs off | same | VERIFIED (page) |
| CC-BP | Run Claude from a script | OK/FAIL contract | Scripted runs reply a fixed token (OK/FAIL) and are turn-capped; try on 3 items before the rest | same | VERIFIED (page) |
| CC-BP | Run sessions in parallel | Worktrees | Parallel work each in its own worktree; `.worktreeinclude` for needed gitignored files; install command in CLAUDE.md | same | VERIFIED (page) |
| CC-BP | Steer the session | Two-correction rule | After two failed corrections, `/clear` and write a better prompt | same | VERIFIED (page) |
| ANT-BEA | Workflow: Prompt chaining | Programmatic gates | Between sequential steps, a programmatic check on the intermediate output keeps the process on track (= a milestone check) | https://www.anthropic.com/engineering/building-effective-agents | VERIFIED (page) |
| ANT-BEA | Agents | Ground truth + stopping | Agent checks tool/code-execution results each step; has max-iteration stop; can pause at checkpoints; test in sandbox | same | VERIFIED (page) |
| ANT-BEA | Appendix 2: Prompt engineering your tools | ACI rules | Tool docs with examples, edge cases, input formats, boundaries; poka-yoke params; absolute file paths | same | VERIFIED (page) |
| ANT-BEA | Summary | Three principles | Simplicity; transparency (show planning steps); documented and tested agent-computer interface | same | VERIFIED (page) |
| AGENTSMD | Example / FAQ | Programmatic checks | If test commands are listed, the agent runs relevant programmatic checks and fixes failures before finishing; closest AGENTS.md wins; explicit chat prompt overrides | https://agents.md/ | VERIFIED (page) |
| CODEX-BP | Context and prompts | Four-part task | Every task has Goal, Context (files, docs, errors), Constraints, Done when | https://learn.chatgpt.com/guides/best-practices | VERIFIED (page) |
| CODEX-BP | Verification | Know what good looks like | Agent runs checks, confirms result, reviews before accept — only if told what "good" is | same | VERIFIED (page) |
| CODEX-BP | Scoping | One coherent unit per chat | One chat per coherent unit of work; subagents for bounded exploration/tests/triage | same | VERIFIED (page) |
| SK-SPEC | User Scenarios & Testing | Prioritised, independently testable stories | Each user story has priority P1..Pn, "Why this priority", "Independent Test", Given/When/Then acceptance scenarios | https://github.com/github/spec-kit/blob/main/templates/spec-template.md | VERIFIED (file) |
| SK-SPEC | Requirements | FR ids + MUST | Functional requirements numbered FR-001…, phrased "System MUST …"; unknowns written `[NEEDS CLARIFICATION: question]` | same | VERIFIED (file) |
| SK-SPEC | Success Criteria | SC ids | Measurable outcomes SC-001…; technology-agnostic | same | VERIFIED (file) |
| SK-CMD-specify | step 6.3 / For AI Generation | Clarification cap | Max 3 `[NEEDS CLARIFICATION]` markers; only when big scope/UX impact, several readings, and no reasonable default; prioritise scope > security/privacy > UX > technical; document defaults under Assumptions | https://github.com/github/spec-kit/blob/main/templates/commands/specify.md | VERIFIED (file) |
| SK-CMD-specify | Specification Quality Validation | Spec quality checklist | No implementation details; no clarification markers left; requirements testable and unambiguous; success criteria measurable and tech-agnostic; edge cases; scope bounded; deps/assumptions listed | same | VERIFIED (file) |
| SK-CMD-specify | Success Criteria Guidelines | Good vs bad criteria | Measurable (time, %, count, rate), user-focused, verifiable without knowing implementation | same | VERIFIED (file) |
| SK-CMD-clarify | step 3 | Coverage taxonomy | Scan spec by category (functional scope, domain/data, UX flow incl. error/empty/loading, NFRs, integrations and failure modes, edge cases incl. rate limits and concurrent edits, constraints/tradeoffs, terminology, completion signals, placeholders/vague adjectives) marking Clear/Partial/Missing | https://github.com/github/spec-kit/blob/main/templates/commands/clarify.md | VERIFIED (file) |
| SK-CMD-analyze | Detection passes A–F | Cross-artifact analysis | Duplication; ambiguity (vague adjectives, placeholders); underspecification; constitution conflicts; coverage gaps (requirements with no task, tasks with no requirement); inconsistency (terminology drift, entity mismatches, ordering) | https://github.com/github/spec-kit/blob/main/templates/commands/analyze.md | VERIFIED (file) |
| SK-CMD-analyze | Severity Assignment | Severity | CRITICAL = violates constitution MUST, missing core artifact, or requirement with zero coverage blocking baseline; HIGH = conflicts, ambiguous security/perf attribute, untestable acceptance criterion | same | VERIFIED (file) |
| SK-CMD-analyze | Operating Principles | Deterministic + read-only | Rerun with no changes gives same ids and counts; analysis never edits files; never invents missing sections | same | VERIFIED (file) |
| SK-TASKS | Format | Task line format | `- [ ] T### [P] [US#] Description with exact file path`; [P] = parallel-safe (different files, no deps) | https://github.com/github/spec-kit/blob/main/templates/tasks-template.md | VERIFIED (file) |
| SK-TASKS | Phases / Checkpoint | Phases with checkpoints | Setup → Foundational (blocks all stories) → one phase per story (Goal, Independent Test, tests-first if requested, implementation) → Polish; each phase ends with a Checkpoint | same | VERIFIED (file) |
| SK-CMD-tasks | Task Generation Rules | Executable without extra context | Each task specific enough that an LLM can complete it from design docs alone; tasks missing a file path are wrong; cite constraints instead of copying them | https://github.com/github/spec-kit/blob/main/templates/commands/tasks.md | VERIFIED (file) |
| SK-CMD-implement | Execution | Halt on failure; mark done | Validate each phase before the next; halt if a non-parallel task fails; mark finished tasks `[X]`; finish only when tests pass and implementation matches spec/plan | https://github.com/github/spec-kit/blob/main/templates/commands/implement.md | VERIFIED (file) |
| SK-CONST | Constitution | Project principles as gates | Named principles (e.g. test-first NON-NEGOTIABLE), extra constraints, workflow/quality gates, governance, version + ratified + amended dates; plan's "Constitution Check" gate runs before research and after design | https://github.com/github/spec-kit/blob/main/templates/constitution-template.md ; plan-template.md | VERIFIED (file) |
| SK-PLAN | Complexity Tracking | Justify violations | Any gate violation recorded with why needed and why the simpler option was rejected | https://github.com/github/spec-kit/blob/main/templates/plan-template.md | VERIFIED (file) |
| SK-CHK | Marker semantics | Checklist = unit tests for requirements | `[x]` means the requirement-quality item was reviewed and satisfied, not that code is done | https://github.com/github/spec-kit/blob/main/templates/checklist-template.md | VERIFIED (file) |
| KIRO-FS | requirements.md | EARS | Requirements in EARS: "WHEN [condition/event] THE SYSTEM SHALL [expected behavior]" for clear, testable, traceable requirements | https://kiro.dev/docs/specs/feature-specs/ | VERIFIED (page) |
| KIRO-RF | Requirements / Design / Tasks phases | Three files | requirements.md: user stories + acceptance criteria (EARS), functional reqs, edge cases and error handling. design.md: architecture and components, sequence diagrams, data models and interfaces, tech stack, error handling, testing strategy. tasks.md: discrete trackable tasks with descriptions, expected outcomes, dependencies, optional vs required | https://kiro.dev/docs/specs/feature-specs/requirements-first/ | VERIFIED (page) |
| KIRO-BP | Bugfix / Sync / Running | Spec hygiene | Bug specs record unchanged behaviour as "WHEN … THEN the system SHALL CONTINUE TO …"; after a requirement change regenerate design then Sync Files on tasks; one spec per feature; specs stored next to code; dependent tasks wait for prerequisites | https://kiro.dev/docs/specs/best-practices/ | VERIFIED (page) |
| EARS | Templates | Six patterns | Ubiquitous / WHEN / WHILE / WHERE / IF…THEN / WHILE…WHEN; clause order WHILE, WHEN, system, SHALL; 0+ preconditions, 0–1 trigger, 1 system, 1+ responses | https://en.wikipedia.org/wiki/Easy_Approach_to_Requirements_Syntax | VERIFIED (page) |
| ISO-29148 | 5.2.5 (clause number from memory) | Characteristics of individual requirements | Necessary, appropriate, unambiguous, complete, singular, feasible, verifiable, correct, conforming | n/a | UNVERIFIED |

## Slot wording rules

Rules for how any slot value must be written so an agent can act on it and a program can check it.

| id | rule | program check | cites |
|---|---|---|---|
| W1 | **One fact per slot value.** A behaviour statement has one system, one trigger at most, and its response(s); split "and/also" into separate items | count triggers/`SHALL`s per sentence | EARS (0–1 trigger, 1 system); ISO-29148 "singular" (UNVERIFIED) |
| W2 | **Behaviour statements use an EARS pattern**: `THE <system> SHALL …`, `WHEN <trigger>, THE <system> SHALL …`, `WHILE <state>, …`, `WHERE <feature>, …`, `IF <unwanted condition>, THEN …`, `WHILE … WHEN …`; clauses in that order | regex against the six templates | EARS; KIRO-FS |
| W3 | **Every action has at least one `IF … THEN` (unwanted behaviour) statement** for each failure it can meet (validation, dependency down, timeout, conflict, rate limit) | each action node has ≥1 IF/THEN item | EARS unwanted behaviour; SK-CMD-clarify "Edge Cases & Failure Handling"; KIRO-RF "edge cases and error handling" |
| W4 | **Requirements are numbered and normative**: stable ids (FR-001, SC-001 or onplan's own) and MUST/SHALL wording, so tasks and checks can cite them | id regex; modal verb present | SK-SPEC Requirements; SK-CMD-analyze "Requirements inventory" |
| W5 | **No vague adjectives without a number** (fast, scalable, secure, intuitive, robust, user-friendly) | word list lint → flag | SK-CMD-analyze B; SK-CMD-clarify "Misc / Placeholders" |
| W6 | **Measurable success criteria**: a metric with a unit (time, %, count, rate) and a threshold | number + unit present | SK-CMD-specify Success Criteria Guidelines |
| W7 | **Every user-facing requirement has acceptance scenarios** in Given/When/Then (or EARS) form, and the story has an "Independent Test" | presence check | SK-SPEC User Scenarios; KIRO-RF acceptance criteria |
| W8 | **Unknowns are marked, not guessed silently**: `[NEEDS CLARIFICATION: <question>]`, at most 3 open per feature, ranked scope > security/privacy > UX > technical; everything else gets a default written under Assumptions | marker count; Assumptions section non-empty when defaults used | SK-CMD-specify step 6.3 and "For AI Generation" |
| W9 | **No unresolved placeholders** (`TODO`, `TBD`, `???`, `<…>`) in a value marked final | regex | SK-CMD-analyze B; CHECKLIST.md A13 |
| W10 | **One canonical term per concept** across nodes; synonyms listed as avoided | glossary diff across nodes | SK-CMD-clarify "Terminology & Consistency"; SK-CMD-analyze F |
| W11 | **Spec-level slots say what/why, not how**: no framework/DB names in requirement or success-criterion slots; tech goes in design/plan slots | denylist of tech names in spec-level slots | SK-CMD-specify quality checklist "No implementation details"; Success Criteria "Technology-agnostic" |
| W12 | **Data constraints are cited, not restated**: tasks reference `Entity.field` from the data model; restating with a different limit is an inconsistency | field-citation match | SK-CMD-analyze E/F (constrained-field inventory) |
| W13 | **Tasks name exact file paths** and are executable from the design docs alone | path present; path exists or is declared new | SK-TASKS Format; SK-CMD-tasks |
| W14 | **Tell the agent what it can't see**: name the file, the symptom, and what "fixed" looks like | file reference + done clause present | CC-BP Write a specific prompt; CODEX-BP Goal/Context/Constraints/Done when |
| W15 | **Hard rules are marked enforced** (hook, deny rule, CI, branch protection) vs advisory (prose) | each "never/always" slot has `enforced_by` | CC-BP Deterministic and non-deterministic instructions; GUIDANCE.md §4 |
| W16 | **Unchanged behaviour is stated for changes to existing code**: "WHEN … THEN THE SYSTEM SHALL CONTINUE TO …" | presence for bugfix/change nodes | KIRO-BP bugfix |
| W17 | **Deterministic analysis**: the slot linter gives the same ids and counts when nothing changed | rerun diff = empty | SK-CMD-analyze Operating Principles |

## Milestone check rules

What every milestone (build step) check must state. Combines GUIDANCE.md B2/B3/P3–P5 with the new sources.

| id | each milestone check must state | program check | cites |
|---|---|---|---|
| M1 | **Goal**: one sentence of what the milestone delivers, plus the requirement/story ids it covers | ids resolve to plan nodes | CODEX-BP Goal; SK-TASKS phase "Goal"; CHECKLIST.md B4 |
| M2 | **Context**: files, docs and errors that matter | listed paths exist | CODEX-BP Context; CC-BP specific prompt |
| M3 | **Constraints**: limits that apply (constitution rules, protected files, budget) | links to constitution/rules | CODEX-BP Constraints; SK-CONST |
| M4 | **Files touched**: exact paths, new vs edited | git diff of the done commit touches only these (warn on extras) | SK-TASKS "exact file paths"; CHECKLIST.md B3/P4 |
| M5 | **Check command(s)**: runnable, return pass/fail (test file, build exit code, lint, fixture diff, screenshot vs mockup) | command exists (npm script/Make target) and exits 0 in CI | CC-BP Give Claude a check to run; AGENTSMD programmatic checks; CHECKLIST.md B2 |
| M6 | **Expected result**: the exact pass signal (exit code 0, N tests pass, output equals fixture, `OK` token) | parse CI result vs expected | CC-BP Run Claude from a script (OK/FAIL); ANT-BEA prompt chaining gates |
| M7 | **Independent test**: how this milestone is verified on its own, without later milestones | presence | SK-SPEC "Independent Test"; SK-TASKS Checkpoint |
| M8 | **Tests-first where required**: the failing test is written and shown failing before the fix | commit order: test commit fails, later commit passes (optional deep check) | SK-TASKS "Write these tests FIRST, ensure they FAIL"; CC-BP specific prompt example |
| M9 | **Done definition**: all checks pass + evidence (command run and its output) recorded in PROGRESS + tasks marked `[X]` + matches spec | PROGRESS row has command, output excerpt, commit sha | CC-BP evidence; SK-CMD-implement; CHECKLIST.md P3/P5 |
| M10 | **Review against spec**: a read-only reviewer compares the diff with the covered requirements, edge-case tests present, style skipped | reviewer report attached; reviewer tools read-only | CC-BP Review against your spec; Know what subagents cost |
| M11 | **Dependencies and parallel safety**: prerequisite milestone ids; `[P]` only if different files and no deps | DAG check; [P] items share no files | SK-TASKS Format; KIRO-RF dependencies; KIRO-BP running tasks |
| M12 | **Stop conditions**: max turns / budget / time for an unattended run; what happens on failure (halt, don't continue to next phase) | values present for unattended milestones | CC-BP five questions (4); SK-CMD-implement halt; ANT-BEA stopping conditions |
| M13 | **Allowed scope**: branch it may push to, permission mode / sandbox / worktree | values present | CC-BP five questions (3); Run sessions in parallel |
| M14 | **Sign-off**: where the result goes (PR) and who approves anything irreversible (merge, deploy) | PR exists; human approval required by branch protection | CC-BP five questions (5); Deterministic table "Who has the last word" |
| M15 | **Requirement coverage**: no requirement without a milestone, no milestone without a requirement | set difference empty | SK-CMD-analyze E; CHECKLIST.md B4 |
| M16 | **Re-sync after plan change**: if a covered requirement changed since the milestone was written, the milestone is regenerated before work continues | requirement hash vs milestone's recorded hash | KIRO-BP Sync Files; GUIDANCE.md §6 |
| M17 | **Human-only steps marked** (real device, deploy, payments, sign-off) | flag present | CHECKLIST.md B5; ANT-BEA human checkpoints |

## What Spec Kit and Kiro templates contain that a plan tree should have

### Spec Kit (VERIFIED (file))
- **spec.md**: header (feature branch, created, status, input); User Scenarios & Testing (prioritised stories P1.., why this priority, independent test, Given/When/Then); Edge Cases; Functional Requirements FR-###; Key Entities; Success Criteria SC-### (measurable); Assumptions.
- **plan.md**: Summary; Technical Context (language/version, primary deps, storage, testing, target platform, project type, performance goals, constraints, scale/scope — each may be `NEEDS CLARIFICATION`); Constitution Check (gate before research, re-check after design); Project Structure (docs tree: research.md, data-model.md, quickstart.md, contracts/, tasks.md; source tree with chosen layout); Complexity Tracking (violation, why needed, simpler alternative rejected).
- **tasks.md**: format `T### [P] [US#] description + path`; Phase 1 Setup; Phase 2 Foundational (blocks all stories, ends with checkpoint); Phase 3+ one per story (goal, independent test, optional tests-first, implementation, checkpoint); final Polish/cross-cutting phase; dependencies and parallel notes.
- **constitution.md**: core principles (named, can be NON-NEGOTIABLE); additional constraints; development workflow / quality gates; governance (constitution overrides, amendment process); version, ratified date, last amended.
- **checklists/requirements.md**: content quality, requirement completeness, feature readiness items; `[x]` = reviewed requirement quality.
- **Commands as gates**: `/specify` → `/clarify` (taxonomy scan, Clear/Partial/Missing) → `/plan` → `/tasks` → `/analyze` (read-only consistency, severities) → `/implement` (phase checkpoints, halt on failure).

### Kiro (VERIFIED (page))
- **requirements.md**: user stories; acceptance criteria in EARS (WHEN … THE SYSTEM SHALL …); functional requirements; edge cases and error handling.
- **design.md**: system architecture and components; sequence diagrams; data models and interfaces; technology stack; error handling approach; testing strategy.
- **tasks.md**: discrete trackable tasks; description and expected outcome; dependencies; optional vs required.
- **Workflow variants**: Requirements-First vs Design-First (can't switch on an existing spec); bugfix spec with "SHALL CONTINUE TO"; Quick Spec for well-understood work; one spec per feature, stored in the repo.
- Not confirmed on the pages read: whether Kiro tasks.md links each task to requirement ids (UNVERIFIED).

### Gaps in a typical plan tree these suggest (onplan candidates)
1. **Constitution / project principles node** with gates checked at plan time and after design, and a complexity-justification table. SK-CONST; SK-PLAN.
2. **Assumptions list** per feature (defaults chosen instead of asking). SK-SPEC; SK-CMD-specify.
3. **Clarification markers with a cap of 3** and priority order. SK-CMD-specify.
4. **Story priority + independent test** on features, so milestones can ship as MVP slices. SK-SPEC; SK-TASKS.
5. **Foundational phase** before any feature milestone. SK-TASKS.
6. **Sequence diagram / interaction slot** and **testing strategy slot** in design. KIRO-RF.
7. **Technical context block** (language, storage, testing, target platform, performance goals, constraints, scale). SK-PLAN.
8. **Cross-artifact analyzer** with Spec Kit's six passes and severities as onplan's `--check`. SK-CMD-analyze.
9. **Unchanged-behaviour statements** for change/bugfix nodes. KIRO-BP.

---

## What failed / limits
- OWASP Agentic Top 10 PDF and the genai.owasp.org overview fetch failed; ASI04, ASI07–ASI10 mitigations not read (titles only).
- NIST PDFs and genai.owasp.org blocked for direct download in this sandbox; read through the fetch tool (summarised, not raw).
- GitHub API for GenAI-Security-Project not available; raw files fetched by exact name instead.
- ISO/IEC/IEEE 29148 not readable (paywalled); its terms are UNVERIFIED.
- Anthropic AUP date conflict: news post says the 2026 update takes effect Nov 12; the AUP page shows "Dec 8, 2026".
- OpenAI "Safety in building agents" page not located; not used.
- SAIF "six core elements" not on the pages read.
- Digital Omnibus Council adoption not read on an EU Council page (EP press release only).
