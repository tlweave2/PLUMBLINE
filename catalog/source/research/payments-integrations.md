# onplan requirements research: payments, billing, webhooks, integrations, API design

Researched 2026-12-22. Every row below was read on the page at the URL given (via WebFetch), unless the row says **UNVERIFIED**. "Section" is the heading or section number as it appears on the page. Requirement text is a paraphrase, not a quote, unless in quotes.

Note: docs.stripe.com page fetches were served from a stored copy dated 2026-12-10 to 2026-12-22.

---

## 1. Stripe

### STRIPE-GOLIVE: Go-live checklist (https://docs.stripe.com/get-started/checklist/go-live)

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| STRIPE-GOLIVE | Set the API version | Go-live checklist | Pin/upgrade the API version (Dashboard default, or set in SDK for dynamic languages); webhook events use the account version unless the endpoint pins one. | https://docs.stripe.com/get-started/checklist/go-live |
| STRIPE-GOLIVE | Handle edge cases | Go-live checklist | Test with incomplete, invalid and duplicate data (retry the same request); have a non-developer test too. | https://docs.stripe.com/get-started/checklist/go-live |
| STRIPE-GOLIVE | Review your API error handling | Go-live checklist | Handle every error type; show users card errors (`card_error`) differently from backend errors (`invalid_request_error`). | https://docs.stripe.com/get-started/checklist/go-live |
| STRIPE-GOLIVE | Review your logging | Go-live checklist | Keep your own logs of important Stripe calls, and make sure logs never hold card details or PII. | https://docs.stripe.com/get-started/checklist/go-live |
| STRIPE-GOLIVE | Ensure you're not relying on test objects | Go-live checklist | Sandbox products/prices/coupons don't exist in live; recreate live objects with the same IDs. | https://docs.stripe.com/get-started/checklist/go-live |
| STRIPE-GOLIVE | Ensure you've registered your production webhooks | Go-live checklist | Register live webhook endpoints; endpoint must handle delayed and duplicate events and not depend on event order. | https://docs.stripe.com/get-started/checklist/go-live |
| STRIPE-GOLIVE | Subscribe to the API announcements mailing list | Go-live checklist | Subscribe to Stripe's API updates list. | https://docs.stripe.com/get-started/checklist/go-live |
| STRIPE-GOLIVE | Change and secure your API keys | Go-live checklist | Rotate keys before launch, keep keys out of code, follow secret-key best practices. | https://docs.stripe.com/get-started/checklist/go-live |

### STRIPE-WEBHOOKS: Receive Stripe events (https://docs.stripe.com/webhooks)

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| STRIPE-WEBHOOKS | Set up your endpoint | Receive Stripe events in your webhook endpoint | Endpoint must be a publicly reachable HTTPS URL (max 16 event destinations). | https://docs.stripe.com/webhooks |
| STRIPE-WEBHOOKS | Create a handler | Receive Stripe events in your webhook endpoint | Accept POST JSON, verify with `Stripe-Signature` + `whsec_` secret, return 2xx before complex logic. | https://docs.stripe.com/webhooks |
| STRIPE-WEBHOOKS | Create a handler > Don't manipulate the raw body request | Receive Stripe events in your webhook endpoint | Verify against the unmodified raw request body; framework body parsing breaks verification. | https://docs.stripe.com/webhooks |
| STRIPE-WEBHOOKS | Event delivery behaviors > Automatic retries | Receive Stripe events in your webhook endpoint | Live mode retries for up to 3 days with exponential backoff; sandbox retries 3 times over a few hours. | https://docs.stripe.com/webhooks |
| STRIPE-WEBHOOKS | Event delivery behaviors > Manual retries | Receive Stripe events in your webhook endpoint | Dashboard resend works up to 15 days, CLI resend up to 30 days; manual resend doesn't cancel automatic retries. | https://docs.stripe.com/webhooks |
| STRIPE-WEBHOOKS | Event delivery behaviors > Event ordering | Receive Stripe events in your webhook endpoint | Order isn't guaranteed; don't use `created` to order or dedupe; track event IDs; fetch missing objects from the API. | https://docs.stripe.com/webhooks |
| STRIPE-WEBHOOKS | Event delivery behaviors > API versioning | Receive Stripe events in your webhook endpoint | Event shape is fixed by the account API version when the event occurred; events are immutable. | https://docs.stripe.com/webhooks |
| STRIPE-WEBHOOKS | Fix HTTP status codes | Receive Stripe events in your webhook endpoint | 3xx redirects count as failures; TLS 1.2+ required; timeouts mean defer work and respond immediately. | https://docs.stripe.com/webhooks |
| STRIPE-WEBHOOKS | Best practices > Handle duplicate events | Receive Stripe events in your webhook endpoint | Log processed event IDs and skip repeats; for two separate events, dedupe on `data.object` id + `event.type`. | https://docs.stripe.com/webhooks |
| STRIPE-WEBHOOKS | Best practices > Only listen to event types your integration requires | Receive Stripe events in your webhook endpoint | Subscribe only to needed event types, not all. | https://docs.stripe.com/webhooks |
| STRIPE-WEBHOOKS | Best practices > Handle events asynchronously | Receive Stripe events in your webhook endpoint | Push events onto an async queue to survive spikes (e.g., start-of-month renewals). | https://docs.stripe.com/webhooks |
| STRIPE-WEBHOOKS | Best practices > Exempt webhook route from CSRF protection | Receive Stripe events in your webhook endpoint | Exempt the webhook route from framework CSRF checks. | https://docs.stripe.com/webhooks |
| STRIPE-WEBHOOKS | Best practices > Receive events with an HTTPS server | Receive Stripe events in your webhook endpoint | HTTPS with a valid cert is required in live mode; only TLS 1.2 and 1.3. | https://docs.stripe.com/webhooks |
| STRIPE-WEBHOOKS | Best practices > Roll endpoint signing secrets periodically | Receive Stripe events in your webhook endpoint | Roll signing secrets periodically or on suspicion; old secret can stay valid up to 7 days. | https://docs.stripe.com/webhooks |
| STRIPE-WEBHOOKS | Best practices > Verify events are sent from Stripe | Receive Stripe events in your webhook endpoint | Use both IP allowlisting and signature verification before acting on an event. | https://docs.stripe.com/webhooks |
| STRIPE-WEBHOOKS | Verify webhook signatures manually (Steps 1-4) | Receive Stripe events in your webhook endpoint | HMAC-SHA256 over `t.payload`; accept only `v1`; constant-time compare; reject outside tolerance; ignore unknown header entries. | https://docs.stripe.com/webhooks |
| STRIPE-WEBHOOKS | Preventing replay attacks | Receive Stripe events in your webhook endpoint | Default timestamp tolerance 5 minutes; never set tolerance 0; keep server clock synced with NTP. | https://docs.stripe.com/webhooks |
| STRIPE-WEBHOOKS | Quickly return a 2xx response | Receive Stripe events in your webhook endpoint | Return 2xx before work that could time out (e.g., before marking invoice paid in accounting). | https://docs.stripe.com/webhooks |

### STRIPE-IDEMP: Idempotent requests (https://docs.stripe.com/api/idempotent_requests)

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| STRIPE-IDEMP | Idempotent requests | Idempotent requests | Send an `Idempotency-Key` on every create/update POST so network retries never double-charge or double-create. | https://docs.stripe.com/api/idempotent_requests |
| STRIPE-IDEMP | Idempotent requests | Idempotent requests | Keys: client-generated, V4 UUID or similar entropy, up to 255 chars, never PII (e.g., not an email). | https://docs.stripe.com/api/idempotent_requests |
| STRIPE-IDEMP | Idempotent requests | Idempotent requests | v1 saves the first response (including 500s) and replays it; keys pruned after at least 24 hours. | https://docs.stripe.com/api/idempotent_requests |
| STRIPE-IDEMP | Idempotent requests | Idempotent requests | Reusing a key with different parameters errors; validation failures and concurrent conflicts aren't saved and can be retried. | https://docs.stripe.com/api/idempotent_requests |
| STRIPE-IDEMP | Idempotent requests | Idempotent requests | Don't send keys on GET/DELETE (already idempotent). | https://docs.stripe.com/api/idempotent_requests |

### STRIPE-SUBS: How subscriptions work (https://docs.stripe.com/billing/subscriptions/overview)

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| STRIPE-SUBS | Subscription statuses | How subscriptions work | Model all statuses: trialing, active, incomplete, incomplete_expired, past_due, canceled, unpaid, paused. | https://docs.stripe.com/billing/subscriptions/overview |
| STRIPE-SUBS | Handle the invoice | How subscriptions work | First invoice for `charge_automatically` must be paid within 23 hours or the subscription goes `incomplete_expired` and the invoice is voided. | https://docs.stripe.com/billing/subscriptions/overview |
| STRIPE-SUBS | Provision access to your product | How subscriptions work | Grant access on `active` (or active entitlements); track via webhooks. | https://docs.stripe.com/billing/subscriptions/overview |
| STRIPE-SUBS | Subscription statuses (`unpaid` row) | How subscriptions work | Revoke access when status is `unpaid`. | https://docs.stripe.com/billing/subscriptions/overview |
| STRIPE-SUBS | Handle unpaid subscriptions | How subscriptions work | Failed renewal -> `past_due`; after retries, Dashboard setting chooses stay past_due / unpaid / canceled. | https://docs.stripe.com/billing/subscriptions/overview |
| STRIPE-SUBS | Cancel the subscription | How subscriptions work | Canceled is terminal; resubscribe requires a new subscription and new payment info. | https://docs.stripe.com/billing/subscriptions/overview |
| STRIPE-SUBS | Initial payment requires a payment method | How subscriptions work | On `invoice.payment_failed`, notify customer, collect new method, set it as default, wait for `invoice.paid`; Smart Retries do not retry the initial `incomplete` payment. | https://docs.stripe.com/billing/subscriptions/overview |
| STRIPE-SUBS | Handle failed recurring payments | How subscriptions work | Listen to `invoice.payment_failed`, watch for past_due/unpaid transitions, notify customer to update payment method. | https://docs.stripe.com/billing/subscriptions/overview |
| STRIPE-SUBS | Requires action | How subscriptions work | On `invoice.payment_action_required`, tell the customer to authenticate (3DS) and use `stripe.handleNextAction`; confirm `invoice.paid` before provisioning. | https://docs.stripe.com/billing/subscriptions/overview |
| STRIPE-SUBS | Payment methods with delayed payment confirmation | How subscriptions work | ACH-style methods can go straight to `active` then later `past_due`; design access control for that. | https://docs.stripe.com/billing/subscriptions/overview |

### STRIPE-RETRIES: Automate payment retries / Smart Retries (https://docs.stripe.com/billing/revenue-recovery/smart-retries)

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| STRIPE-RETRIES | Smart Retries | Automate payment retries | Default for new accounts: up to 8 retries within 2 weeks; windows 1 wk to 2 months. | https://docs.stripe.com/billing/revenue-recovery/smart-retries |
| STRIPE-RETRIES | (intro) | Automate payment retries | No retry when no payment method, hard decline, India-issued card, disconnected Connect account, or unsupported method (Cash App Pay, Amazon Pay). | https://docs.stripe.com/billing/revenue-recovery/smart-retries |
| STRIPE-RETRIES | Payment method ordering | Automate payment retries | Retries use subscription default PM first; update the field that actually failed. | https://docs.stripe.com/billing/revenue-recovery/smart-retries |
| STRIPE-RETRIES | Webhook events | Automate payment retries | Use `invoice.payment_failed` (`attempt_count`); `next_payment_attempt` shows next retry (on `invoice.updated` for automations users). | https://docs.stripe.com/billing/revenue-recovery/smart-retries |
| STRIPE-RETRIES | Hard decline codes | Automate payment retries | Hard declines (lost_card, stolen_card, authentication_required, etc.) only retry after a new payment method. | https://docs.stripe.com/billing/revenue-recovery/smart-retries |
| STRIPE-RETRIES | Custom retry schedule | Automate payment retries | Custom: up to 3 retries; on final failure choose cancel / mark unpaid / leave past_due / pause. | https://docs.stripe.com/billing/revenue-recovery/smart-retries |

### STRIPE-EMAILS: Automate customer emails (https://docs.stripe.com/billing/revenue-recovery/customer-emails)

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| STRIPE-EMAILS | (intro) | Automate customer emails | Minimum: let customers confirm payments and correct failed payments. | https://docs.stripe.com/billing/revenue-recovery/customer-emails |
| STRIPE-EMAILS | Failed payment notifications | Automate customer emails | Enable email after each failed subscription payment with link to update payment method. | https://docs.stripe.com/billing/revenue-recovery/customer-emails |
| STRIPE-EMAILS | Trial ending reminders | Automate customer emails | Optional reminder 7 days before free trial ends. | https://docs.stripe.com/billing/revenue-recovery/customer-emails |
| STRIPE-EMAILS | Renewal reminders | Automate customer emails | Upcoming-renewal emails only for `charge_automatically`; date shown in customer's time zone, else account TZ, else UTC. | https://docs.stripe.com/billing/revenue-recovery/customer-emails |
| STRIPE-EMAILS | Payment confirmation notifications | Automate customer emails | Send hosted link (plus reminders) when a payment needs 3DS confirmation. | https://docs.stripe.com/billing/revenue-recovery/customer-emails |
| STRIPE-EMAILS | Expiring card notifications | Automate customer emails | Email 1 month before default card expires. | https://docs.stripe.com/billing/revenue-recovery/customer-emails |
| STRIPE-EMAILS | Test your configuration | Automate customer emails | Sandbox emails only go to confirmed team-member addresses; payment-confirmation emails never send from sandbox. | https://docs.stripe.com/billing/revenue-recovery/customer-emails |

### STRIPE-RECEIPTS: Receipts and paid invoices (https://docs.stripe.com/receipts)

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| STRIPE-RECEIPTS | Before you begin | Receipts and paid invoices | Auto receipts need a recipient email and live mode; test payments don't email receipts. | https://docs.stripe.com/receipts |
| STRIPE-RECEIPTS | Automatically send receipts | Receipts and paid invoices | Turn on Successful payments and Refunds receipts in Customer emails settings; `receipt_email` forces a receipt. | https://docs.stripe.com/receipts |
| STRIPE-RECEIPTS | Receipt URLs > Expired receipt URLs | Receipts and paid invoices | Receipt links expire after 30 days; link via `receipt_url`. | https://docs.stripe.com/receipts |
| STRIPE-RECEIPTS | Business information > Support requirements | Receipts and paid invoices | Receipts must show legal business name, support address, support email, privacy policy URL. | https://docs.stripe.com/receipts |
| STRIPE-RECEIPTS | Paid invoice receipts | Receipts and paid invoices | One-time Checkout payments need `invoice_creation[enabled]=true` for an itemized invoice. | https://docs.stripe.com/receipts |

### STRIPE-REFUNDS: Refund and cancel payments (https://docs.stripe.com/refunds)

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| STRIPE-REFUNDS | (intro) | Refund and cancel payments | Cancel before completion is free; refunds may cost a fee and original processing fees aren't returned. | https://docs.stripe.com/refunds |
| STRIPE-REFUNDS | (intro) | Refund and cancel payments | Refunds draw on available balance; card refunds wait as pending up to 45 days then fail `insufficient_funds`. | https://docs.stripe.com/refunds |
| STRIPE-REFUNDS | Issue refunds | Refund and cancel payments | Multiple partial refunds allowed; total can't exceed the original charge; `requires_capture` intents must be canceled, not refunded. | https://docs.stripe.com/refunds |
| STRIPE-REFUNDS | Refund destinations | Refund and cancel payments | Refunds go only to the original payment method. | https://docs.stripe.com/refunds |
| STRIPE-REFUNDS | Handle failed refunds | Refund and cancel payments | Handle `refund.failed`; arrange another way to refund the customer. | https://docs.stripe.com/refunds |
| STRIPE-REFUNDS | Trace a refund | Refund and cancel payments | Customer sees credit ~5-10 business days later; ARN available up to 7 business days. | https://docs.stripe.com/refunds |
| STRIPE-REFUNDS | Refund events | Refund and cancel payments | At minimum listen for `refund.created`; also `refund.updated`, `refund.failed`, `charge.refunded`; build customer/team notifications. | https://docs.stripe.com/refunds |
| STRIPE-REFUNDS | Refund requests | Refund and cancel payments | Stripe emails refund notice only if charge has a customer with email and the setting is on. | https://docs.stripe.com/refunds |

### STRIPE-DISPUTES: How disputes work / Respond to disputes

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| STRIPE-DISPUTES | Receive a dispute | How disputes work | Disputed amount + fee debited at open; you can't refund a payment while its dispute is open. | https://docs.stripe.com/disputes/how-disputes-work |
| STRIPE-DISPUTES | Dispute timing | How disputes work | Customers file usually within 120 days; you respond usually within 7-21 days; decision ~60-75 days after evidence. | https://docs.stripe.com/disputes/how-disputes-work |
| STRIPE-DISPUTES | Inquiries | How disputes work | Always respond to inquiries (`warning_needs_response`); no response can escalate to an unwinnable chargeback. | https://docs.stripe.com/disputes/how-disputes-work |
| STRIPE-DISPUTES | Early fraud warnings | How disputes work | Listen for `radar.early_fraud_warning.created`; consider proactive refund when amount <= dispute fee. | https://docs.stripe.com/disputes/how-disputes-work |
| STRIPE-DISPUTES | Dispute fees | How disputes work | Dispute received fee (generally nonrefundable) plus possible countered fee. | https://docs.stripe.com/disputes/how-disputes-work |
| STRIPE-DISPUTES-RESP | (intro) | Respond to disputes | Listen for `charge.dispute.created`; missing the deadline loses the dispute automatically. | https://docs.stripe.com/disputes/responding |
| STRIPE-DISPUTES-RESP | Respond in the Dashboard | Respond to disputes | Evidence can be submitted once and can't be edited after sending. | https://docs.stripe.com/disputes/responding |
| STRIPE-DISPUTES-RESP | Understand the complaint | Respond to disputes | Keep records of all customer communications for evidence. | https://docs.stripe.com/disputes/responding |
| STRIPE-DISPUTES-RESP | Decide how to respond | Respond to disputes | Accepting refunds the disputed amount and is irreversible. | https://docs.stripe.com/disputes/responding |

### STRIPE-3DS: 3D Secure / SCA

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| STRIPE-3DS | (intro) | 3D Secure authentication | SCA (PSD2 EEA, UK, India, Japan, Australia) may require 3DS for card payments; optional elsewhere. | https://docs.stripe.com/payments/3d-secure |
| STRIPE-3DS-FLOW | (note at top) | Authenticate with 3D Secure | Use Payment Intents / Setup Intents (3DS2, SCA compliant); 3DS1 unsupported by major brands. | https://docs.stripe.com/payments/3d-secure/authentication-flow |
| STRIPE-3DS-FLOW | Control the 3DS flow | Authenticate with 3D Secure | Stripe triggers 3DS automatically when mandated; handle `requires_action`; off-session payments may not support 3DS. | https://docs.stripe.com/payments/3d-secure/authentication-flow |
| STRIPE-3DS-FLOW | Display the 3DS flow | Authenticate with 3D Secure | Provide `return_url`; CSP must allow js.stripe.com and hooks.stripe.com frames; don't sandbox the 3DS iframe. | https://docs.stripe.com/payments/3d-secure/authentication-flow |
| STRIPE-3DS-FLOW | Display the 3DS flow (Android/iOS) | Authenticate with 3D Secure | Mobile 3DS timeout must be at least 5 minutes to stay SCA compliant. | https://docs.stripe.com/payments/3d-secure/authentication-flow |
| STRIPE-3DS-FLOW | Disputes and liability shift | Authenticate with 3D Secure | Liability shift is expected but never guaranteed; still respond to inquiries on 3DS charges. | https://docs.stripe.com/payments/3d-secure/authentication-flow |

### STRIPE-PORTAL: Integrate the customer portal (https://docs.stripe.com/customer-management/integrate-customer-portal)

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| STRIPE-PORTAL | Configure the portal | Integrate the customer portal with the API | Configure portal features separately for sandbox and live; plan switching needs a product catalog. | https://docs.stripe.com/customer-management/integrate-customer-portal |
| STRIPE-PORTAL | Enable browser binding | Integrate the customer portal with the API | Recommended: enable `features.browser_binding` so a portal link only works in the first browser. | https://docs.stripe.com/customer-management/integrate-customer-portal |
| STRIPE-PORTAL | Implement a redirect on your site | Integrate the customer portal with the API | Authenticate the user on your site, then create a short-lived portal session server-side (POST) and redirect; set `return_url`. | https://docs.stripe.com/customer-management/integrate-customer-portal |
| STRIPE-PORTAL | Listen to webhooks | Integrate the customer portal with the API | Handle `customer.subscription.updated/deleted/paused/resumed`, `customer.updated`, `payment_method.attached/detached` to grant/revoke access and sync records. | https://docs.stripe.com/customer-management/integrate-customer-portal |
| STRIPE-PORTAL | Listen to webhooks (`customer.updated` row) | Integrate the customer portal with the API | Never use the billing email as a login credential. | https://docs.stripe.com/customer-management/integrate-customer-portal |
| STRIPE-PORTAL | Launch the portal | Integrate the customer portal with the API | Configure portal and add webhooks in live mode before launch. | https://docs.stripe.com/customer-management/integrate-customer-portal |

### STRIPE-TAX: Set up Stripe Tax (https://docs.stripe.com/tax/set-up)

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| STRIPE-TAX | Set your head office address | Set up Stripe Tax | Confirm head office (or ship-from) address. | https://docs.stripe.com/tax/set-up |
| STRIPE-TAX | Select your preset tax code | Set up Stripe Tax | Pick a product tax code for every product (preset default + per-product overrides). | https://docs.stripe.com/tax/set-up |
| STRIPE-TAX | Select whether prices include tax by default | Set up Stripe Tax | Choose tax behavior: exclusive, inclusive or automatic (by currency). | https://docs.stripe.com/tax/set-up |
| STRIPE-TAX | Add registrations | Set up Stripe Tax | Register with tax authorities before collecting; with no registration, tax calculates as zero. | https://docs.stripe.com/tax/set-up |
| STRIPE-TAX | Enable Tax in your Stripe integration | Set up Stripe Tax | Set `automatic_tax.enabled=true` on each invoice/subscription/payment link/Checkout Session; existing objects aren't updated automatically. | https://docs.stripe.com/tax/set-up |
| STRIPE-TAX | Set up filing | Set up Stripe Tax | Filing/remittance is a separate step after collection. | https://docs.stripe.com/tax/set-up |

### STRIPE-KEYS: API keys and key best practices

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| STRIPE-KEYS | (intro table) | API keys | Publishable `pk_` in clients only; secret `sk_` / restricted `rk_` server-side only. | https://docs.stripe.com/keys |
| STRIPE-KEYS | Sandbox versus live mode | API keys | Sandbox (`pk_test_`/`sk_test_`) and live keys/objects are fully separate; sandbox objects can't be used live. | https://docs.stripe.com/keys |
| STRIPE-KEYS | Assign permissions / Use one secret key per service | API keys | Use restricted keys with least privilege, one key per service (billing, reporting, webhook handler). | https://docs.stripe.com/keys |
| STRIPE-KEYS | Access policies | API keys | Attach IP or ASN/country access policies to all live keys. | https://docs.stripe.com/keys |
| STRIPE-KEYS | Rotate an API key | API keys | Rotation grace period up to 7 days; rotate when staff with access leave. | https://docs.stripe.com/keys |
| STRIPE-KEYS | Transitioning to live mode > Webhook signing keys | API keys | Live webhook endpoints have their own signing secret; update it when going live. | https://docs.stripe.com/keys |
| STRIPE-KEYBP | Protect secret API keys | Best practices for managing secret API keys | Never put secret keys in source code or apps; use a secrets vault (env vars as fallback); pre-commit secret scanning. | https://docs.stripe.com/keys-best-practices |
| STRIPE-KEYBP | Set an API key as an environment variable | Best practices for managing secret API keys | Never show env vars on error pages or broad diagnostic modes. | https://docs.stripe.com/keys-best-practices |
| STRIPE-KEYBP | Handle compromised API keys | Best practices for managing secret API keys | Rotate immediately on any exposure; keep a written contingency plan. | https://docs.stripe.com/keys-best-practices |

### STRIPE-VERSIONING: How API versioning works (https://docs.stripe.com/api-versions)

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| STRIPE-VERSIONING | API release model | How API versioning works | Monthly versions are non-breaking; twice-yearly major releases may break. | https://docs.stripe.com/api-versions |
| STRIPE-VERSIONING | How versions are specified in requests | How API versioning works | Version chosen by `Stripe-Version` header, else SDK pin, else account default. | https://docs.stripe.com/api-versions |
| STRIPE-VERSIONING | Compatible changes and breaking changes | How API versioning works | Clients must ignore unknown fields and event types; store Stripe IDs in up to 255-char case-sensitive columns. | https://docs.stripe.com/api-versions |

### STRIPE-SECURITY: Integration security guide (https://docs.stripe.com/security/guide)

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| STRIPE-SECURITY | Validate your PCI compliance | Integration security guide | Merchant must accept payments PCI-compliantly and attest annually. | https://docs.stripe.com/security/guide |
| STRIPE-SECURITY | Use low risk integrations | Integration security guide | Use integrations that send card data straight to Stripe without passing through your servers. | https://docs.stripe.com/security/guide |
| STRIPE-SECURITY | Out-of-scope card data that you can safely store | Integration security guide | You may store card brand, last 4, expiry and anything the API returns. | https://docs.stripe.com/security/guide |
| STRIPE-SECURITY | Use TLS and HTTPS | Integration security guide | Payment pages must use TLS 1.2+; all page resources over TLS. | https://docs.stripe.com/security/guide |
| STRIPE-SECURITY | Content Security Policy | Integration security guide | If using CSP, allow the Stripe.js/Checkout directives listed. | https://docs.stripe.com/security/guide |

---

## 2. PCI DSS v4.0 / SAQ A

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| PCI-SAQA-FAQ1438 | FAQ 1438 | How is the payment page determined for SAQ A merchants using iframe? | SAQ A: every payment-page element must come only and directly from a PCI DSS validated third party; all card fields must sit inside the iframe. | https://www.pcisecuritystandards.org/faqs/1438/ |
| PCI-SAQA-FAQ1438 | FAQ 1438 | How is the payment page determined for SAQ A merchants using iframe? | If the merchant's page supplies any element used to collect/process card data, SAQ A does not apply. | https://www.pcisecuritystandards.org/faqs/1438/ |
| PCI-SAQA-2025 | Blog, 30 Jan 2025 | Important updates announced for merchants validating to SAQ A | SAQ A (Jan 2025 revision, effective 31 Mar 2025) removed 6.4.3, 11.6.1 and 12.3.1; added criterion: merchant confirms site "is not susceptible to attacks from scripts that could affect the merchant's e-commerce system(s)." | https://blog.pcisecuritystandards.org/important-updates-announced-for-merchants-validating-to-self-assessment-questionnaire-a |
| PCI-SAQA-2025 | Blog, 30 Jan 2025 | Important updates announced for merchants validating to SAQ A | SAQ A scope: all account data functions completely outsourced to PCI DSS compliant third parties; no electronic storage, processing or transmission of account data on merchant systems. | https://blog.pcisecuritystandards.org/important-updates-announced-for-merchants-validating-to-self-assessment-questionnaire-a |
| PCI-FAQ1588 | FAQ 1588 (blog, 28 Feb 2025) | FAQ clarifies new SAQ A eligibility criteria | Meet the script criterion by applying 6.4.3/11.6.1-style protections or by getting the PSP's confirmation its embedded form protects against script attacks; applies to embedded (iframe) pages only, not redirects. | https://blog.pcisecuritystandards.org/faq-clarifies-new-saq-a-eligibility-criteria-for-e-commerce-merchants |
| PCI-SAQ-WHATSNEW | What is New for the PCI DSS v4.0 SAQs (PCI SSC deck) | What is New for the PCI DSS v4.0 SAQs | SAQ A covers fully outsourced e-commerce: no website, redirect to compliant TPSP, or embedded TPSP form (iframe); a merchant-built form posting to the TPSP is SAQ A-EP. | https://www.pcisecuritystandards.org/wp-content/uploads/2023/09/03.What-is-New-for-the-PCI-DSS-v4.0-SAQs.pdf |
| PCI-SAQA | SAQ A document itself | PCI DSS v4.0.1 SAQ A | **UNVERIFIED**: the official SAQ A PDF in the PCI SSC document library was not opened; requirement numbers inside it are not cited here. | (PCI SSC document library) |

---

## 3. App store payment rules (short; store rules covered by another agent)

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| APPLE-ASRG | 3.1.1 In-App Purchase | App Review Guidelines | Unlocking features or digital content in an iOS app (subscriptions, premium content) must use in-app purchase. | https://developer.apple.com/app-store/review/guidelines/ |
| APPLE-ASRG | 3.1.1(a) / 3.1.3 | App Review Guidelines | Buttons/links to outside purchasing are allowed on the US storefront only; elsewhere apps can't steer to non-IAP purchase in-app. | https://developer.apple.com/app-store/review/guidelines/ |
| APPLE-ASRG | 3.1.3(b) Multiplatform Services | App Review Guidelines | Content bought on web may be accessed in-app if also offered as IAP. | https://developer.apple.com/app-store/review/guidelines/ |
| APPLE-ASRG | 3.1.3(e) Goods and Services Outside of the App | App Review Guidelines | Physical goods/services consumed outside the app must NOT use IAP (use Apple Pay / card). | https://developer.apple.com/app-store/review/guidelines/ |
| GPLAY-PAYMENTS | Sections 1-2, 4 | Payments - Play Console Help | Digital goods/subscriptions in Play apps must use Google Play billing; no steering elsewhere (Section 4). | https://support.google.com/googleplay/android-developer/answer/9858738?hl=en |
| GPLAY-PAYMENTS | Section 3 | Payments - Play Console Help | Physical goods/services must not use Play billing. | https://support.google.com/googleplay/android-developer/answer/9858738?hl=en |
| GPLAY-PAYMENTS | Sections 8-9 | Payments - Play Console Help | Alternative billing / external offers only in eligible regions after program enrollment. | https://support.google.com/googleplay/android-developer/answer/9858738?hl=en |

---

## 4. Standard Webhooks (spec at github.com/standard-webhooks, linked from standardwebhooks.com)

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| STDWEBHOOKS | 2.1 Payload | Standard Webhooks | JSON body with `type`, `timestamp` (ISO 8601), `data`; thin payloads recommended; keep under ~20 KB. | https://raw.githubusercontent.com/standard-webhooks/standard-webhooks/main/spec/standard-webhooks.md |
| STDWEBHOOKS | 2.2 Verifying Webhook Authenticity | Standard Webhooks | Headers `webhook-id`, `webhook-timestamp` (unix seconds), `webhook-signature`; sign `msg_id.timestamp.payload`. | https://raw.githubusercontent.com/standard-webhooks/standard-webhooks/main/spec/standard-webhooks.md |
| STDWEBHOOKS | 2.2 (symmetric v1) | Standard Webhooks | HMAC-SHA256, base64; secret 24-64 random bytes prefixed `whsec_`, unique per endpoint. | https://raw.githubusercontent.com/standard-webhooks/standard-webhooks/main/spec/standard-webhooks.md |
| STDWEBHOOKS | 2.2 (asymmetric v2a) | Standard Webhooks | Ed25519 option (`whsk_`/`whpk_`) when consumer doesn't control both sides; v1a deprecated. | https://raw.githubusercontent.com/standard-webhooks/standard-webhooks/main/spec/standard-webhooks.md |
| STDWEBHOOKS | 2.2 (verification) | Standard Webhooks | Verify raw bytes (no re-serialize), constant-time compare, enforce timestamp tolerance (no value given), use `webhook-id` as idempotency key. | https://raw.githubusercontent.com/standard-webhooks/standard-webhooks/main/spec/standard-webhooks.md |
| STDWEBHOOKS | 2.2 (key rotation) | Standard Webhooks | During rotation sign with old and new keys; consumer accepts any valid signature. | https://raw.githubusercontent.com/standard-webhooks/standard-webhooks/main/spec/standard-webhooks.md |
| STDWEBHOOKS | 2.3 Event types | Standard Webhooks | Dot-delimited hierarchical types; one schema per type; per-endpoint type filtering. | https://raw.githubusercontent.com/standard-webhooks/standard-webhooks/main/spec/standard-webhooks.md |
| STDWEBHOOKS | 2.3 Retries | Standard Webhooks | Retry over multiple days with exponential backoff + jitter (example 0s..75h35m); after prolonged failure notify out-of-band and disable endpoint. | https://raw.githubusercontent.com/standard-webhooks/standard-webhooks/main/spec/standard-webhooks.md |
| STDWEBHOOKS | 2.3 Response handling | Standard Webhooks | Only 2xx = success; 3xx = failure; 410 -> disable endpoint; 429/502/504 -> throttle; honor `retry-after`. | https://raw.githubusercontent.com/standard-webhooks/standard-webhooks/main/spec/standard-webhooks.md |
| STDWEBHOOKS | 2.3 Timeouts | Standard Webhooks | Request timeout ~15-30 s. | https://raw.githubusercontent.com/standard-webhooks/standard-webhooks/main/spec/standard-webhooks.md |
| STDWEBHOOKS | 2.3 SSRF protection | Standard Webhooks | Send outgoing webhooks via a proxy that blocks internal IPs; run workers in an isolated subnet. | https://raw.githubusercontent.com/standard-webhooks/standard-webhooks/main/spec/standard-webhooks.md |
| STDWEBHOOKS | 2.4 Additional functionality | Standard Webhooks | Optional: multiple endpoints, failure listing and replay, endpoint management API. | https://raw.githubusercontent.com/standard-webhooks/standard-webhooks/main/spec/standard-webhooks.md |

---

## 5. OAuth 2.0 for integrations

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| RFC6749 | 3.1.2 | The OAuth 2.0 Authorization Framework (Oct 2012) | Redirect URI absolute, no fragment; public clients must register it; TLS for code/token responses. | https://rfc-editor.org/rfc/rfc6749.html |
| RFC6749 | 4.1.2 | The OAuth 2.0 Authorization Framework | Authorization code expires shortly (max 10 min recommended) and is single-use. | https://rfc-editor.org/rfc/rfc6749.html |
| RFC6749 | 5.1 | The OAuth 2.0 Authorization Framework | Token responses MUST carry `Cache-Control: no-store`; clients ignore unknown response fields. | https://datatracker.ietf.org/doc/html/rfc6749 |
| RFC6749 | 10.3 | The OAuth 2.0 Authorization Framework | Access tokens only over TLS; server must make tokens unguessable/unforgeable. | https://www.rfc-editor.org/rfc/rfc6749.txt |
| RFC6749 | 6, 10.4, 10.12 | The OAuth 2.0 Authorization Framework | **UNVERIFIED**: refresh flow, refresh-token protection and CSRF `state` sections were past the fetch tool's text limit; use RFC 9700 rows instead. | https://rfc-editor.org/rfc/rfc6749.html |
| RFC7636 | 4.1 | Proof Key for Code Exchange (Sep 2015) | `code_verifier` 43-128 unreserved chars, high entropy. | https://rfc-editor.org/rfc/rfc7636.html |
| RFC7636 | 4.2 | Proof Key for Code Exchange | Client MUST use S256 when capable; `plain` only if S256 impossible. | https://rfc-editor.org/rfc/rfc7636.html |
| RFC7636 | 4.3, 4.5, 4.6 | Proof Key for Code Exchange | Send `code_challenge` on authorize, `code_verifier` on token; server compares, `invalid_grant` on mismatch. | https://rfc-editor.org/rfc/rfc7636.html |
| RFC7636 | 7.1 | Proof Key for Code Exchange | Generate at least 256 bits of entropy (32 random octets). | https://rfc-editor.org/rfc/rfc7636.html |
| RFC9700 | 2.1 | Best Current Practice for OAuth 2.0 Security (BCP 240, Jan 2025) | Exact string matching of redirect URIs; no open redirectors; CSRF protection via PKCE or one-time `state`. | https://rfc-editor.org/rfc/rfc9700.html |
| RFC9700 | 2.1 | Best Current Practice for OAuth 2.0 Security | Clients using multiple authorization servers defend against mix-up (prefer `iss`, RFC 9207). | https://rfc-editor.org/rfc/rfc9700.html |
| RFC9700 | 2.1.1 | Best Current Practice for OAuth 2.0 Security | Public clients MUST use PKCE; confidential clients SHOULD; use S256; AS MUST support and enforce PKCE. | https://rfc-editor.org/rfc/rfc9700.html |
| RFC9700 | 2.1.2 | Best Current Practice for OAuth 2.0 Security | SHOULD NOT use implicit grant. | https://rfc-editor.org/rfc/rfc9700.html |
| RFC9700 | 2.2.1 | Best Current Practice for OAuth 2.0 Security | SHOULD use sender-constrained access tokens (mTLS or DPoP). | https://rfc-editor.org/rfc/rfc9700.html |
| RFC9700 | 2.2.2 | Best Current Practice for OAuth 2.0 Security | Public-client refresh tokens MUST be sender-constrained or rotated. | https://rfc-editor.org/rfc/rfc9700.html |
| RFC9700 | 2.3 | Best Current Practice for OAuth 2.0 Security | Least-privilege, audience-restricted access tokens. | https://rfc-editor.org/rfc/rfc9700.html |
| RFC9700 | 2.4 | Best Current Practice for OAuth 2.0 Security | Password grant MUST NOT be used. | https://rfc-editor.org/rfc/rfc9700.html |
| RFC9700 | 2.6 | Best Current Practice for OAuth 2.0 Security | No CORS on authorization endpoint; authorization responses never over plain HTTP (except native loopback). | https://rfc-editor.org/rfc/rfc9700.html |
| RFC9700 | 4.3.2 | Best Current Practice for OAuth 2.0 Security | Never pass access tokens in URL query parameters. | https://rfc-editor.org/rfc/rfc9700.html |
| RFC9700 | 4.9.3 | Best Current Practice for OAuth 2.0 Security | Treat access tokens as secrets; don't store/transmit in plaintext. | https://rfc-editor.org/rfc/rfc9700.html |
| RFC9700 | 4.14.2 | Best Current Practice for OAuth 2.0 Security | Refresh tokens: rotation or sender-constraining, expiry after inactivity, bound to consented scope; MAY revoke on password change/logout. | https://rfc-editor.org/rfc/rfc9700.html |
| RFC7009 | 2 / 2.1 | OAuth 2.0 Token Revocation (Aug 2013) | Revocation endpoint: HTTPS POST with `token` (+ optional `token_type_hint`), client-authenticated; servers MUST support refresh-token revocation. | https://www.rfc-editor.org/info/rfc7009 |
| RFC7009 | 2.2 | OAuth 2.0 Token Revocation | Return 200 even for already-invalid tokens; 503 means token still valid, retry later. | https://www.rfc-editor.org/info/rfc7009 |
| RFC7009 | 2.1 | OAuth 2.0 Token Revocation | Revoking a refresh token SHOULD revoke access tokens from the same grant. | https://www.rfc-editor.org/info/rfc7009 |

---

## 6. API design

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| RFC9457 | 3 | Problem Details for HTTP APIs (Jul 2023, obsoletes RFC 7807) | Error bodies as `application/problem+json`. | https://rfc-editor.org/rfc/rfc9457.html |
| RFC9457 | 3.1 | Problem Details for HTTP APIs | Members `type` (URI, default `about:blank`), `status`, `title`, `detail`, `instance`. | https://rfc-editor.org/rfc/rfc9457.html |
| RFC9457 | 3.2 | Problem Details for HTTP APIs | Extension members allowed; clients must ignore unknown ones. | https://rfc-editor.org/rfc/rfc9457.html |
| RFC9457 | 4 | Problem Details for HTTP APIs | Each new problem type documents its type URI, title and status code. | https://rfc-editor.org/rfc/rfc9457.html |
| RFC9457 | 5 | Problem Details for HTTP APIs | Don't leak internals (e.g., stack dumps) in problem details. | https://rfc-editor.org/rfc/rfc9457.html |
| RFC6585 | 4 | Additional HTTP Status Codes (Apr 2012) | 429 for rate limiting; SHOULD explain the condition; MAY send `Retry-After`; MUST NOT be cached. | https://rfc-editor.org/rfc/rfc6585.html |
| AIP-158 | page_size | AIP-158 Pagination | `page_size` optional; 0/unset -> documented default; over max -> coerce down; negative -> INVALID_ARGUMENT. | https://google.aip.dev/158 |
| AIP-158 | page_token / next_page_token | AIP-158 Pagination | Empty `next_page_token` is the only end signal; changing other params with a token -> INVALID_ARGUMENT. | https://google.aip.dev/158 |
| AIP-158 | Opacity | AIP-158 Pagination | Tokens opaque, URL-safe, not base64 of a readable cursor; tokens never grant authorization. | https://google.aip.dev/158 |
| AIP-158 | Expiring page tokens / total_size | AIP-158 Pagination | Tokens may expire (~3 days rule of thumb); `total_size` optional, may be an estimate. | https://google.aip.dev/158 |
| AIP-132 | Guidance / Request message | AIP-132 Standard methods: List | List uses GET with no body; `parent` field for nested resources; pagination fields on every list. | https://google.aip.dev/132 |
| AIP-132 | Ordering / Filtering | AIP-132 Standard methods: List | If offered, `order_by` (asc default, " desc" suffix) and `filter` string fields. | https://google.aip.dev/132 |
| AIP-132 | Soft-deleted resources | AIP-132 Standard methods: List | Soft-deleted items hidden by default; offer `show_deleted`. | https://google.aip.dev/132 |
| AIP-155 | Request identification | AIP-155 Request identification | Optional `request_id` (UUID) on mutating requests; duplicates return the earlier response; retention window up to the API. | https://google.aip.dev/155 |
| AIP-193 | Guidance / ErrorInfo | AIP-193 Errors | Use canonical codes; every error has machine-readable reason/domain/metadata; dynamic values go in metadata, not just message text. | https://google.aip.dev/193 |
| AIP-193 | Permission Denied | AIP-193 Errors | Check permission before existence; return 403 regardless of existence; 404 only when permitted and missing. | https://google.aip.dev/193 |
| AIP-193 | LocalizedMessage | AIP-193 Errors | User-facing localized message separate from developer message; default en-US. | https://google.aip.dev/193 |
| AIP-185 | Guidance | AIP-185 API Versioning | Major version in URL path (e.g., /v1); never expose minor/patch versions. | https://google.aip.dev/185 |
| AIP-185 | Channel-based versioning / Deprecating | AIP-185 API Versioning | Stable channel has no suffix; alpha/beta suffixed; recommended 180-day deprecation for beta features. | https://google.aip.dev/185 |
| OPENAPI31 | 4.8.1 / 4.8.2.1 | OpenAPI Specification v3.1.0 (15 Feb 2021) | OpenAPI document requires `openapi` and `info` (with `title`, `version`). | https://spec.openapis.org/oas/v3.1.0.html |
| OPENAPI31 | 3.1 | OpenAPI Specification v3.1.0 | Must contain at least one of `paths`, `components`, `webhooks`. | https://spec.openapis.org/oas/v3.1.0.html |
| OPENAPI31 | 4.8.1.1 `webhooks` | OpenAPI Specification v3.1.0 | Describe outgoing (provider-initiated) webhooks in the `webhooks` field. | https://spec.openapis.org/oas/v3.1.0.html |
| OPENAPI31 | 4.4 / Schema Object | OpenAPI Specification v3.1.0 | Schemas are a superset of JSON Schema 2020-12. | https://spec.openapis.org/oas/v3.1.0.html |
| OPENAPI31 | 4.8.16 Responses Object | OpenAPI Specification v3.1.0 | Each operation's Responses Object MUST contain at least one response code. | https://spec.openapis.org/oas/v3.1.0.html |
| OPENAPI31 | Security Scheme Object | OpenAPI Specification v3.1.0 | **UNVERIFIED**: allowed `type` values not reached in fetched text. | https://spec.openapis.org/oas/v3.1.0.html |

---

## 7. Background jobs, retries, DLQs, schedules

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| AWS-SQS-DLQ | (overview) | Using dead-letter queues in Amazon SQS | Route messages that repeatedly fail to a DLQ to isolate and debug them; DLQ in same account/region. | https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html |
| AWS-SQS-DLQ | Redrive policy | Using dead-letter queues in Amazon SQS | `maxReceiveCount` sets attempts before moving to DLQ; set high enough for sufficient retries. | https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html |
| AWS-SQS-DLQ | Retention | Using dead-letter queues in Amazon SQS | DLQ retention should be longer than the source queue's (original enqueue time kept for standard queues). | https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html |
| AWS-SQS-DLQ | FIFO | Using dead-letter queues in Amazon SQS | Don't use a DLQ with FIFO when strict order matters. ("FIFO DLQ must be FIFO" **UNVERIFIED** on this page.) | https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html |
| AWS-SQS-DLQ | Redrive | Using dead-letter queues in Amazon SQS | Messages can be redriven out of the DLQ; redrive allow policy limits which sources use it. Alarm setup is on a linked page (CloudWatch metric name **UNVERIFIED**). | https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html |
| AWS-BL-IDEMP | Builders' Library article | Making retries safe with idempotent APIs | Caller supplies a unique request token; repeats get a semantically equivalent response, not "already exists". | https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/ |
| AWS-BL-IDEMP | Builders' Library article | Making retries safe with idempotent APIs | Record the token and the mutation atomically; same token + different params -> validation error; tokens expire after a set interval. | https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/ |
| AWS-SCHED-TZ | Schedule types | Schedule types in EventBridge Scheduler | Cron/one-time schedules evaluated in an IANA time zone (default UTC). | https://docs.aws.amazon.com/scheduler/latest/UserGuide/schedule-types.html |
| AWS-SCHED-TZ | Daylight saving time | Schedule types in EventBridge Scheduler | Spring-forward skips non-existent times; fall-back runs repeated time once; `rate(n days)` = 24h, not calendar days. | https://docs.aws.amazon.com/scheduler/latest/UserGuide/schedule-types.html |

---

## 8. Multi-tenancy / teams

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| AWS-SAAS-ISO | Tenant isolation | Tenant Isolation - SaaS Lens | Every SaaS must prevent each tenant from accessing another tenant's resources; a breach is potentially unrecoverable. | https://docs.aws.amazon.com/wellarchitected/latest/saas-lens/tenant-isolation.html |
| AWS-SAAS-ISO | The isolation mindset | The isolation mindset - SaaS Lens | "Authentication and authorization are not equal to isolation"; enforcement must not be left to service developers (shared mechanism). | https://docs.aws.amazon.com/wellarchitected/latest/saas-lens/isolation-mindset.html |
| AWS-SAAS-DP | Isolate all tenant resources | General design principles - SaaS Lens | Isolation at all layers; every access checked against current tenant context. | https://docs.aws.amazon.com/wellarchitected/latest/saas-lens/general-design-principles.html |
| AWS-SAAS-DP | Bind user identity to tenant identity | General design principles - SaaS Lens | Tenant ID bound to the authenticated identity and passed through every layer (logs, metrics, data access). | https://docs.aws.amazon.com/wellarchitected/latest/saas-lens/general-design-principles.html |
| AWS-SAAS-DP | Onboard tenants through a single, automated, repeatable process | General design principles - SaaS Lens | Automated tenant onboarding. | https://docs.aws.amazon.com/wellarchitected/latest/saas-lens/general-design-principles.html |
| AWS-SAAS-DP | Instrument... / Create tenant-aware operational views / Measure the cost impact | General design principles - SaaS Lens | Per-tenant metrics, dashboards and cost attribution. | https://docs.aws.amazon.com/wellarchitected/latest/saas-lens/general-design-principles.html |
| AWS-SAAS-SEC2 | SEC 2 | How are you ensuring that tenant resources are protected from cross-tenant access? | Use coarse-grained isolation and/or application-enforced policies; combine IAM with app-level policies. | https://wa.aws.amazon.com/saas.question.SEC_2.en.html |
| OWASP-API1 | API1:2023 How To Prevent | Broken Object Level Authorization | Check in every function that takes a client-supplied ID that the user may access that object; prefer random IDs (GUIDs); test authz. (Read on the French edition page.) | https://api-security.owasp.org/editions/2023/fr/0xa1-broken-object-level-authorization/ |
| OWASP-MT | n/a | OWASP multi-tenant cheat sheet | **UNVERIFIED / NOT FOUND**: no OWASP Cheat Sheet Series page dedicated to multi-tenancy turned up in search; not cited. | n/a |

---

## 9. Companion rules ("if the plan has X, it needs Y"), each tied to rows above

| rule_id | if plan has | it needs | source_id(s) |
|---|---|---|---|
| CR-PAY-01 | Card payments | Hosted card entry (Checkout/Elements iframe) so card data never touches your servers; annual PCI attestation | STRIPE-SECURITY, PCI-SAQA-FAQ1438, PCI-SAQA-2025 |
| CR-PAY-02 | Embedded (iframe) payment form | Script-attack protection on the parent page or PSP confirmation | PCI-FAQ1588 |
| CR-PAY-03 | Any Stripe create/charge call | Idempotency key per request | STRIPE-IDEMP |
| CR-PAY-04 | Stripe webhooks | Signature verification on raw body, timestamp tolerance, event-ID dedupe, async queue, fast 2xx, CSRF exemption, order-independent handlers | STRIPE-WEBHOOKS |
| CR-PAY-05 | Subscriptions | Handlers for invoice.paid, invoice.payment_failed, invoice.payment_action_required, customer.subscription.updated/deleted; access tied to status (revoke on unpaid/canceled) | STRIPE-SUBS, STRIPE-PORTAL |
| CR-PAY-06 | Subscriptions | Dunning policy decision (retry schedule + final state) and failed-payment / update-card emails | STRIPE-RETRIES, STRIPE-EMAILS |
| CR-PAY-07 | EEA/UK customers | 3DS/SCA handling (`requires_action` UI, return_url, CSP) | STRIPE-3DS, STRIPE-3DS-FLOW |
| CR-PAY-08 | Payments | Refund action + refund.* event handling + refund policy text | STRIPE-REFUNDS |
| CR-PAY-09 | Payments | Dispute handling (charge.dispute.created alert, evidence records incl. customer comms) | STRIPE-DISPUTES, STRIPE-DISPUTES-RESP |
| CR-PAY-10 | Self-serve billing | Customer portal session created server-side after login, plus webhook sync | STRIPE-PORTAL |
| CR-PAY-11 | Selling where tax applies | Tax registration, product tax codes, tax behavior, automatic_tax on each object | STRIPE-TAX |
| CR-PAY-12 | Receipts | Business legal name, support address/email, privacy policy URL | STRIPE-RECEIPTS |
| CR-PAY-13 | Any Stripe integration | Separate test/live keys and webhook secrets, restricted keys per service, secrets vault, rotation plan | STRIPE-KEYS, STRIPE-KEYBP, STRIPE-GOLIVE |
| CR-PAY-14 | iOS/Android app selling digital features | IAP / Play Billing (or region-specific exceptions) | APPLE-ASRG, GPLAY-PAYMENTS |
| CR-WH-01 | Outgoing webhooks (your app sends) | webhook-id/timestamp/signature headers, per-endpoint secret, retries with backoff+jitter, disable on 410, SSRF-filtering proxy, replay UI | STDWEBHOOKS |
| CR-OAUTH-01 | Third-party OAuth integrations | Auth code + PKCE S256, exact redirect URIs, state/CSRF, no tokens in URLs, encrypted token storage | RFC7636, RFC9700 |
| CR-OAUTH-02 | Stored refresh tokens | Rotation or sender-constraining, inactivity expiry, revoke on disconnect via revocation endpoint | RFC9700, RFC7009 |
| CR-API-01 | Public/partner API | OpenAPI 3.1 description, problem+json errors, 429 + Retry-After, opaque cursor pagination, request_id idempotency, major version in path | OPENAPI31, RFC9457, RFC6585, AIP-158, AIP-155, AIP-185 |
| CR-API-02 | Any list endpoint | Pagination with page_size limits and next_page_token | AIP-158, AIP-132 |
| CR-JOB-01 | Background jobs / queues | Idempotent handlers (token recorded atomically), max attempts, DLQ with longer retention and redrive | AWS-BL-IDEMP, AWS-SQS-DLQ |
| CR-JOB-02 | Scheduled jobs in local time | Explicit IANA time zone and DST behavior defined | AWS-SCHED-TZ, STRIPE-EMAILS (renewal date TZ) |
| CR-MT-01 | Teams / multi-tenant | Tenant ID bound to identity, enforced by a shared mechanism at every layer, object-level authz checks, tenant-aware logs/metrics | AWS-SAAS-ISO, AWS-SAAS-DP, AWS-SAAS-SEC2, OWASP-API1 |
