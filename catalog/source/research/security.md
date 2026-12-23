# Security sources for the onplan requirements catalog

Researched 2026-12-22. Every row cites a real section id. Verification method per source:

- **ASVS5** — OWASP ASVS 5.0.0 official release data, `5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.json` (and .csv), downloaded from raw.githubusercontent.com/OWASP/ASVS/master. 17 chapters, 345 requirements. All chapter markdown files confirmed to exist at the `v5.0.0` tag (URLs below). Every requirement id cited in this file was machine-checked against that JSON (see check at the end).
- **MASVS2** — control files in OWASP/masvs (raw.githubusercontent.com). mas.owasp.org blocked.
- **CS-*** — OWASP Cheat Sheet Series markdown sources (raw.githubusercontent.com/OWASP/CheatSheetSeries/master/cheatsheets/). cheatsheetseries.owasp.org not fetched directly.
- **OWASP-TOP10-2025 / -2021, OWASP-API10** — index files in OWASP/Top10 and OWASP/API-Security repos. owasp.org blocked.
- **NIST63B** — SP 800-63B-4 final (2025-07-31) via WebFetch of pages.nist.gov and csrc.nist.gov; nvlpubs PDF blocked.

Requirement wording in every table is a paraphrase ("your words"), not a quote. Levels: ASVS L1 = baseline every app should meet, L2 = most apps holding sensitive data, L3 = high assurance.

## 0. Catalog item → sources (cross-walk)

| catalog item | primary ids | supporting ids |
|---|---|---|
| Password policy | ASVS5 V6.2.1, V6.2.4, V6.2.5, V6.2.8, V6.2.9, V6.2.10, V6.2.12; NIST63B 3.1.1.2 | CS-AUTH "Implement Proper Password Strength Controls"; V6.2.7 |
| Password change | ASVS5 V6.2.2, V6.2.3 | V7.4.3 |
| Forgot password / reset | ASVS5 V6.4.3, V6.3.8, V6.3.7 | CS-FORGOT (all rows); V7.4.3; NIST63B 4.2 |
| MFA | ASVS5 V6.3.3, V6.5.1, V6.5.3, V6.5.5, V6.4.4, V6.6.1, V6.6.3 | CS-MFA; V6.5.6 |
| Account lockout / auth throttling | ASVS5 V6.1.1, V6.3.1; NIST63B 3.2.2 | CS-AUTH "Protect Against Automated Attacks"; CS-FORGOT "Account Lockout" |
| Email verification | CS-EMAIL "Email Ownership Verification" (no ASVS 5.0 requirement exists) | CS-EMAIL "Prevent Account Pre-Hijacking"; V6.3.6 (email not an auth factor at L3) |
| Email change | ASVS5 V7.5.1, V6.3.7 | CS-AUTH "Changing A User's Registered Email Address"; CS-EMAIL "Email Change Workflows" |
| Session expiry / idle timeout | ASVS5 V7.1.1, V7.3.1, V7.3.2; NIST63B 2.2.3, 5.2 | CS-SESSION "Session Expiration" |
| Session token basics / cookies | ASVS5 V7.2.1, V7.2.3, V7.2.4, V3.3.1, V3.3.4 | NIST63B 5.1, 5.1.1; CS-SESSION "Cookies" |
| Sign-out invalidates session | ASVS5 V7.4.1, V7.4.4 | V7.4.2, V7.4.5, V14.3.1; NIST63B 5.1 |
| Re-auth for sensitive actions | ASVS5 V7.5.1, V7.5.3 | CS-AUTH "Require Re-authentication for Sensitive Features"; CS-MFA "When to Require MFA" |
| Active-session management by user | ASVS5 V7.5.2 | V7.1.2 |
| Authorization per action / object (IDOR) | ASVS5 V8.1.1, V8.2.1, V8.2.2, V8.3.1 | V8.2.3, V8.4.1; OWASP-API10 API1, API5; CS-AUTHZ |
| Mass assignment / field exposure | ASVS5 V15.3.3, V8.2.3, V15.3.1 | CS-MASSASSIGN; OWASP-API10 API3 |
| CSRF | ASVS5 V3.5.1, V3.5.2, V3.5.3, V3.3.2 | CS-CSRF |
| File upload | ASVS5 V5.1.1, V5.2.1, V5.2.2, V5.3.1, V5.3.2, V5.4.3 | V5.2.3, V5.2.4, V5.2.6, V5.4.1, V14.2.8; CS-UPLOAD |
| Input validation | ASVS5 V2.1.1, V2.2.1, V2.2.2 | CS-INPUT |
| Output encoding / injection | ASVS5 V1.2.1, V1.2.4, V1.2.5, V1.1.2 | V1.3.1, V1.3.5 |
| SSRF (user-supplied URLs, webhooks out) | ASVS5 V1.3.6, V13.2.4, V15.3.2 | CS-SSRF; OWASP-API10 API7 |
| Secrets management | ASVS5 V13.3.1, V13.3.2 | V13.3.4, V13.1.4; CS-SECRETS |
| Security logging (what to log) | ASVS5 V16.3.1, V16.3.2, V16.3.3, V16.3.4, V16.2.1 | V16.1.1, V16.2.5, V16.4.1-3; CS-LOGGING "Which events to log"; CS-LOGVOCAB |
| Error handling without leaks | ASVS5 V16.5.1, V16.5.3 | V16.5.2, V16.5.4, V13.4.2; CS-ERROR |
| TLS everywhere | ASVS5 V12.1.1, V12.2.1, V12.2.2, V12.3.1 | V3.4.1 (HSTS), V4.1.2 |
| Security headers / CSP | ASVS5 V3.4.1, V3.4.3, V3.4.4, V3.4.5, V3.4.6 | V3.4.2, V3.4.8, V14.3.2; CS-HEADERS |
| API rate limiting / resource limits | ASVS5 V2.4.1; OWASP-API10 API4:2023 | V15.1.3, V15.2.2, V2.1.3, V2.3.2, V4.3.1; OWASP-API10 API6 |
| OAuth / OIDC (as client) | ASVS5 V10.1.2, V10.2.1, V10.5.1, V10.5.4, V6.8.2 | V10.2.3, V6.8.1 |
| OAuth (as authorization server, e.g. onplan's own connector) | ASVS5 V10.4.1, V10.4.3, V10.4.4, V10.4.6, V10.4.8, V10.4.9, V10.7.1, V10.7.3 | V10.3.1-4 (resource server) |
| JWT handling | ASVS5 V9.1.1, V9.1.2, V9.2.1, V9.2.3 | |
| Webhook signature verification (inbound) | CS-WEBHOOK "Signature Verification", "Replay, Duplicates, and Abuse" (no ASVS 5.0 requirement) | CS-WEBHOOK "Endpoint Hardening"; ASVS5 V4.1.5 (generic L3) |
| Data classification / protection | ASVS5 V14.1.1, V14.1.2, V14.2.1, V14.2.4 | V14.2.3, V14.2.6, V14.2.7, V14.3.3 |
| Password storage crypto | ASVS5 V11.4.2 | CS-PWSTORE; V11.4.1 |
| General crypto / randomness | ASVS5 V11.3.2, V11.5.1, V11.2.1 | |
| Dependencies / supply chain | ASVS5 V15.1.1, V15.1.2, V15.2.1 | OWASP-TOP10-2025 A03 |
| Mobile app (if plan has a native app) | MASVS2 MASVS-STORAGE-1/2, MASVS-NETWORK-1, MASVS-AUTH-1/3 | rest of MASVS2 |

Suggested companion rules (each backed by the ids in its row):
- has login with password → needs password policy, reset flow, throttling, generic auth errors, auth logging (V6.2.x, V6.4.3, V6.3.1, V6.3.8, V16.3.1).
- has session → needs idle + absolute timeout and server-side logout (V7.3.1, V7.3.2, V7.4.1).
- has screen editing email/phone/MFA → needs re-auth (V7.5.1) and user notification (V6.3.7).
- has entity owned by a user/tenant + API action reading it by id → needs object-level authz rule (V8.2.2; API1:2023); multi-tenant → V8.4.1.
- has API action that writes an entity → needs field allowlist (V15.3.3; API3:2023).
- has cookie-based session + state-changing action → needs CSRF defense (V3.5.1-3).
- has file upload → needs allowed types, max size, storage outside webroot / non-executable, random name, AV scan (V5.1.1, V5.2.1, V5.2.2, V5.3.1, V5.3.2, V5.4.3).
- has user-supplied URL fetch or outbound webhook → needs SSRF allowlist + no redirects (V1.3.6, V15.3.2).
- has inbound webhook integration → needs HMAC signature, timestamp tolerance, dedupe, per-webhook secret in vault (CS-WEBHOOK).
- has rich text / Markdown input → needs sanitizer (V1.3.1, V1.3.5).
- has third-party API key → needs secrets manager entry + rotation (V13.3.1, V13.3.4).
- has OAuth login → needs state/PKCE, nonce, aud check (V10.2.1, V10.5.1, V10.5.4).
- has costly action (AI call, email/SMS send) → needs rate limit / quota (V2.4.1; API4:2023).

## 1. OWASP ASVS 5.0.0 — all chapters and sections (generated from the release JSON)

| source_id | section | title | concrete requirement (one line, your words) | url |
|---|---|---|---|---|
| ASVS5 | V1 | Encoding and Sanitization | chapter (5 sections, 30 requirements) | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x10-V1-Encoding-and-Sanitization.md |
| ASVS5 | V1.1 | Encoding and Sanitization Architecture | section: 2 requirements, levels L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x10-V1-Encoding-and-Sanitization.md |
| ASVS5 | V1.2 | Injection Prevention | section: 10 requirements, levels L1/L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x10-V1-Encoding-and-Sanitization.md |
| ASVS5 | V1.3 | Sanitization | section: 12 requirements, levels L1/L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x10-V1-Encoding-and-Sanitization.md |
| ASVS5 | V1.4 | Memory, String, and Unmanaged Code | section: 3 requirements, levels L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x10-V1-Encoding-and-Sanitization.md |
| ASVS5 | V1.5 | Safe Deserialization | section: 3 requirements, levels L1/L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x10-V1-Encoding-and-Sanitization.md |
| ASVS5 | V2 | Validation and Business Logic | chapter (4 sections, 13 requirements) | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x11-V2-Validation-and-Business-Logic.md |
| ASVS5 | V2.1 | Validation and Business Logic Documentation | section: 3 requirements, levels L1/L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x11-V2-Validation-and-Business-Logic.md |
| ASVS5 | V2.2 | Input Validation | section: 3 requirements, levels L1/L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x11-V2-Validation-and-Business-Logic.md |
| ASVS5 | V2.3 | Business Logic Security | section: 5 requirements, levels L1/L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x11-V2-Validation-and-Business-Logic.md |
| ASVS5 | V2.4 | Anti-automation | section: 2 requirements, levels L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x11-V2-Validation-and-Business-Logic.md |
| ASVS5 | V3 | Web Frontend Security | chapter (7 sections, 31 requirements) | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md |
| ASVS5 | V3.1 | Web Frontend Security Documentation | section: 1 requirements, levels L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md |
| ASVS5 | V3.2 | Unintended Content Interpretation | section: 3 requirements, levels L1/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md |
| ASVS5 | V3.3 | Cookie Setup | section: 5 requirements, levels L1/L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md |
| ASVS5 | V3.4 | Browser Security Mechanism Headers | section: 8 requirements, levels L1/L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md |
| ASVS5 | V3.5 | Browser Origin Separation | section: 8 requirements, levels L1/L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md |
| ASVS5 | V3.6 | External Resource Integrity | section: 1 requirements, levels L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md |
| ASVS5 | V3.7 | Other Browser Security Considerations | section: 5 requirements, levels L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md |
| ASVS5 | V4 | API and Web Service | chapter (4 sections, 16 requirements) | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x13-V4-API-and-Web-Service.md |
| ASVS5 | V4.1 | Generic Web Service Security | section: 5 requirements, levels L1/L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x13-V4-API-and-Web-Service.md |
| ASVS5 | V4.2 | HTTP Message Structure Validation | section: 5 requirements, levels L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x13-V4-API-and-Web-Service.md |
| ASVS5 | V4.3 | GraphQL | section: 2 requirements, levels L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x13-V4-API-and-Web-Service.md |
| ASVS5 | V4.4 | WebSocket | section: 4 requirements, levels L1/L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x13-V4-API-and-Web-Service.md |
| ASVS5 | V5 | File Handling | chapter (4 sections, 13 requirements) | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x14-V5-File-Handling.md |
| ASVS5 | V5.1 | File Handling Documentation | section: 1 requirements, levels L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x14-V5-File-Handling.md |
| ASVS5 | V5.2 | File Upload and Content | section: 6 requirements, levels L1/L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x14-V5-File-Handling.md |
| ASVS5 | V5.3 | File Storage | section: 3 requirements, levels L1/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x14-V5-File-Handling.md |
| ASVS5 | V5.4 | File Download | section: 3 requirements, levels L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x14-V5-File-Handling.md |
| ASVS5 | V6 | Authentication | chapter (8 sections, 47 requirements) | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.1 | Authentication Documentation | section: 3 requirements, levels L1/L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.2 | Password Security | section: 12 requirements, levels L1/L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.3 | General Authentication Security | section: 8 requirements, levels L1/L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.4 | Authentication Factor Lifecycle and Recovery | section: 6 requirements, levels L1/L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.5 | General Multi-factor authentication requirements | section: 8 requirements, levels L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.6 | Out-of-Band authentication mechanisms | section: 4 requirements, levels L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.7 | Cryptographic authentication mechanism | section: 2 requirements, levels L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.8 | Authentication with an Identity Provider | section: 4 requirements, levels L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V7 | Session Management | chapter (6 sections, 19 requirements) | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md |
| ASVS5 | V7.1 | Session Management Documentation | section: 3 requirements, levels L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md |
| ASVS5 | V7.2 | Fundamental Session Management Security | section: 4 requirements, levels L1 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md |
| ASVS5 | V7.3 | Session Timeout | section: 2 requirements, levels L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md |
| ASVS5 | V7.4 | Session Termination | section: 5 requirements, levels L1/L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md |
| ASVS5 | V7.5 | Defenses Against Session Abuse | section: 3 requirements, levels L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md |
| ASVS5 | V7.6 | Federated Re-authentication | section: 2 requirements, levels L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md |
| ASVS5 | V8 | Authorization | chapter (4 sections, 13 requirements) | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x17-V8-Authorization.md |
| ASVS5 | V8.1 | Authorization Documentation | section: 4 requirements, levels L1/L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x17-V8-Authorization.md |
| ASVS5 | V8.2 | General Authorization Design | section: 4 requirements, levels L1/L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x17-V8-Authorization.md |
| ASVS5 | V8.3 | Operation Level Authorization | section: 3 requirements, levels L1/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x17-V8-Authorization.md |
| ASVS5 | V8.4 | Other Authorization Considerations | section: 2 requirements, levels L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x17-V8-Authorization.md |
| ASVS5 | V9 | Self-contained Tokens | chapter (2 sections, 7 requirements) | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x18-V9-Self-contained-Tokens.md |
| ASVS5 | V9.1 | Token source and integrity | section: 3 requirements, levels L1 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x18-V9-Self-contained-Tokens.md |
| ASVS5 | V9.2 | Token content | section: 4 requirements, levels L1/L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x18-V9-Self-contained-Tokens.md |
| ASVS5 | V10 | OAuth and OIDC | chapter (7 sections, 36 requirements) | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md |
| ASVS5 | V10.1 | Generic OAuth and OIDC Security | section: 2 requirements, levels L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md |
| ASVS5 | V10.2 | OAuth Client | section: 3 requirements, levels L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md |
| ASVS5 | V10.3 | OAuth Resource Server | section: 5 requirements, levels L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md |
| ASVS5 | V10.4 | OAuth Authorization Server | section: 16 requirements, levels L1/L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md |
| ASVS5 | V10.5 | OIDC Client | section: 5 requirements, levels L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md |
| ASVS5 | V10.6 | OpenID Provider | section: 2 requirements, levels L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md |
| ASVS5 | V10.7 | Consent Management | section: 3 requirements, levels L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md |
| ASVS5 | V11 | Cryptography | chapter (7 sections, 24 requirements) | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x20-V11-Cryptography.md |
| ASVS5 | V11.1 | Cryptographic Inventory and Documentation | section: 4 requirements, levels L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x20-V11-Cryptography.md |
| ASVS5 | V11.2 | Secure Cryptography Implementation | section: 5 requirements, levels L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x20-V11-Cryptography.md |
| ASVS5 | V11.3 | Encryption Algorithms | section: 5 requirements, levels L1/L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x20-V11-Cryptography.md |
| ASVS5 | V11.4 | Hashing and Hash-based Functions | section: 4 requirements, levels L1/L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x20-V11-Cryptography.md |
| ASVS5 | V11.5 | Random Values | section: 2 requirements, levels L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x20-V11-Cryptography.md |
| ASVS5 | V11.6 | Public Key Cryptography | section: 2 requirements, levels L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x20-V11-Cryptography.md |
| ASVS5 | V11.7 | In-Use Data Cryptography | section: 2 requirements, levels L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x20-V11-Cryptography.md |
| ASVS5 | V12 | Secure Communication | chapter (3 sections, 12 requirements) | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x21-V12-Secure-Communication.md |
| ASVS5 | V12.1 | General TLS Security Guidance | section: 5 requirements, levels L1/L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x21-V12-Secure-Communication.md |
| ASVS5 | V12.2 | HTTPS Communication with External Facing Services | section: 2 requirements, levels L1 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x21-V12-Secure-Communication.md |
| ASVS5 | V12.3 | General Service to Service Communication Security | section: 5 requirements, levels L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x21-V12-Secure-Communication.md |
| ASVS5 | V13 | Configuration | chapter (4 sections, 21 requirements) | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x22-V13-Configuration.md |
| ASVS5 | V13.1 | Configuration Documentation | section: 4 requirements, levels L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x22-V13-Configuration.md |
| ASVS5 | V13.2 | Backend Communication Configuration | section: 6 requirements, levels L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x22-V13-Configuration.md |
| ASVS5 | V13.3 | Secret Management | section: 4 requirements, levels L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x22-V13-Configuration.md |
| ASVS5 | V13.4 | Unintended Information Leakage | section: 7 requirements, levels L1/L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x22-V13-Configuration.md |
| ASVS5 | V14 | Data Protection | chapter (3 sections, 13 requirements) | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x23-V14-Data-Protection.md |
| ASVS5 | V14.1 | Data Protection Documentation | section: 2 requirements, levels L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x23-V14-Data-Protection.md |
| ASVS5 | V14.2 | General Data Protection | section: 8 requirements, levels L1/L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x23-V14-Data-Protection.md |
| ASVS5 | V14.3 | Client-side Data Protection | section: 3 requirements, levels L1/L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x23-V14-Data-Protection.md |
| ASVS5 | V15 | Secure Coding and Architecture | chapter (4 sections, 21 requirements) | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x24-V15-Secure-Coding-and-Architecture.md |
| ASVS5 | V15.1 | Secure Coding and Architecture Documentation | section: 5 requirements, levels L1/L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x24-V15-Secure-Coding-and-Architecture.md |
| ASVS5 | V15.2 | Security Architecture and Dependencies | section: 5 requirements, levels L1/L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x24-V15-Secure-Coding-and-Architecture.md |
| ASVS5 | V15.3 | Defensive Coding | section: 7 requirements, levels L1/L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x24-V15-Secure-Coding-and-Architecture.md |
| ASVS5 | V15.4 | Safe Concurrency | section: 4 requirements, levels L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x24-V15-Secure-Coding-and-Architecture.md |
| ASVS5 | V16 | Security Logging and Error Handling | chapter (5 sections, 17 requirements) | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md |
| ASVS5 | V16.1 | Security Logging Documentation | section: 1 requirements, levels L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md |
| ASVS5 | V16.2 | General Logging | section: 5 requirements, levels L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md |
| ASVS5 | V16.3 | Security Events | section: 4 requirements, levels L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md |
| ASVS5 | V16.4 | Log Protection | section: 3 requirements, levels L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md |
| ASVS5 | V16.5 | Error Handling | section: 4 requirements, levels L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md |
| ASVS5 | V17 | WebRTC | chapter (3 sections, 12 requirements) | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x26-V17-WebRTC.md |
| ASVS5 | V17.1 | TURN Server | section: 2 requirements, levels L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x26-V17-WebRTC.md |
| ASVS5 | V17.2 | Media | section: 8 requirements, levels L2/L3 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x26-V17-WebRTC.md |
| ASVS5 | V17.3 | Signaling | section: 2 requirements, levels L2 | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x26-V17-WebRTC.md |

## 2. ASVS 5.0 requirement picks for onplan catalog items

Every id below was checked to exist in the official 5.0.0 release JSON (script check at the end of this file). L = ASVS level from the release data. Wording is a paraphrase, not a quote.

| source_id | section | title | concrete requirement (one line, your words) | url |
|---|---|---|---|---|
| ASVS5 | V6.2.1 | Password Security (L1) | Passwords at least 8 chars; 15+ strongly recommended. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.2.4 | Password Security (L1) | Check new/changed passwords against at least the top 3000 common passwords that fit the policy. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.2.5 | Password Security (L1) | No composition rules (no forced upper/lower/digit/special). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.2.7 | Password Security (L1) | Allow paste, browser password helpers and password managers. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.2.8 | Password Security (L1) | Verify password exactly as typed: no truncation or case change. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.2.9 | Password Security (L2) | Allow passwords of at least 64 chars. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.2.10 | Password Security (L2) | No forced periodic password rotation. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.2.12 | Password Security (L2) | Check new/changed passwords against a breached-password set. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.2.2 | Password Security (L1) | Users can change their password. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.2.3 | Password Security (L1) | Password change requires current and new password. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.4.3 | Authentication Factor Lifecycle and Recovery (L2) | Forgot-password flow is secure and does not bypass enabled MFA. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.4.1 | Authentication Factor Lifecycle and Recovery (L1) | System-generated initial passwords/activation codes are random, short-lived or single-use, not long-term. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.4.2 | Authentication Factor Lifecycle and Recovery (L1) | No password hints or secret questions. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.4.4 | Authentication Factor Lifecycle and Recovery (L2) | Lost MFA factor requires identity proofing at enrollment strength. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.3.8 | General Authentication Security (L3) | No user enumeration via messages, status codes or timing; includes registration and forgot-password. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.3.7 | General Authentication Security (L3) | Notify user after credential reset or username/email change. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.3.5 | General Authentication Security (L3) | Notify user of suspicious auth attempts. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.3.3 | General Authentication Security (L2) | MFA (or combination of single factors) required to access the app; L3 needs hardware phishing-resistant factor. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.5.1 | General Multi-factor authentication requirements (L2) | Lookup secrets, OOB codes and TOTPs usable only once. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.5.3 | General Multi-factor authentication requirements (L2) | Generate lookup secrets, OOB codes, TOTP seeds with a CSPRNG. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.5.5 | General Multi-factor authentication requirements (L2) | OOB requests/codes expire within 10 min; TOTP lifetime max 30 s. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.5.6 | General Multi-factor authentication requirements (L3) | Any auth factor can be revoked if lost/stolen. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.6.1 | Out-of-Band authentication mechanisms (L2) | SMS/phone OTP only to a previously validated number, with a stronger option also offered. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.6.3 | Out-of-Band authentication mechanisms (L2) | Rate-limit code-based OOB auth against brute force. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.3.6 | General Authentication Security (L3) | Email must not be used as an authentication factor (relevant to magic links at L3). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.1.1 | Authentication Documentation (L1) | Document rate limiting / anti-automation / adaptive response vs credential stuffing and brute force, without enabling malicious lockout. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.3.1 | General Authentication Security (L1) | Implement the documented anti-credential-stuffing / brute-force controls. (ASVS 5.0 has no requirement that says "account lockout" by name; this is the lockout/throttle slot.) | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.3.2 | General Authentication Security (L1) | No default accounts (root/admin/sa) present or enabled. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.8.2 | Authentication with an Identity Provider (L2) | Always validate signatures on auth assertions (JWT/SAML); reject unsigned. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V6.8.1 | Authentication with an Identity Provider (L2) | With multiple IdPs, key users on IdP id + user id so identity can't be spoofed across IdPs. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md |
| ASVS5 | V7.1.1 | Session Management Documentation (L2) | Document inactivity timeout and absolute max session lifetime (justify deviations from NIST 800-63B). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md |
| ASVS5 | V7.3.1 | Session Timeout (L2) | Enforce inactivity timeout with re-authentication. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md |
| ASVS5 | V7.3.2 | Session Timeout (L2) | Enforce absolute maximum session lifetime. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md |
| ASVS5 | V7.2.1 | Fundamental Session Management Security (L1) | Verify session tokens on a trusted backend. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md |
| ASVS5 | V7.2.3 | Fundamental Session Management Security (L1) | Reference session tokens: unique, CSPRNG, at least 128 bits entropy. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md |
| ASVS5 | V7.2.4 | Fundamental Session Management Security (L1) | Issue a new session token on login/re-auth; kill the old one. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md |
| ASVS5 | V7.4.1 | Session Termination (L1) | Logout/expiry makes the session unusable (invalidate server-side; deny-list for self-contained tokens). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md |
| ASVS5 | V7.4.2 | Session Termination (L1) | Disabling/deleting an account ends all its sessions. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md |
| ASVS5 | V7.4.3 | Session Termination (L2) | Offer to end all other sessions after password/MFA change or reset. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md |
| ASVS5 | V7.4.4 | Session Termination (L2) | Visible logout on every authenticated page. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md |
| ASVS5 | V7.4.5 | Session Termination (L2) | Admins can end sessions for one user or all users. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md |
| ASVS5 | V7.5.1 | Defenses Against Session Abuse (L2) | Full re-authentication before changing email, phone, MFA or recovery info. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md |
| ASVS5 | V7.5.2 | Defenses Against Session Abuse (L2) | Users can view and terminate active sessions (after re-auth with one factor). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md |
| ASVS5 | V7.5.3 | Defenses Against Session Abuse (L3) | Extra auth factor or secondary verification before highly sensitive operations. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md |
| ASVS5 | V8.1.1 | Authorization Documentation (L1) | Document function-level and data-specific access rules per permission/resource attribute. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x17-V8-Authorization.md |
| ASVS5 | V8.1.2 | Authorization Documentation (L2) | Document field-level read/write rules. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x17-V8-Authorization.md |
| ASVS5 | V8.2.1 | General Authorization Design (L1) | Function-level access only with explicit permission. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x17-V8-Authorization.md |
| ASVS5 | V8.2.2 | General Authorization Design (L1) | Data-specific (object) access only with explicit permission: prevents IDOR/BOLA. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x17-V8-Authorization.md |
| ASVS5 | V8.2.3 | General Authorization Design (L2) | Field-level access restricted: prevents BOPLA. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x17-V8-Authorization.md |
| ASVS5 | V8.3.1 | Operation Level Authorization (L1) | Enforce authorization server-side, never via client-side code. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x17-V8-Authorization.md |
| ASVS5 | V8.4.1 | Other Authorization Considerations (L2) | Multi-tenant apps enforce cross-tenant isolation. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x17-V8-Authorization.md |
| ASVS5 | V15.3.3 | Defensive Coding (L2) | Mass-assignment protection: allow only intended fields per action. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x24-V15-Secure-Coding-and-Architecture.md |
| ASVS5 | V15.3.1 | Defensive Coding (L1) | Return only the required subset of an object's fields. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x24-V15-Secure-Coding-and-Architecture.md |
| ASVS5 | V3.3.2 | Cookie Setup (L2) | Set SameSite per cookie purpose (limits CSRF). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md |
| ASVS5 | V3.5.1 | Browser Origin Separation (L1) | If not relying on CORS preflight, validate sensitive requests originate from the app (anti-forgery token or custom header). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md |
| ASVS5 | V3.5.2 | Browser Origin Separation (L1) | If relying on CORS preflight, sensitive functions can't be called without triggering preflight. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md |
| ASVS5 | V3.5.3 | Browser Origin Separation (L1) | Sensitive actions use POST/PUT/PATCH/DELETE, not GET/HEAD/OPTIONS. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md |
| ASVS5 | V3.3.1 | Cookie Setup (L1) | Cookies have Secure and __Secure-/__Host- prefix. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md |
| ASVS5 | V3.3.4 | Cookie Setup (L2) | Script-inaccessible cookies (e.g. session) are HttpOnly and only set via Set-Cookie. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md |
| ASVS5 | V5.1.1 | File Handling Documentation (L2) | Document allowed file types, extensions, max size (incl. unpacked) per upload feature, and malicious-file behavior. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x14-V5-File-Handling.md |
| ASVS5 | V5.2.1 | File Upload and Content (L1) | Only accept file sizes the app can process without DoS. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x14-V5-File-Handling.md |
| ASVS5 | V5.2.2 | File Upload and Content (L1) | Check extension is expected and content matches type (magic bytes etc.). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x14-V5-File-Handling.md |
| ASVS5 | V5.2.3 | File Upload and Content (L2) | Check archives against max uncompressed size and file count before unpacking. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x14-V5-File-Handling.md |
| ASVS5 | V5.2.4 | File Upload and Content (L3) | Per-user file size quota and max file count. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x14-V5-File-Handling.md |
| ASVS5 | V5.2.6 | File Upload and Content (L3) | Reject images over max pixel size (pixel flood). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x14-V5-File-Handling.md |
| ASVS5 | V5.3.1 | File Storage (L1) | Uploaded files in public folders are never executed server-side. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x14-V5-File-Handling.md |
| ASVS5 | V5.3.2 | File Storage (L1) | Build file paths from internal ids, not user filenames (or strictly validate). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x14-V5-File-Handling.md |
| ASVS5 | V5.4.1 | File Download (L2) | Validate/ignore user filenames; set Content-Disposition filename on download. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x14-V5-File-Handling.md |
| ASVS5 | V5.4.3 | File Download (L2) | Antivirus-scan files from untrusted sources before serving. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x14-V5-File-Handling.md |
| ASVS5 | V14.2.8 | General Data Protection (L3) | Strip sensitive metadata from user-submitted files unless user consents. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x23-V14-Data-Protection.md |
| ASVS5 | V2.1.1 | Validation and Business Logic Documentation (L1) | Document validation rules for each data item's expected structure (email, phone, etc.). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x11-V2-Validation-and-Business-Logic.md |
| ASVS5 | V2.2.1 | Input Validation (L1) | Validate input against business expectations: allowlists, patterns, ranges, or structure. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x11-V2-Validation-and-Business-Logic.md |
| ASVS5 | V2.2.2 | Input Validation (L1) | Enforce validation at a trusted service layer; client-side is UX only. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x11-V2-Validation-and-Business-Logic.md |
| ASVS5 | V2.1.3 | Validation and Business Logic Documentation (L2) | Document business-logic limits per user and globally. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x11-V2-Validation-and-Business-Logic.md |
| ASVS5 | V2.3.2 | Business Logic Security (L2) | Implement the documented business-logic limits. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x11-V2-Validation-and-Business-Logic.md |
| ASVS5 | V2.4.1 | Anti-automation (L2) | Anti-automation against excessive calls (exfiltration, quota exhaustion, DoS, costly resources). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x11-V2-Validation-and-Business-Logic.md |
| ASVS5 | V1.2.1 | Injection Prevention (L1) | Context-aware output encoding for HTML/attributes/CSS/headers. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x10-V1-Encoding-and-Sanitization.md |
| ASVS5 | V1.2.4 | Injection Prevention (L1) | Parameterized queries / ORM for all DB queries. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x10-V1-Encoding-and-Sanitization.md |
| ASVS5 | V1.2.5 | Injection Prevention (L1) | Protect OS command calls (parameterize or encode). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x10-V1-Encoding-and-Sanitization.md |
| ASVS5 | V1.1.2 | Encoding and Sanitization Architecture (L2) | Encode as the final step before the interpreter. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x10-V1-Encoding-and-Sanitization.md |
| ASVS5 | V1.3.1 | Sanitization (L1) | Sanitize WYSIWYG/rich HTML input with a vetted library. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x10-V1-Encoding-and-Sanitization.md |
| ASVS5 | V1.3.5 | Sanitization (L2) | Sanitize or disable user Markdown/CSS/template content. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x10-V1-Encoding-and-Sanitization.md |
| ASVS5 | V1.3.6 | Sanitization (L2) | SSRF protection: allowlist protocols, domains, paths, ports for user-influenced URLs. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x10-V1-Encoding-and-Sanitization.md |
| ASVS5 | V15.3.2 | Defensive Coding (L2) | Backend outbound calls don't follow redirects unless intended. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x24-V15-Secure-Coding-and-Architecture.md |
| ASVS5 | V13.2.4 | Backend Communication Configuration (L2) | Allowlist of external systems the app may contact. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x22-V13-Configuration.md |
| ASVS5 | V13.3.1 | Secret Management (L2) | Use a secrets manager/key vault for backend secrets (create, store, control access, destroy). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x22-V13-Configuration.md |
| ASVS5 | V13.3.2 | Secret Management (L2) | Least-privilege access to secrets. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x22-V13-Configuration.md |
| ASVS5 | V13.3.4 | Secret Management (L3) | Secrets expire and rotate per documentation. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x22-V13-Configuration.md |
| ASVS5 | V13.1.4 | Configuration Documentation (L3) | Document critical secrets and their rotation schedule. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x22-V13-Configuration.md |
| ASVS5 | V13.4.1 | Unintended Information Leakage (L1) | No .git/.svn metadata reachable in deployment. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x22-V13-Configuration.md |
| ASVS5 | V13.4.2 | Unintended Information Leakage (L2) | Debug modes off in production. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x22-V13-Configuration.md |
| ASVS5 | V13.4.5 | Unintended Information Leakage (L2) | Internal API docs and monitoring endpoints not exposed unless intended. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x22-V13-Configuration.md |
| ASVS5 | V16.1.1 | Security Logging Documentation (L2) | Log inventory: what is logged per layer, format, storage, access, retention. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md |
| ASVS5 | V16.2.1 | General Logging (L2) | Each log entry has when/where/who/what metadata. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md |
| ASVS5 | V16.2.2 | General Logging (L2) | Synchronized time; UTC or explicit offset in timestamps. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md |
| ASVS5 | V16.2.5 | General Logging (L2) | Log sensitive data only per its protection level (no credentials/payment data). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md |
| ASVS5 | V16.3.1 | Security Events (L2) | Log all authentication operations, success and failure. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md |
| ASVS5 | V16.3.2 | Security Events (L2) | Log failed authorization attempts (L3: all decisions + sensitive-data access). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md |
| ASVS5 | V16.3.3 | Security Events (L2) | Log documented security events and attempts to bypass controls (validation, business logic, anti-automation). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md |
| ASVS5 | V16.3.4 | Security Events (L2) | Log unexpected errors and security control failures (e.g. backend TLS failures). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md |
| ASVS5 | V16.4.1 | Log Protection (L2) | Encode log data to prevent log injection. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md |
| ASVS5 | V16.4.2 | Log Protection (L2) | Logs protected from unauthorized read and modification. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md |
| ASVS5 | V16.4.3 | Log Protection (L2) | Ship logs to a logically separate system. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md |
| ASVS5 | V16.5.1 | Error Handling (L2) | Generic error to the consumer; no stack traces, queries, secrets, tokens. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md |
| ASVS5 | V16.5.2 | Error Handling (L2) | Keep operating securely when external resources fail (circuit breaker / graceful degradation). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md |
| ASVS5 | V16.5.3 | Error Handling (L2) | Fail closed on exceptions (no fail-open). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md |
| ASVS5 | V16.5.4 | Error Handling (L3) | Last-resort handler catches all unhandled exceptions. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md |
| ASVS5 | V12.1.1 | General TLS Security Guidance (L1) | Only TLS 1.2/1.3 enabled; prefer latest. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x21-V12-Secure-Communication.md |
| ASVS5 | V12.2.1 | HTTPS Communication with External Facing Services (L1) | TLS for all client-to-external-service traffic, no fallback to plaintext. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x21-V12-Secure-Communication.md |
| ASVS5 | V12.2.2 | HTTPS Communication with External Facing Services (L1) | Publicly trusted TLS certificates on external services. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x21-V12-Secure-Communication.md |
| ASVS5 | V12.3.1 | General Service to Service Communication Security (L2) | Encrypted transport for all inbound/outbound connections incl. DB, monitoring, admin. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x21-V12-Secure-Communication.md |
| ASVS5 | V4.1.2 | Generic Web Service Security (L2) | Only user-facing endpoints redirect HTTP to HTTPS; APIs don't transparently redirect. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x13-V4-API-and-Web-Service.md |
| ASVS5 | V3.4.1 | Browser Security Mechanism Headers (L1) | HSTS on all responses, max-age >= 1 year (L2+: includeSubDomains). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md |
| ASVS5 | V3.4.2 | Browser Security Mechanism Headers (L1) | CORS Allow-Origin fixed or validated against allowlist. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md |
| ASVS5 | V3.4.3 | Browser Security Mechanism Headers (L2) | CSP with at least object-src 'none' and base-uri 'none' (global policy). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md |
| ASVS5 | V3.4.4 | Browser Security Mechanism Headers (L2) | X-Content-Type-Options: nosniff on all responses. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md |
| ASVS5 | V3.4.5 | Browser Security Mechanism Headers (L2) | Referrer-Policy set to avoid leaking sensitive URL data. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md |
| ASVS5 | V3.4.6 | Browser Security Mechanism Headers (L2) | CSP frame-ancestors on every response (anti-clickjacking). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md |
| ASVS5 | V3.4.8 | Browser Security Mechanism Headers (L3) | COOP same-origin(-allow-popups) on document responses. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md |
| ASVS5 | V14.3.2 | Client-side Data Protection (L2) | Cache-Control: no-store for sensitive responses. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x23-V14-Data-Protection.md |
| ASVS5 | V15.1.3 | Secure Coding and Architecture Documentation (L2) | Document time-consuming/resource-heavy functions and how to prevent availability loss. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x24-V15-Secure-Coding-and-Architecture.md |
| ASVS5 | V15.2.2 | Security Architecture and Dependencies (L2) | Defenses against availability loss from resource-heavy functions. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x24-V15-Secure-Coding-and-Architecture.md |
| ASVS5 | V4.3.1 | GraphQL (L2) | GraphQL: query allowlist, depth/amount limits or cost analysis. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x13-V4-API-and-Web-Service.md |
| ASVS5 | V4.4.1 | WebSocket (L1) | WSS for all WebSocket connections. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x13-V4-API-and-Web-Service.md |
| ASVS5 | V4.4.2 | WebSocket (L2) | Check Origin on WebSocket handshake against allowlist. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x13-V4-API-and-Web-Service.md |
| ASVS5 | V10.2.1 | OAuth Client (L2) | Code flow client has CSRF protection (PKCE or state). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md |
| ASVS5 | V10.1.2 | Generic OAuth and OIDC Security (L2) | Client only accepts codes/ID tokens from a flow started in the same user-agent session. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md |
| ASVS5 | V10.2.3 | OAuth Client (L3) | Request only required scopes. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md |
| ASVS5 | V10.4.1 | OAuth Authorization Server (L1) | Redirect URIs exact-match a per-client pre-registered allowlist. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md |
| ASVS5 | V10.4.3 | OAuth Authorization Server (L1) | Authorization code short-lived (max 10 min L1/L2). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md |
| ASVS5 | V10.4.4 | OAuth Authorization Server (L1) | No implicit or password grants. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md |
| ASVS5 | V10.4.6 | OAuth Authorization Server (L2) | Require PKCE for code grant. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md |
| ASVS5 | V10.4.8 | OAuth Authorization Server (L2) | Refresh tokens have absolute expiry. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md |
| ASVS5 | V10.4.9 | OAuth Authorization Server (L2) | Users can revoke refresh/reference tokens in the AS UI. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md |
| ASVS5 | V10.5.1 | OIDC Client (L2) | Mitigate ID token replay (nonce check). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md |
| ASVS5 | V10.5.4 | OIDC Client (L2) | ID token aud must equal client_id. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md |
| ASVS5 | V10.7.1 | Consent Management (L2) | User consents to each authorization request (always if client identity unassured). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md |
| ASVS5 | V10.7.3 | Consent Management (L2) | User can review, modify, revoke consents. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x19-V10-OAuth-and-OIDC.md |
| ASVS5 | V9.1.1 | Token source and integrity (L1) | Validate self-contained token (JWT) signature/MAC before use. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x18-V9-Self-contained-Tokens.md |
| ASVS5 | V9.1.2 | Token source and integrity (L1) | Algorithm allowlist; never 'none'. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x18-V9-Self-contained-Tokens.md |
| ASVS5 | V9.2.1 | Token content (L1) | Enforce nbf/exp validity window. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x18-V9-Self-contained-Tokens.md |
| ASVS5 | V9.2.3 | Token content (L2) | Accept only tokens whose audience is this service. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x18-V9-Self-contained-Tokens.md |
| ASVS5 | V4.1.5 | Generic Web Service Security (L3) | Per-message digital signatures for highly sensitive requests crossing systems. Closest ASVS item to webhook signing: ASVS 5.0 has no webhook-specific requirement (word "webhook" absent from release JSON). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x13-V4-API-and-Web-Service.md |
| ASVS5 | V14.1.1 | Data Protection Documentation (L2) | Identify and classify all sensitive data into protection levels. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x23-V14-Data-Protection.md |
| ASVS5 | V14.1.2 | Data Protection Documentation (L2) | Each protection level has documented requirements (encryption, integrity, retention, logging, access). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x23-V14-Data-Protection.md |
| ASVS5 | V14.2.1 | General Data Protection (L1) | No sensitive data (API keys, session tokens) in URLs/query strings. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x23-V14-Data-Protection.md |
| ASVS5 | V14.2.3 | General Data Protection (L2) | Don't send sensitive data to untrusted parties (e.g. trackers). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x23-V14-Data-Protection.md |
| ASVS5 | V14.2.4 | General Data Protection (L2) | Implement the protection-level controls as documented. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x23-V14-Data-Protection.md |
| ASVS5 | V14.2.6 | General Data Protection (L3) | Return minimum sensitive data (masking). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x23-V14-Data-Protection.md |
| ASVS5 | V14.2.7 | General Data Protection (L3) | Retention classification; auto-delete outdated sensitive data. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x23-V14-Data-Protection.md |
| ASVS5 | V14.3.1 | Client-side Data Protection (L1) | Clear authenticated data from client storage on logout/session end. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x23-V14-Data-Protection.md |
| ASVS5 | V14.3.3 | Client-side Data Protection (L2) | No sensitive data in browser storage except session tokens. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x23-V14-Data-Protection.md |
| ASVS5 | V11.4.2 | Hashing and Hash-based Functions (L2) | Store passwords with an approved, computationally intensive password hashing KDF, tuned per current guidance. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x20-V11-Cryptography.md |
| ASVS5 | V11.4.1 | Hashing and Hash-based Functions (L1) | Only approved hash functions; never MD5 for crypto. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x20-V11-Cryptography.md |
| ASVS5 | V11.3.2 | Encryption Algorithms (L1) | Only approved ciphers/modes, e.g. AES-GCM. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x20-V11-Cryptography.md |
| ASVS5 | V11.5.1 | Random Values (L2) | Non-guessable values from CSPRNG with >=128 bits entropy (UUIDs don't qualify). | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x20-V11-Cryptography.md |
| ASVS5 | V11.2.1 | Secure Cryptography Implementation (L2) | Use industry-validated crypto libraries. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x20-V11-Cryptography.md |
| ASVS5 | V15.1.1 | Secure Coding and Architecture Documentation (L1) | Document risk-based remediation time frames for vulnerable third-party components. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x24-V15-Secure-Coding-and-Architecture.md |
| ASVS5 | V15.1.2 | Secure Coding and Architecture Documentation (L2) | Maintain an SBOM of third-party libraries from trusted repos. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x24-V15-Secure-Coding-and-Architecture.md |
| ASVS5 | V15.2.1 | Security Architecture and Dependencies (L1) | No components past their documented update/remediation window. | https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x24-V15-Secure-Coding-and-Architecture.md |

### Gaps found in ASVS 5.0 (no matching requirement exists; do not cite ASVS for these)
- Account lockout by name: none. Use V6.1.1 + V6.3.1 (document and implement brute-force controls) and NIST63B 3.2.2.
- Email address verification at sign-up: none. Nearest: V2.1.1 (document validation of email format), V6.3.7 (notify on email change), V6.6.1 (phone must be validated before SMS OTP). Use CS-AUTH "Changing A User's Registered Email Address" for email-change flow.
- Webhook signature verification: none (searched release JSON for "webhook": 0 hits). Use CS-WEBHOOK; V4.1.5 is the nearest generic L3 item.
- API rate limiting as a standalone item: covered indirectly by V2.4.1 (anti-automation, L2) and V15.2.2; OWASP-API10 API4:2023 is the direct source.

## 3. OWASP MASVS v2 (mobile) — control groups and controls

Verified from each control file in the OWASP/masvs repo (raw.githubusercontent.com/OWASP/masvs/master/controls/MASVS-*.md); 24 control files exist (probes for STORAGE-3, AUTH-4, NETWORK-3, PRIVACY-5 returned 404). Canonical page URLs on mas.owasp.org are listed but that host was blocked here, so the URL pattern is UNVERIFIED; the control text is verified. Exact point release (v2.0.0 vs v2.1.0) UNVERIFIED — the PRIVACY group present here is the v2.1.0 addition per my knowledge, not checked against a changelog.

| source_id | section | title | concrete requirement (one line, your words) | url |
|---|---|---|---|---|
| MASVS2 | MASVS-STORAGE-1 | Storage | Store sensitive data on device securely, whatever the location. | https://mas.owasp.org/MASVS/controls/MASVS-STORAGE-1/ |
| MASVS2 | MASVS-STORAGE-2 | Storage | Prevent leakage of sensitive data (backups, logs, side effects). | https://mas.owasp.org/MASVS/controls/MASVS-STORAGE-2/ |
| MASVS2 | MASVS-CRYPTO-1 | Cryptography | Use current strong crypto per industry best practice. | https://mas.owasp.org/MASVS/controls/MASVS-CRYPTO-1/ |
| MASVS2 | MASVS-CRYPTO-2 | Cryptography | Manage keys per industry best practice. | https://mas.owasp.org/MASVS/controls/MASVS-CRYPTO-2/ |
| MASVS2 | MASVS-AUTH-1 | Authentication and Authorization | Use secure authN/authZ protocols and best practices. | https://mas.owasp.org/MASVS/controls/MASVS-AUTH-1/ |
| MASVS2 | MASVS-AUTH-2 | Authentication and Authorization | Do local (device) authentication securely per platform practice. | https://mas.owasp.org/MASVS/controls/MASVS-AUTH-2/ |
| MASVS2 | MASVS-AUTH-3 | Authentication and Authorization | Protect sensitive operations with additional authentication. | https://mas.owasp.org/MASVS/controls/MASVS-AUTH-3/ |
| MASVS2 | MASVS-NETWORK-1 | Network Communication | Secure all network traffic per current best practice. | https://mas.owasp.org/MASVS/controls/MASVS-NETWORK-1/ |
| MASVS2 | MASVS-NETWORK-2 | Network Communication | Pin identity for all remote endpoints the developer controls. | https://mas.owasp.org/MASVS/controls/MASVS-NETWORK-2/ |
| MASVS2 | MASVS-PLATFORM-1 | Platform Interaction | Use IPC mechanisms securely. | https://mas.owasp.org/MASVS/controls/MASVS-PLATFORM-1/ |
| MASVS2 | MASVS-PLATFORM-2 | Platform Interaction | Use WebViews securely. | https://mas.owasp.org/MASVS/controls/MASVS-PLATFORM-2/ |
| MASVS2 | MASVS-PLATFORM-3 | Platform Interaction | Use the user interface securely (e.g. no sensitive data exposed on screen). | https://mas.owasp.org/MASVS/controls/MASVS-PLATFORM-3/ |
| MASVS2 | MASVS-CODE-1 | Code Quality | Require an up-to-date platform (OS) version. | https://mas.owasp.org/MASVS/controls/MASVS-CODE-1/ |
| MASVS2 | MASVS-CODE-2 | Code Quality | Have a mechanism to enforce app updates. | https://mas.owasp.org/MASVS/controls/MASVS-CODE-2/ |
| MASVS2 | MASVS-CODE-3 | Code Quality | Use only components without known vulnerabilities. | https://mas.owasp.org/MASVS/controls/MASVS-CODE-3/ |
| MASVS2 | MASVS-CODE-4 | Code Quality | Validate and sanitize all untrusted input. | https://mas.owasp.org/MASVS/controls/MASVS-CODE-4/ |
| MASVS2 | MASVS-RESILIENCE-1 | Resilience | Validate platform integrity (root/jailbreak). | https://mas.owasp.org/MASVS/controls/MASVS-RESILIENCE-1/ |
| MASVS2 | MASVS-RESILIENCE-2 | Resilience | Anti-tampering mechanisms. | https://mas.owasp.org/MASVS/controls/MASVS-RESILIENCE-2/ |
| MASVS2 | MASVS-RESILIENCE-3 | Resilience | Anti-static-analysis mechanisms. | https://mas.owasp.org/MASVS/controls/MASVS-RESILIENCE-3/ |
| MASVS2 | MASVS-RESILIENCE-4 | Resilience | Anti-dynamic-analysis techniques. | https://mas.owasp.org/MASVS/controls/MASVS-RESILIENCE-4/ |
| MASVS2 | MASVS-PRIVACY-1 | Privacy | Minimize access to sensitive data and resources. | https://mas.owasp.org/MASVS/controls/MASVS-PRIVACY-1/ |
| MASVS2 | MASVS-PRIVACY-2 | Privacy | Prevent identification of the user. | https://mas.owasp.org/MASVS/controls/MASVS-PRIVACY-2/ |
| MASVS2 | MASVS-PRIVACY-3 | Privacy | Be transparent about data collection and use. | https://mas.owasp.org/MASVS/controls/MASVS-PRIVACY-3/ |
| MASVS2 | MASVS-PRIVACY-4 | Privacy | Give users control over their data. | https://mas.owasp.org/MASVS/controls/MASVS-PRIVACY-4/ |

## 4. OWASP Cheat Sheets

Verified from the markdown source in OWASP/CheatSheetSeries (raw.githubusercontent.com/OWASP/CheatSheetSeries/master/cheatsheets/<Name>.md), fetched 2026-12-22. URLs given are the published cheatsheetseries.owasp.org pages (same source; that host itself not fetched). "section" = the heading in the sheet; the anchor is the GitHub-style slug of that heading.

| source_id | section | title | concrete requirement (one line, your words) | url |
|---|---|---|---|---|
| CS-FORGOT | Forgot Password Request | Forgot Password | Same message whether or not the account exists. | https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html#forgot-password-request |
| CS-FORGOT | Forgot Password Request | Forgot Password | Same response time for existing and non-existing accounts (no quick exit). | https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html#forgot-password-request |
| CS-FORGOT | Forgot Password Request | Forgot Password | Rate-limit reset requests per account (or CAPTCHA) to stop inbox flooding. | https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html#forgot-password-request |
| CS-FORGOT | General Security Practices | Forgot Password | Reset tokens: CSPRNG, long enough, tied to one user, single use, expire, stored securely (hashed). | https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html#general-security-practices |
| CS-FORGOT | URL Tokens | Forgot Password | Build reset URL from a fixed/allowlisted host, not the Host header; HTTPS only; Referrer-Policy no-referrer on reset page; rate-limit token guessing. | https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html#url-tokens |
| CS-FORGOT | User Resets Password | Forgot Password | Same password policy as elsewhere; confirm new password; email the user that it changed (never the password). | https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html#user-resets-password |
| CS-FORGOT | User Resets Password | Forgot Password | Don't auto-login after reset; offer or force invalidation of existing sessions. | https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html#user-resets-password |
| CS-FORGOT | Security Questions | Forgot Password | Security questions should not be the sole mechanism (see sheet; ASVS V6.4.2 bans them outright). | https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html#security-questions |
| CS-FORGOT | Account Lockout | Forgot Password | Do not lock accounts in response to forgot-password attempts (DoS on known usernames). | https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html#account-lockout |
| CS-AUTH | Implement Proper Password Strength Controls | Authentication | Min 8 chars with MFA, 15 without; max at least 64; no truncation; all characters allowed; no composition rules. | https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#implement-proper-password-strength-controls |
| CS-AUTH | Implement Proper Password Strength Controls | Authentication | Block common and breached passwords (e.g. Pwned Passwords); no periodic rotation; rotate on compromise; strength meter. | https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#implement-proper-password-strength-controls |
| CS-AUTH | Require Re-authentication for Sensitive Features | Authentication | Ask for current credentials before changing password/email or sensitive transactions. | https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#require-re-authentication-for-sensitive-features |
| CS-AUTH | Authentication and Error Messages | Authentication | Generic messages for login, recovery and registration ("Invalid user ID or password"; "If that email is in our database…"). | https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#authentication-and-error-messages |
| CS-AUTH | Protect Against Automated Attacks | Authentication | Throttle logins; lockout counter per account not per IP; define threshold, observation window, duration; consider exponential backoff; avoid lockout DoS. | https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#protect-against-automated-attacks |
| CS-AUTH | Changing A User's Registered Email Address | Authentication | Email change: valid session, re-verify identity (MFA, or current password if no MFA), store new address as pending, send time-limited nonce links to confirm; separate flows with and without MFA. | https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#changing-a-users-registered-email-address |
| CS-AUTH | Logging and Monitoring | Authentication | Log and monitor authentication functions for attacks/failures. | https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#logging-and-monitoring |
| CS-SESSION | Session ID Entropy | Session Management | Session IDs at least 64 bits entropy; build with CSPRNG >=128 bits if custom. | https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html#session-id-entropy |
| CS-SESSION | Cookies | Session Management | Session cookie: Secure, HttpOnly, SameSite, __Host- prefix, no Domain attribute. | https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html#cookies |
| CS-SESSION | HTML5 Web Storage API | Session Management | Never keep session IDs/JWTs/refresh tokens in localStorage or sessionStorage. | https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html#html5-web-storage-api |
| CS-SESSION | Renew the Session ID After Any Privilege Level Change | Session Management | Regenerate session ID on login and any privilege change (session fixation). | https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html#renew-the-session-id-after-any-privilege-level-change |
| CS-SESSION | Session Expiration | Session Management | Idle + absolute timeouts enforced server-side; common idle: 2-5 min high-value, 15-30 min low-risk. | https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html#session-expiration |
| CS-SESSION | Manual Session Expiration | Session Management | Visible logout button that invalidates the session server-side. | https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html#manual-session-expiration |
| CS-SESSION | Web Content Caching and Clear-Site-Data | Session Management | Prevent caching of sensitive pages; clear client data on logout. | https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html#web-content-caching-and-clear-site-data |
| CS-SESSION | Reauthentication After Risk Events | Session Management | Force re-auth after risk events (suspicious activity, credential change). | https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html#reauthentication-after-risk-events |
| CS-UPLOAD | List Allowed Extensions | File Upload | Allow only business-required extensions; validate after decoding filename (double ext, null byte, case). | https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html#list-allowed-extensions |
| CS-UPLOAD | Content-Type Validation / File Signature Validation | File Upload | Check MIME type and magic bytes, but never trust either alone. | https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html#file-signature-validation |
| CS-UPLOAD | Filename Safety | File Upload | Rename to a random server-generated name (UUID); if user name kept: max length, restricted chars. | https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html#filename-safety |
| CS-UPLOAD | File Content Validation | File Upload | Re-encode images and strip metadata; scan with AV/sandbox; offer abuse reporting. | https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html#file-content-validation |
| CS-UPLOAD | File Storage Location | File Upload | Store on separate host, else outside webroot; block uploaded config files (.htaccess). | https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html#file-storage-location |
| CS-UPLOAD | User Permissions | File Upload | Only authenticated, authorized users can upload. | https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html#user-permissions |
| CS-UPLOAD | Upload and Download Limits | File Upload | Set max file size (after decompression too) and request limits on download. | https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html#upload-and-download-limits |
| CS-LOGGING | Which events to log | Logging | Log: input validation failures, authN success/failure, authZ failures, session failures, app errors, startups/shutdowns, admin/high-risk actions, data import/export, uploads, consent opt-ins, suspicious business logic, config changes. | https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html#which-events-to-log |
| CS-LOGGING | Event attributes | Logging | Each event: when, where, who (user/IP), what (type, severity, result). | https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html#event-attributes |
| CS-LOGGING | Data to exclude | Logging | Never log passwords, session IDs (hash if needed), access tokens, keys, connection strings, card/bank data, sensitive PII, opted-out data. | https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html#data-to-exclude |
| CS-LOGGING | Protection | Logging | Protect logs from tampering and unauthorized access; retention and disposal defined. | https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html#protection |
| CS-LOGGING | Log Injection | Logging | Encode/sanitize event data to stop log injection. | https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html#log-injection |
| CS-LOGVOCAB | The Vocabulary | Logging Vocabulary | Standard event names, e.g. authn_login_fail, authn_login_lock, authn_password_change, authz_fail, excess_rate_limit_exceeded, upload_validation, input_validation_fail. | https://cheatsheetseries.owasp.org/cheatsheets/Logging_Vocabulary_Cheat_Sheet.html#the-vocabulary |
| CS-PWSTORE | Introduction (summary bullets) | Password Storage | Argon2id min m=19 MiB, t=2, p=1; else scrypt N=2^17,r=8,p=1; legacy bcrypt cost>=10 (72-byte limit); FIPS: PBKDF2-HMAC-SHA256 600,000 iterations. | https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html |
| CS-PWSTORE | Salting / Peppering | Password Storage | Unique salt per password (libraries do this); optional pepper as defense in depth. | https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#salting |
| CS-PWSTORE | Upgrading the Work Factor | Password Storage | Plan to raise work factor over time; rehash on next login. | https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#upgrading-the-work-factor |
| CS-MFA | Quick Recommendations | Multifactor Authentication | Require MFA for all users or at least admins; offer TOTP; secure MFA reset procedure. | https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html#quick-recommendations |
| CS-MFA | When to Require MFA | Multifactor Authentication | Re-prompt MFA when changing password, email, disabling MFA, or elevating to admin. | https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html#when-to-require-mfa |
| CS-MFA | One-Time Password (OTP) Handling and Storage | Multifactor Authentication | OTPs: short TTL, single use, strict attempt limits, CSPRNG, not logged or stored plaintext, new OTP on resend. | https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html#one-time-password-otp-handling-and-storage |
| CS-MFA | Resetting MFA | Multifactor Authentication | Issue single-use recovery codes at MFA setup; rigorous identity check for support resets. | https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html#resetting-mfa |
| CS-MFA | Changing MFA Factors | Multifactor Authentication | Re-auth with an existing factor before changing factors; treat as high-risk. | https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html#changing-mfa-factors |
| CS-MFA | MFA Fatigue (Push Notification Bombing) | Multifactor Authentication | Rate-limit/number-match push prompts. | https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html#mfa-fatigue-push-notification-bombing |
| CS-MASSASSIGN | General Solutions | Mass Assignment | Bind input to DTOs that contain only user-editable fields; never bind directly to domain objects. | https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html#general-solutions |
| CS-AUTHZ | Deny by Default / Validate the Permissions on Every Request | Authorization | Deny by default; check permission on every request, server-side. | https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html#validate-the-permissions-on-every-request |
| CS-AUTHZ | Ensure Lookup IDs are Not Accessible Even When Guessed or Cannot Be Tampered With | Authorization | Object IDs must be authorization-checked even if unguessable (IDOR). | https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html#ensure-lookup-ids-are-not-accessible-even-when-guessed-or-cannot-be-tampered-with |
| CS-AUTHZ | Enforce Least Privileges | Authorization | Least privilege for users and services. | https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html#enforce-least-privileges |
| CS-AUTHZ | Implement Appropriate Logging | Authorization | Log authorization failures. | https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html#implement-appropriate-logging |
| CS-CSRF | Token-Based Mitigation | CSRF Prevention | Use framework CSRF protection; else synchronizer token (stateful) or signed double-submit cookie (stateless) on every state-changing request. | https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html#token-based-mitigation |
| CS-CSRF | Fetch Metadata headers | CSRF Prevention | Modern-browser option: reject cross-site state-changing requests via Sec-Fetch-Site. | https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html#fetch-metadata-headers |
| CS-CSRF | SameSite (Cookie Attribute) | CSRF Prevention | SameSite on session cookies as defense in depth. | https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html#samesite-cookie-attribute |
| CS-CSRF | Possible CSRF Vulnerabilities in Login Forms | CSRF Prevention | Protect login form against login CSRF. | https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html#possible-csrf-vulnerabilities-in-login-forms |
| CS-WEBHOOK | Signature Verification | Webhook Security | Per-webhook random secret (32 bytes); HMAC-SHA256 over raw body + timestamp + event id; constant-time compare; 401 with no reason on failure. | https://cheatsheetseries.owasp.org/cheatsheets/Webhook_Security_Cheat_Sheet.html#signature-verification |
| CS-WEBHOOK | Replay, Duplicates, and Abuse | Webhook Security | Reject timestamps outside a small tolerance (5 min is Stripe's default); dedupe by event id; idempotent side effects; don't assume ordering. | https://cheatsheetseries.owasp.org/cheatsheets/Webhook_Security_Cheat_Sheet.html#replay-duplicates-and-abuse |
| CS-WEBHOOK | Secret Management | Webhook Security | Signing secrets in a secrets manager, one per webhook; rotation with overlap window; redact from logs. | https://cheatsheetseries.owasp.org/cheatsheets/Webhook_Security_Cheat_Sheet.html#secret-management |
| CS-WEBHOOK | Endpoint Hardening | Webhook Security | HTTPS only; POST only (405 otherwise); max body size and schema validation; CSRF-exempt only that route; 200 only after durable queueing; dead-letter queue. | https://cheatsheetseries.owasp.org/cheatsheets/Webhook_Security_Cheat_Sheet.html#endpoint-hardening |
| CS-WEBHOOK | Quick Reference Checklist | Webhook Security | Publisher side: SSRF checks on callback URLs, throttle/backoff/retry cap. | https://cheatsheetseries.owasp.org/cheatsheets/Webhook_Security_Cheat_Sheet.html#quick-reference-checklist |
| CS-SSRF | Case 1: Application can send request only to identified and trusted applications | SSRF Prevention | Allowlist destination domains/IPs; disable redirect following. | https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html#case-1-application-can-send-request-only-to-identified-and-trusted-applications |
| CS-SSRF | Case 2: Application can send requests to ANY external IP address or domain name | SSRF Prevention | Validate resolved IPs (block private/loopback/link-local), guard against DNS rebinding. | https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html#case-2-application-can-send-requests-to-any-external-ip-address-or-domain-name |
| CS-SECRETS | 2.4 Automate Secrets Management | Secrets Management | Automate provisioning and rotation of secrets. | https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html#24-automate-secrets-management |
| CS-SECRETS | 2.3 Access Control / 2.6 Auditing | Secrets Management | Least-privilege access to secrets; audit all secret access. | https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html#23-access-control |
| CS-SECRETS | 2.7 Secret Lifecycle | Secrets Management | Define creation, rotation, revocation, expiry for each secret. | https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html#27-secret-lifecycle |
| CS-SECRETS | 3 Continuous Integration (CI) and Continuous Deployment (CD) | Secrets Management | Keep runtime secrets out of the pipeline (service fetches its own); pipelines use short-lived OIDC tokens, scoped per job/stage (details in CI/CD Security cheat sheet). | https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html#3-continuous-integration-ci-and-continuous-deployment-cd |
| CS-HEADERS | Security Headers | HTTP Headers | HSTS, CSP, X-Content-Type-Options nosniff, Referrer-Policy, frame-ancestors/X-Frame-Options, COOP, Permissions-Policy; remove Server/X-Powered-By. | https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html#security-headers |
| CS-INPUT | Allowlist vs Denylist | Input Validation | Prefer allowlist validation server-side, syntactic and semantic. | https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html#allowlist-vs-denylist |
| CS-INPUT | Email Address Validation | Input Validation | Use a maintained email-validation library; format validation does not prove mailbox access (defers to Email Validation and Verification sheet). | https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html#email-address-validation |
| CS-ERROR | Objective / Proposition | Error Handling | Configure a global error handler so unexpected errors return a generic response and details (e.g. stack/version info) are not disclosed to the user. | https://cheatsheetseries.owasp.org/cheatsheets/Error_Handling_Cheat_Sheet.html |
| CS-EMAIL | Email Ownership Verification | Email Validation and Verification | Verification tokens: CSPRNG, single-use, time-limited; do not activate accounts before verification completes. | https://cheatsheetseries.owasp.org/cheatsheets/Email_Validation_and_Verification_Cheat_Sheet.html#email-ownership-verification |
| CS-EMAIL | Prevent Account Pre-Hijacking | Email Validation and Verification | When mailbox owner claims a never-verified registration, invalidate its password, sessions and linked identities. | https://cheatsheetseries.owasp.org/cheatsheets/Email_Validation_and_Verification_Cheat_Sheet.html#prevent-account-pre-hijacking |
| CS-EMAIL | Email Change Workflows | Email Validation and Verification | Re-authenticate, notify the old address, confirm the new address (both for high-risk systems). | https://cheatsheetseries.owasp.org/cheatsheets/Email_Validation_and_Verification_Cheat_Sheet.html#email-change-workflows |
| CS-EMAIL | Logging and Monitoring | Email Validation and Verification | Log verification attempts/failures; never log tokens or full verification/reset URLs. | https://cheatsheetseries.owasp.org/cheatsheets/Email_Validation_and_Verification_Cheat_Sheet.html#logging-and-monitoring |

## 5. OWASP Top 10 (2025 current; 2021 for older references)

Verified from OWASP/Top10 repo files 2025/docs/en/index.md ("Welcome to the OWASP Top 10:2025 Release") and 2021/docs/en/index.md. owasp.org itself was blocked here.

| source_id | section | title | concrete requirement (one line, your words) | url |
|---|---|---|---|---|
| OWASP-TOP10-2025 | A01:2025 | Broken Access Control | Plan must define who may do each action on each object. | https://github.com/OWASP/Top10/blob/master/2025/docs/en/A01_2025-Broken_Access_Control.md |
| OWASP-TOP10-2025 | A02:2025 | Security Misconfiguration | Hardened, repeatable config; no defaults/debug in prod. | https://github.com/OWASP/Top10/blob/master/2025/docs/en/A02_2025-Security_Misconfiguration.md |
| OWASP-TOP10-2025 | A03:2025 | Software Supply Chain Failures | Track and vet dependencies/build pipeline. | https://github.com/OWASP/Top10/blob/master/2025/docs/en/A03_2025-Software_Supply_Chain_Failures.md |
| OWASP-TOP10-2025 | A04:2025 | Cryptographic Failures | Encrypt in transit/at rest; strong password hashing. | https://github.com/OWASP/Top10/blob/master/2025/docs/en/A04_2025-Cryptographic_Failures.md |
| OWASP-TOP10-2025 | A05:2025 | Injection | Parameterize queries; encode output. | https://github.com/OWASP/Top10/blob/master/2025/docs/en/A05_2025-Injection.md |
| OWASP-TOP10-2025 | A06:2025 | Insecure Design | Threat-model and set security requirements up front. | https://github.com/OWASP/Top10/blob/master/2025/docs/en/A06_2025-Insecure_Design.md |
| OWASP-TOP10-2025 | A07:2025 | Authentication Failures | Strong auth, anti-brute-force, safe recovery, session handling. | https://github.com/OWASP/Top10/blob/master/2025/docs/en/A07_2025-Authentication_Failures.md |
| OWASP-TOP10-2025 | A08:2025 | Software or Data Integrity Failures | Verify integrity of code, updates, and serialized data. | https://github.com/OWASP/Top10/blob/master/2025/docs/en/A08_2025-Software_or_Data_Integrity_Failures.md |
| OWASP-TOP10-2025 | A09:2025 | Security Logging and Alerting Failures | Log security events and alert on them. | https://github.com/OWASP/Top10/blob/master/2025/docs/en/A09_2025-Security_Logging_and_Alerting_Failures.md |
| OWASP-TOP10-2025 | A10:2025 | Mishandling of Exceptional Conditions | Handle errors safely; fail closed. | https://github.com/OWASP/Top10/blob/master/2025/docs/en/A10_2025-Mishandling_of_Exceptional_Conditions.md |
| OWASP-TOP10-2021 | A01:2021 | Broken Access Control | (2021 list, for older citations) | https://github.com/OWASP/Top10/blob/master/2021/docs/en/A01_2021-Broken_Access_Control.md |
| OWASP-TOP10-2021 | A02:2021 | Cryptographic Failures | | https://github.com/OWASP/Top10/blob/master/2021/docs/en/A02_2021-Cryptographic_Failures.md |
| OWASP-TOP10-2021 | A03:2021 | Injection | | https://github.com/OWASP/Top10/blob/master/2021/docs/en/A03_2021-Injection.md |
| OWASP-TOP10-2021 | A04:2021 | Insecure Design | | https://github.com/OWASP/Top10/blob/master/2021/docs/en/A04_2021-Insecure_Design.md |
| OWASP-TOP10-2021 | A05:2021 | Security Misconfiguration | | https://github.com/OWASP/Top10/blob/master/2021/docs/en/A05_2021-Security_Misconfiguration.md |
| OWASP-TOP10-2021 | A06:2021 | Vulnerable and Outdated Components | | https://github.com/OWASP/Top10/blob/master/2021/docs/en/A06_2021-Vulnerable_and_Outdated_Components.md |
| OWASP-TOP10-2021 | A07:2021 | Identification and Authentication Failures | | https://github.com/OWASP/Top10/blob/master/2021/docs/en/A07_2021-Identification_and_Authentication_Failures.md |
| OWASP-TOP10-2021 | A08:2021 | Software and Data Integrity Failures | | https://github.com/OWASP/Top10/blob/master/2021/docs/en/A08_2021-Software_and_Data_Integrity_Failures.md |
| OWASP-TOP10-2021 | A09:2021 | Security Logging and Monitoring Failures | | https://github.com/OWASP/Top10/blob/master/2021/docs/en/A09_2021-Security_Logging_and_Monitoring_Failures.md |
| OWASP-TOP10-2021 | A10:2021 | Server-Side Request Forgery (SSRF) | | https://github.com/OWASP/Top10/blob/master/2021/docs/en/A10_2021-Server-Side_Request_Forgery_%28SSRF%29.md |

The per-risk file names above come from the links in the verified index files; the individual risk pages were not opened.

## 6. OWASP API Security Top 10 – 2023

Verified from OWASP/API-Security repo editions/2023/en/0x11-t10.md.

| source_id | section | title | concrete requirement (one line, your words) | url |
|---|---|---|---|---|
| OWASP-API10 | API1:2023 | Broken Object Level Authorization | Check object-level authorization in every function that takes an object id. | https://github.com/OWASP/API-Security/blob/master/editions/2023/en/0xa1-broken-object-level-authorization.md |
| OWASP-API10 | API2:2023 | Broken Authentication | Implement auth/token handling correctly; protect against credential and token abuse. | https://github.com/OWASP/API-Security/blob/master/editions/2023/en/0xa2-broken-authentication.md |
| OWASP-API10 | API3:2023 | Broken Object Property Level Authorization | Authorize per property: no excessive data exposure, no mass assignment. | https://github.com/OWASP/API-Security/blob/master/editions/2023/en/0xa3-broken-object-property-level-authorization.md |
| OWASP-API10 | API4:2023 | Unrestricted Resource Consumption | Limit request rate, payload size, pagination and paid-resource use (email/SMS). | https://github.com/OWASP/API-Security/blob/master/editions/2023/en/0xa4-unrestricted-resource-consumption.md |
| OWASP-API10 | API5:2023 | Broken Function Level Authorization | Separate and check admin vs regular functions. | https://github.com/OWASP/API-Security/blob/master/editions/2023/en/0xa5-broken-function-level-authorization.md |
| OWASP-API10 | API6:2023 | Unrestricted Access to Sensitive Business Flows | Protect business flows (buy, post, sign up) from automated abuse. | https://github.com/OWASP/API-Security/blob/master/editions/2023/en/0xa6-unrestricted-access-to-sensitive-business-flows.md |
| OWASP-API10 | API7:2023 | Server Side Request Forgery | Validate user-supplied URIs before fetching. | https://github.com/OWASP/API-Security/blob/master/editions/2023/en/0xa7-server-side-request-forgery.md |
| OWASP-API10 | API8:2023 | Security Misconfiguration | Secure config of API and supporting systems. | https://github.com/OWASP/API-Security/blob/master/editions/2023/en/0xa8-security-misconfiguration.md |
| OWASP-API10 | API9:2023 | Improper Inventory Management | Keep inventory of hosts and API versions; retire old ones. | https://github.com/OWASP/API-Security/blob/master/editions/2023/en/0xa9-improper-inventory-management.md |
| OWASP-API10 | API10:2023 | Unsafe Consumption of APIs | Treat third-party API data as untrusted. | https://github.com/OWASP/API-Security/blob/master/editions/2023/en/0xaa-unsafe-consumption-of-apis.md |

## 7. NIST SP 800-63B-4 (final, published 2025-07-31; supersedes SP 800-63B of 2020-03-02)

Status and date verified on csrc.nist.gov/pubs/sp/800/63/b/4/final. Requirement text verified via WebFetch of pages.nist.gov/800-63-4/sp800-63b.html and .../sp800-63b/session (stored copies). The HTML does not print section numbers; numbers below are derived from heading order in the document's ToC and match the anchors (#passwordver, #throttle, #bindings, #sesscookies, #sessionreauthn, #monitoring). Treat the numbers as VERIFIED-BY-ORDER, not read off the page. PDF (nvlpubs.nist.gov) was blocked, so page numbers were not checked.

| source_id | section | title | concrete requirement (one line, your words) | url |
|---|---|---|---|---|
| NIST63B | 3.1.1.2 | Password Verifiers | Min 15 chars when password is sole factor; min 8 when only used with MFA. (SHALL) | https://pages.nist.gov/800-63-4/sp800-63b.html#passwordver |
| NIST63B | 3.1.1.2 | Password Verifiers | Max length SHOULD be at least 64. | https://pages.nist.gov/800-63-4/sp800-63b.html#passwordver |
| NIST63B | 3.1.1.2 | Password Verifiers | SHALL check new passwords against a blocklist of common, expected or compromised values. | https://pages.nist.gov/800-63-4/sp800-63b.html#passwordver |
| NIST63B | 3.1.1.2 | Password Verifiers | SHALL NOT impose composition rules; SHALL NOT require periodic change; SHALL force change on evidence of compromise. | https://pages.nist.gov/800-63-4/sp800-63b.html#passwordver |
| NIST63B | 3.1.1.1 | Password Authenticators | Rules for user choice / rejection and re-selection of blocklisted passwords. | https://pages.nist.gov/800-63-4/sp800-63b.html |
| NIST63B | 3.2.2 | Rate Limiting (Throttling) | SHALL limit consecutive failed attempts per authenticator to no more than 100, then disable it until rebound (agencies may set lower). | https://pages.nist.gov/800-63-4/sp800-63b.html#throttle |
| NIST63B | 2.1.3 | Reauthentication (AAL1) | Overall reauth timeout SHOULD be <= 30 days; inactivity timeout optional. | https://pages.nist.gov/800-63-4/sp800-63b.html |
| NIST63B | 2.2.3 | Reauthentication (AAL2) | Overall timeout SHALL be set, SHOULD be <= 24 hours; inactivity timeout SHOULD be <= 1 hour. | https://pages.nist.gov/800-63-4/sp800-63b.html |
| NIST63B | 2.3.3 | Reauthentication (AAL3) | Overall timeout SHALL be <= 12 hours; inactivity timeout SHOULD be <= 15 minutes. | https://pages.nist.gov/800-63-4/sp800-63b.html |
| NIST63B | 4.2 | Recovery (account recovery; subsections Saved recovery codes #savedrecovery, Issued recovery codes #issuedrecovery) | Account recovery methods (saved/issued recovery codes etc.). Heading text "Recovery" from anchor only: PARTLY UNVERIFIED. | https://pages.nist.gov/800-63-4/sp800-63b.html |
| NIST63B | 5.1 | Session Bindings | Session secrets from an approved RBG, at least 64 bits. | https://pages.nist.gov/800-63-4/sp800-63b/session |
| NIST63B | 5.1.1 | Browser Cookies | Session cookies SHALL be HTTPS-only; SHOULD be HttpOnly. | https://pages.nist.gov/800-63-4/sp800-63b/session |
| NIST63B | 5.1 | Session Bindings | Secrets erased/invalidated when the subscriber logs out. | https://pages.nist.gov/800-63-4/sp800-63b/session |
| NIST63B | 5.2 | Reauthentication | Periodic reauth SHALL confirm presence; session SHALL end when either timeout expires; successful reauth resets both timeouts. | https://pages.nist.gov/800-63-4/sp800-63b/session |
| NIST63B | 5.3 | Session Monitoring | (heading verified; content not extracted) UNVERIFIED content. | https://pages.nist.gov/800-63-4/sp800-63b/session |

## 8. Verification log

- `check_ids.py` (kept outside the download folder) parsed every `V<n>[.<n>[.<n>]]` token in this file, expanded ranges like V16.4.1-3, and compared against the ASVS 5.0.0 release JSON: 262 distinct ids cited, 0 missing.
- Second check compared each section-2 row's section title and level against the JSON: 0 mismatches.
- Blocked hosts this session: owasp.org, mas.owasp.org, pages.nist.gov (curl; WebFetch worked through stored copies), nvlpubs.nist.gov. All OWASP content was verified from the official GitHub source repos instead.
- UNVERIFIED items: MASVS point release number; mas.owasp.org URL pattern; NIST63B section numbers (derived from heading order, not printed on page); NIST63B 4.2 heading text; NIST63B 5.3 content; Top 10 per-risk page contents (only list/ids verified).
