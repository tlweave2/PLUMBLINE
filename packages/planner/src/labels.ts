/** Catalog answers in words a person reads. The catalog stores codes such as "us_ca" and plain yes or no. */

const BY_QUESTION: Record<string, Record<string, string>> = {
  "product.has_accounts": { yes: "People sign in to an account", no: "No accounts or sign-in" },
  "product.handles_health_data": { yes: "It handles health data", no: "No health data" },
  "product.hosts_user_content": { yes: "People can publish content others see", no: "People can't publish content for others" },
  "product.sells_or_shares_personal_data": { yes: "It sells or shares personal data", no: "Personal data is never sold or shared" },
  "product.automated_significant_decisions": { yes: "It makes important decisions about people by itself", no: "It makes no important decisions about people by itself" },
  "product.has_ai_features": { yes: "It has AI features", no: "No AI features" },
  "product.safety_critical": { yes: "A fault could hurt people or property", no: "A fault couldn't hurt anyone" },
  "product.paid": { yes: "People pay through it", no: "Free, with no payments" },
  "product.sells_digital_goods_in_app": { yes: "It sells digital goods inside the app", no: "Nothing is sold inside the app" },
  "product.has_free_trial_or_auto_renewal": { yes: "It has a free trial or renews by itself", no: "No free trial and nothing renews by itself" },
  "product.sends_email": { yes: "It sends email", no: "It sends no email" },
  "product.sends_marketing_messages": { yes: "It sends marketing messages", no: "No marketing messages" },
  "product.sends_sms": { yes: "It sends text messages or automated calls", no: "No text messages or automated calls" },
  "product.is_game": { yes: "It's a game", no: "It isn't a game" },
  "product.ships_hardware": { yes: "It ships with a device", no: "No device ships with it" },
  "product.processes_personal_data": { yes: "It collects personal data", no: "It collects no personal data" },
  "product.child_directed": { no: "Not aimed at children", mixed_audience: "For children and adults", primarily_children: "Mainly for children" },
  "product.uses_precise_location": { no: "It doesn't use location", approximate: "Approximate location", precise_foreground: "Exact location while the app is open", precise_background: "Exact location, also in the background" },
  "area_privacy_legal.dpia_required": { yes: "A privacy impact assessment is needed", no: "No privacy impact assessment needed" },
  "area_email_delivery.sends_marketing_email": { yes: "It sends marketing email", no: "No marketing email" },
  "notification.commercial_primary_purpose": { yes: "The newsletter is mainly promotional", no: "The newsletter isn't mainly promotional" },
};

const VALUES: Record<string, string> = {
  eu: "European Union", uk: "United Kingdom", us_ca: "California", us_tx: "Texas", us_ut: "Utah", us_la: "Louisiana", us_other: "other US states", global: "Worldwide",
  web: "Web browser", ios: "iPhone and iPad", cli: "Command line", api_only: "API only",
  consumer: "Members of the public", b2b_smb: "Small and medium businesses", b2b_enterprise: "Large companies", internal_tool: "People inside one organisation",
  individual_or_micro: "One person or a very small business", small: "Small organisation", medium: "Medium organisation", large: "Large organisation",
  ccpa_cpra: "CCPA and CPRA (California)", us_state_privacy: "US state privacy laws", us_breach_notification: "US breach notification laws", caloppa: "CalOPPA", can_spam: "CAN-SPAM",
  email_magic_link: "Sign-in link by email", oauth_google: "Google", oauth_apple: "Apple", oauth_microsoft: "Microsoft", oauth_github: "GitHub",
  not_applicable: "Doesn't apply", none_of_these: "None of these", unsure: "Not sure",
};
const UPPER = new Set(["eu", "uk", "us", "gdpr", "coppa", "hipaa", "tcpa", "api", "sms", "ai", "csv", "pdf", "sso", "usb", "url"]);

const key = (s: string) => s.trim().toLowerCase().replace(/\.$/, "").replace(/[\s-]+/g, "_");
const first = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function one(value: string, id: string, labels?: Record<string, string>): string {
  const k = key(value);
  const yesNo = k === "true" ? "yes" : k === "false" ? "no" : k;
  const known = labels?.[value.trim()] ?? labels?.[k] ?? BY_QUESTION[id]?.[yesNo] ?? VALUES[k] ?? (yesNo === "yes" || yesNo === "no" ? first(yesNo) : undefined);
  if (known) return known;
  return /^[a-z0-9]+(_[a-z0-9]+)*$/.test(value.trim()) ? first(value.trim().split("_").map((w) => (UPPER.has(w) ? w.toUpperCase() : w)).join(" ")) : value.trim();
}

/** Short codes, in a list or alone, as labels. Anything already written as a sentence stays as it is. */
export function readable(answer: string, q: { id?: string; labels?: Record<string, string> } = {}): string {
  const text = answer.trim();
  if (/^\{.*\}$/s.test(text)) {
    try {
      return Object.entries(JSON.parse(text) as Record<string, unknown>).map(([k, v]) => `${first(k.replace(/_/g, " "))}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join(", ");
    } catch {
      return text;
    }
  }
  const parts = text.replace(/^\[|\]$/g, "").split(",").map((p) => p.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
  const isCode = (p: string) => /^[a-z0-9]+(_[a-z0-9]+)*$/i.test(p) || !!VALUES[key(p)] || !!q.labels?.[p] || !!q.labels?.[key(p)] || !!BY_QUESTION[q.id ?? ""]?.[key(p)];
  if (!parts.length || !parts.every(isCode)) return text;
  return first(parts.map((p) => one(p, q.id ?? "", q.labels)).join(", "));
}

/** What a model writes when it fills in the shape of the answer instead of an answer. */
export const isPlaceholder = (answer: string | undefined) =>
  /^["'<[(]*(the |your |an? )?(answer|string|value|text|name|legal name|full legal name|placeholder|to be decided|tbd|todo|unknown|n\/a)( here)?["'>\])]*\.?$/i.test((answer ?? "").trim());
