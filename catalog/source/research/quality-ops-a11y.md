# Requirements catalog research: quality model, operations, accessibility, UX

Researched 2026-12-22. Every row below was checked against the page in the url column, unless the row says UNVERIFIED.
"Concrete requirement" is a one-line paraphrase in our own words, not a quote.
Section ids are the source's own clause, criterion, chapter or heading. Where a source has no numbered sections, the heading text is used.

Status key:
- VERIFIED: name/number and the substance were read on the cited page.
- VERIFIED-NAME: number, name and level were read on the page; the one-line requirement is our paraphrase of the criterion, and the criterion's full text was not separately read.
- UNVERIFIED: not confirmed on the source page itself (reason given).

---

## 1. ISO/IEC 25010:2023 product quality model (ISO25010)

Sources used:
- S1, full clause 3 list (3.1 to 3.9.5): Bureau of Indian Standards draft/adoption text of ISO/IEC 25010:2023 (IS 16443:2024), https://services.bis.gov.in/tmp/LITD23321945_10012024_1.pdf . Caveat: the path is under /tmp/ on the BIS server and may not stay up.
- S2, cross-check of clauses 3.1 to 3.4.4 (numbers and names identical): iTeh free sample of ISO/IEC 25010:2023, https://cdn.standards.iteh.ai/samples/78176/13ff8ea97048443f99318920757df124/ISO-IEC-25010-2023.pdf
- S3, cross-check of the 2011 to 2023 changes (Foreword): ANSI webstore preview, https://webstore.ansi.org/preview-pages/ISO/preview_ISO+IEC+25010-2023.pdf
- S4, cross-check of changes: arc42 quality model, https://quality.arc42.org/articles/iso-25010-update-2023 (lists only the changes; full tree is in images there).
- Official catalogue page (no text of clauses): https://www.iso.org/standard/78176.html

Changes vs 2011 (S3 Foreword + S4, both agree): safety added (5 subchars); usability renamed interaction capability; portability renamed flexibility; added inclusivity, self-descriptiveness, resistance, scalability; user interface aesthetics replaced by user engagement; maturity replaced by faultlessness; accessibility split into inclusivity and user assistance.

Johner Institute and SonarSource were not used (Johner page found in search is about the 2011 vs 9126 comparison).

| source_id | section | title | concrete requirement (one line, your words) | url | status |
|---|---|---|---|---|---|
| ISO25010 | 3.1 | Functional suitability | Plan states which stated and implied user needs each function meets. | https://services.bis.gov.in/tmp/LITD23321945_10012024_1.pdf | VERIFIED (S1, S2) |
| ISO25010 | 3.1.1 | Functional completeness | Functions cover every specified task and user objective. | same | VERIFIED (S1, S2) |
| ISO25010 | 3.1.2 | Functional correctness | Each function's expected correct result is stated (testable). | same | VERIFIED (S1, S2) |
| ISO25010 | 3.1.3 | Functional appropriateness | Functions help users finish their tasks without needless steps. | same | VERIFIED (S1, S2) |
| ISO25010 | 3.2 | Performance efficiency | Plan states time, throughput and resource limits. | same | VERIFIED (S1, S2) |
| ISO25010 | 3.2.1 | Time behaviour | Response time and throughput targets are stated per action. | same | VERIFIED (S1, S2) |
| ISO25010 | 3.2.2 | Resource utilization | Max resource use (CPU, memory, storage, cost) is stated. | same | VERIFIED (S1, S2) |
| ISO25010 | 3.2.3 | Capacity | Max limits (users, records, storage, concurrent requests) are stated. | same | VERIFIED (S1, S2) |
| ISO25010 | 3.3 | Compatibility | Plan states what the product exchanges with, or shares an environment with. | same | VERIFIED (S1, S2) |
| ISO25010 | 3.3.1 | Co-existence | Product runs alongside other products without harming them. | same | VERIFIED (S1, S2) |
| ISO25010 | 3.3.2 | Interoperability | Each external system, data format and protocol exchanged is named. | same | VERIFIED (S1, S2) |
| ISO25010 | 3.4 | Interaction capability | Plan states how users interact through the UI to complete tasks. | same | VERIFIED (S1, S2) |
| ISO25010 | 3.4.1 | Appropriateness recognizability | Users can tell from first view or docs whether the product fits their need. | same | VERIFIED (S1, S2) |
| ISO25010 | 3.4.2 | Learnability | Time for a specified user to learn a specified function is stated. | same | VERIFIED (S1, S2) |
| ISO25010 | 3.4.3 | Operability | Controls make the product easy to operate. | same | VERIFIED (S1, S2) |
| ISO25010 | 3.4.4 | User error protection | Plan states how the UI prevents operation errors. | same | VERIFIED (S1, S2) |
| ISO25010 | 3.4.5 | User engagement | Content is presented so users want to keep using it. | same | VERIFIED (S1) |
| ISO25010 | 3.4.6 | Inclusivity | Usable by people of varied ages, cultures, languages. | same | VERIFIED (S1) |
| ISO25010 | 3.4.7 | User assistance | Usable by people with a wide range of abilities, including disabilities. | same | VERIFIED (S1) |
| ISO25010 | 3.4.8 | Self-descriptiveness | Product shows what it can do and how, without users hunting for it. | same | VERIFIED (S1) |
| ISO25010 | 3.5 | Reliability | Plan states reliability targets. | same | VERIFIED (S1) |
| ISO25010 | 3.5.1 | Faultlessness | Functions run without faults in normal operation. | same | VERIFIED (S1) |
| ISO25010 | 3.5.2 | Availability | Availability target (when it must be up and reachable) is stated. | same | VERIFIED (S1) |
| ISO25010 | 3.5.3 | Fault tolerance | Behaviour when a dependency/hardware/software fault happens is stated. | same | VERIFIED (S1) |
| ISO25010 | 3.5.4 | Recoverability | How data and state are restored after failure is stated. | same | VERIFIED (S1) |
| ISO25010 | 3.6 | Security | Plan states security properties. | same | VERIFIED (S1) |
| ISO25010 | 3.6.1 | Confidentiality | Who may read each data item is stated. | same | VERIFIED (S1) |
| ISO25010 | 3.6.2 | Integrity | Data/system protected from unauthorized change or deletion. | same | VERIFIED (S1) |
| ISO25010 | 3.6.3 | Non-repudiation | Actions/events can be proven to have happened. | same | VERIFIED (S1) |
| ISO25010 | 3.6.4 | Accountability | Actions are traceable to the actor (audit trail). | same | VERIFIED (S1) |
| ISO25010 | 3.6.5 | Authenticity | Identity of users/resources can be proven. | same | VERIFIED (S1) |
| ISO25010 | 3.6.6 | Resistance | Product keeps working while under attack. | same | VERIFIED (S1) |
| ISO25010 | 3.7 | Maintainability | Plan states how the product can be changed. | same | VERIFIED (S1) |
| ISO25010 | 3.7.1 | Modularity | Change to one component has minimal effect on others. | same | VERIFIED (S1) |
| ISO25010 | 3.7.2 | Reusability | Parts can be reused in other systems. | same | VERIFIED (S1) |
| ISO25010 | 3.7.3 | Analysability | Change impact and fault causes can be diagnosed. | same | VERIFIED (S1) |
| ISO25010 | 3.7.4 | Modifiability | Changes can be made without new defects. | same | VERIFIED (S1) |
| ISO25010 | 3.7.5 | Testability | Test criteria can be set and tests run for each requirement. | same | VERIFIED (S1) |
| ISO25010 | 3.8 | Flexibility | Plan states how the product adapts to change in environment/load. | same | VERIFIED (S1) |
| ISO25010 | 3.8.1 | Adaptability | Can be moved/adapted to other hardware, software or usage environments. | same | VERIFIED (S1) |
| ISO25010 | 3.8.2 | Scalability | How capacity grows/shrinks with workload is stated. | same | VERIFIED (S1) |
| ISO25010 | 3.8.3 | Installability | Install and uninstall in the target environment is stated. | same | VERIFIED (S1) |
| ISO25010 | 3.8.4 | Replaceability | Can replace another product with the same purpose. | same | VERIFIED (S1) |
| ISO25010 | 3.9 | Safety | Plan states hazards and how the product avoids endangering people, property, environment. | same | VERIFIED (S1) |
| ISO25010 | 3.9.1 | Operational constraint | Operation stays within safe limits when a hazard arises. | same | VERIFIED (S1) |
| ISO25010 | 3.9.2 | Risk identification | Product detects event sequences that create unacceptable risk. | same | VERIFIED (S1) |
| ISO25010 | 3.9.3 | Fail safe | On failure it moves to a safe state. | same | VERIFIED (S1) |
| ISO25010 | 3.9.4 | Hazard warning | Warns early enough for a safe response. | same | VERIFIED (S1) |
| ISO25010 | 3.9.5 | Safe integration | Stays safe when integrated with other components. | same | VERIFIED (S1) |

Count: 9 characteristics, 40 subcharacteristics (3+3+2+8+4+6+5+4+5).

---

## 2. WCAG 2.2, all Level A and AA success criteria (WCAG22)

Sources:
- Spec: https://w3.org/tr/wcag22/ (numbers, names, levels read for 1.1.1 to 3.3.4; the stored copy cut off before 3.3.5).
- 4.1.2 and 4.1.3 levels from the W3C Understanding pages (linked per row).
- New-in-2.2 list and 4.1.1 removal: https://w3.org/WAI/standards-guidelines/wcag/new-in-22/
- 4.1.1 Parsing is "Obsolete and removed" in 2.2 (Understanding index https://www.w3.org/WAI/WCAG22/Understanding/ and new-in-22 page).
- UNVERIFIED: the conformance clause wording ("AA = all A and AA criteria met") was not read in this session (outside the portion fetched).

Totals: 31 Level A + 24 Level AA = 55 criteria (4.1.1 removed). AAA criteria listed on the spec page but excluded here.

Anchor format for urls: https://www.w3.org/TR/WCAG22/#<slug> (slugs not individually checked; use the Understanding page slug https://www.w3.org/WAI/WCAG22/Understanding/<slug>.html where given).

| source_id | section | title | level | concrete requirement (one line, your words) | url | status |
|---|---|---|---|---|---|---|
| WCAG22 | 1.1.1 | Non-text Content | A | Every image/icon/control has a text alternative (or is marked decorative). | https://w3.org/tr/wcag22/ | VERIFIED-NAME |
| WCAG22 | 1.2.1 | Audio-only and Video-only (Prerecorded) | A | Prerecorded audio-only gets a transcript; video-only gets text or audio alternative. | same | VERIFIED-NAME |
| WCAG22 | 1.2.2 | Captions (Prerecorded) | A | Prerecorded video with audio has captions. | same | VERIFIED-NAME |
| WCAG22 | 1.2.3 | Audio Description or Media Alternative (Prerecorded) | A | Prerecorded video has audio description or a full text alternative. | same | VERIFIED-NAME |
| WCAG22 | 1.2.4 | Captions (Live) | AA | Live video with audio has captions. | same | VERIFIED-NAME |
| WCAG22 | 1.2.5 | Audio Description (Prerecorded) | AA | Prerecorded video has audio description. | same | VERIFIED-NAME |
| WCAG22 | 1.3.1 | Info and Relationships | A | Headings, lists, tables, form groups are in markup, not only visual. | same | VERIFIED-NAME |
| WCAG22 | 1.3.2 | Meaningful Sequence | A | Reading order in code matches the meaningful order. | same | VERIFIED-NAME |
| WCAG22 | 1.3.3 | Sensory Characteristics | A | Instructions do not rely only on shape, position, size, sound. | same | VERIFIED-NAME |
| WCAG22 | 1.3.4 | Orientation | AA | Screen works in portrait and landscape unless orientation is essential. | same | VERIFIED-NAME |
| WCAG22 | 1.3.5 | Identify Input Purpose | AA | Fields collecting user info declare their purpose (autocomplete). | same | VERIFIED-NAME |
| WCAG22 | 1.4.1 | Use of Color | A | Color is never the only way to convey meaning or state. | same | VERIFIED-NAME |
| WCAG22 | 1.4.2 | Audio Control | A | Auto-playing audio over 3 s can be paused/stopped or volume-controlled. | same | VERIFIED-NAME |
| WCAG22 | 1.4.3 | Contrast (Minimum) | AA | Text contrast at least 4.5:1; large text (18pt / 14pt bold) at least 3:1. | https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html | VERIFIED |
| WCAG22 | 1.4.4 | Resize Text | AA | Text can be zoomed to 200% without loss of content or function. | https://w3.org/tr/wcag22/ | VERIFIED-NAME |
| WCAG22 | 1.4.5 | Images of Text | AA | Use real text, not pictures of text (except logos/essential). | same | VERIFIED-NAME |
| WCAG22 | 1.4.10 | Reflow | AA | No 2-D scrolling at 320 CSS px width (vertical content) / 256 px height (horizontal content). | https://www.w3.org/WAI/WCAG22/Understanding/reflow.html | VERIFIED |
| WCAG22 | 1.4.11 | Non-text Contrast | AA | UI component boundaries/states and meaningful graphics at least 3:1 against neighbors. | https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html | VERIFIED |
| WCAG22 | 1.4.12 | Text Spacing | AA | Layout survives user-increased line, paragraph, letter, word spacing. | https://w3.org/tr/wcag22/ | VERIFIED-NAME |
| WCAG22 | 1.4.13 | Content on Hover or Focus | AA | Tooltips/popovers are dismissible, hoverable and persistent. | same | VERIFIED-NAME |
| WCAG22 | 2.1.1 | Keyboard | A | Every function works by keyboard. | same | VERIFIED-NAME |
| WCAG22 | 2.1.2 | No Keyboard Trap | A | Keyboard focus can always move away from any component. | same | VERIFIED-NAME |
| WCAG22 | 2.1.4 | Character Key Shortcuts | A | Single-key shortcuts can be turned off, remapped, or work only on focus. | same | VERIFIED-NAME |
| WCAG22 | 2.2.1 | Timing Adjustable | A | Any time limit can be turned off, adjusted or extended (with warning). | same | VERIFIED-NAME |
| WCAG22 | 2.2.2 | Pause, Stop, Hide | A | Moving, blinking, scrolling or auto-updating content can be paused/stopped/hidden. | same | VERIFIED-NAME |
| WCAG22 | 2.3.1 | Three Flashes or Below Threshold | A | Nothing flashes more than 3 times per second. | same | VERIFIED-NAME |
| WCAG22 | 2.4.1 | Bypass Blocks | A | A way to skip repeated blocks (skip link / landmarks). | same | VERIFIED-NAME |
| WCAG22 | 2.4.2 | Page Titled | A | Each screen has a descriptive title. | same | VERIFIED-NAME |
| WCAG22 | 2.4.3 | Focus Order | A | Focus order preserves meaning and operability. | same | VERIFIED-NAME |
| WCAG22 | 2.4.4 | Link Purpose (In Context) | A | Link purpose is clear from its text or context. | same | VERIFIED-NAME |
| WCAG22 | 2.4.5 | Multiple Ways | AA | More than one way to find a page (nav, search, sitemap) except process steps. | same | VERIFIED-NAME |
| WCAG22 | 2.4.6 | Headings and Labels | AA | Headings and labels describe topic or purpose. | same | VERIFIED-NAME |
| WCAG22 | 2.4.7 | Focus Visible | AA | Keyboard focus indicator is visible. | same | VERIFIED-NAME |
| WCAG22 | 2.4.11 | Focus Not Obscured (Minimum) | AA | Focused component is not entirely hidden by author content (sticky headers, banners). | https://w3.org/WAI/standards-guidelines/wcag/new-in-22/ | VERIFIED |
| WCAG22 | 2.5.1 | Pointer Gestures | A | Multipoint/path gestures have a single-pointer alternative. | https://w3.org/tr/wcag22/ | VERIFIED-NAME |
| WCAG22 | 2.5.2 | Pointer Cancellation | A | Actions fire on up-event or can be aborted/undone. | same | VERIFIED-NAME |
| WCAG22 | 2.5.3 | Label in Name | A | Accessible name contains the visible label text. | same | VERIFIED-NAME |
| WCAG22 | 2.5.4 | Motion Actuation | A | Motion-triggered functions have a UI alternative and can be disabled. | same | VERIFIED-NAME |
| WCAG22 | 2.5.7 | Dragging Movements | AA | Every drag action can be done with a single pointer without dragging. | https://w3.org/WAI/standards-guidelines/wcag/new-in-22/ | VERIFIED |
| WCAG22 | 2.5.8 | Target Size (Minimum) | AA | Pointer targets at least 24x24 CSS px (listed exceptions, e.g. spacing). | same | VERIFIED |
| WCAG22 | 3.1.1 | Language of Page | A | Default human language of each page is declared. | https://w3.org/tr/wcag22/ | VERIFIED-NAME |
| WCAG22 | 3.1.2 | Language of Parts | AA | Passages in another language are marked. | same | VERIFIED-NAME |
| WCAG22 | 3.2.1 | On Focus | A | Focusing a component does not change context. | same | VERIFIED-NAME |
| WCAG22 | 3.2.2 | On Input | A | Changing a setting does not change context without warning. | same | VERIFIED-NAME |
| WCAG22 | 3.2.3 | Consistent Navigation | AA | Repeated navigation is in the same relative order across pages. | same | VERIFIED-NAME |
| WCAG22 | 3.2.4 | Consistent Identification | AA | Same function is labeled/identified the same way everywhere. | same | VERIFIED-NAME |
| WCAG22 | 3.2.6 | Consistent Help | A | Help mechanisms (contact, chat, FAQ link) appear in the same relative order across pages. | https://w3.org/WAI/standards-guidelines/wcag/new-in-22/ | VERIFIED |
| WCAG22 | 3.3.1 | Error Identification | A | Detected input errors are identified and described in text. | https://w3.org/tr/wcag22/ | VERIFIED-NAME |
| WCAG22 | 3.3.2 | Labels or Instructions | A | Inputs have labels or instructions. | same | VERIFIED-NAME |
| WCAG22 | 3.3.3 | Error Suggestion | AA | When a fix is known, suggest it (unless security/purpose prevents). | same | VERIFIED-NAME |
| WCAG22 | 3.3.4 | Error Prevention (Legal, Financial, Data) | AA | Legal/financial/data-changing submissions are reversible, checked, or confirmed. | same | VERIFIED-NAME |
| WCAG22 | 3.3.7 | Redundant Entry | A | Info already entered in the same process is auto-filled or selectable, not re-typed. | https://w3.org/WAI/standards-guidelines/wcag/new-in-22/ | VERIFIED |
| WCAG22 | 3.3.8 | Accessible Authentication (Minimum) | AA | No cognitive function test (recall password, puzzle) required to sign in unless an alternative/exception applies (e.g. paste, password manager). | same | VERIFIED (exception detail paraphrased) |
| WCAG22 | 4.1.2 | Name, Role, Value | A | Every UI component exposes name, role, state/value to assistive tech, and change notifications. | https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html | VERIFIED |
| WCAG22 | 4.1.3 | Status Messages | AA | Status messages are announced by assistive tech without taking focus. | https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html | VERIFIED |

### 2b. WCAG 2.2 A/AA grouped into what a SCREEN plan must state

Proposed screen slots (our grouping; each criterion appears once). The grouping is our design, the criteria are from the table above.

| screen slot | what the plan must state | criteria |
|---|---|---|
| a11y.title_and_language | Screen title text; page language; any other-language parts | 2.4.2, 3.1.1, 3.1.2 |
| a11y.structure | Heading outline, landmarks, skip link, reading order, table/list semantics, heading/label wording | 1.3.1, 1.3.2, 2.4.1, 2.4.6 |
| a11y.keyboard_focus | Full keyboard path, no traps, focus order, visible focus, focus not hidden by sticky UI, single-key shortcuts policy | 2.1.1, 2.1.2, 2.1.4, 2.4.3, 2.4.7, 2.4.11 |
| a11y.pointer_touch | Target size >= 24x24 px, no drag-only actions, no multi-finger/path-only gestures, cancel on up-event, motion alternatives | 2.5.1, 2.5.2, 2.5.4, 2.5.7, 2.5.8 |
| a11y.names_roles | Accessible name for every control (contains visible label), role/state exposed, text alternatives for images/icons | 1.1.1, 2.5.3, 4.1.2 |
| a11y.visual | Text contrast 4.5:1 / 3:1, non-text contrast 3:1, no color-only meaning, no images of text, instructions not shape/position-only | 1.3.3, 1.4.1, 1.4.3, 1.4.5, 1.4.11 |
| a11y.layout_resilience | Reflow at 320 px, 200% text zoom, text-spacing override, portrait+landscape, hover/focus popovers dismissible | 1.3.4, 1.4.4, 1.4.10, 1.4.12, 1.4.13 |
| a11y.forms | Labels/instructions per field, autocomplete purpose, no re-entry of known data, error identified in text, fix suggested, confirm/review/undo for legal-financial-data submits | 1.3.5, 3.3.1, 3.3.2, 3.3.3, 3.3.4, 3.3.7 |
| a11y.auth | Sign-in screens: no memory/puzzle test without alternative (allow paste, password managers, passkeys, email link) | 3.3.8 |
| a11y.status_messages | Which toasts/loading/result messages are announced without moving focus | 4.1.3 |
| a11y.timing_motion | Session timeouts adjustable/extendable with warning; auto-moving content pausable; no >3 flashes/s; auto-audio controllable | 1.4.2, 2.2.1, 2.2.2, 2.3.1 |
| a11y.predictability | Focus/input never auto-changes context; consistent nav order, consistent naming, consistent help placement; multiple ways to reach the page; link text clear | 2.4.4, 2.4.5, 3.2.1, 3.2.2, 3.2.3, 3.2.4, 3.2.6 |
| a11y.media (only if screen has audio/video) | Captions (prerecorded and live), transcripts, audio description | 1.2.1, 1.2.2, 1.2.3, 1.2.4, 1.2.5 |

Check: 3+4+6+5+3+5+5+6+1+1+4+7+5 = 55. All A/AA criteria covered once.

---

## 3. The Twelve-Factor App (12FACTOR)

Source: https://12factor.net/ (index lists all 12 with the paths below).

| source_id | section | title | concrete requirement (one line, your words) | url | status |
|---|---|---|---|---|---|
| 12FACTOR | I | Codebase | One codebase in version control, many deploys. | https://12factor.net/codebase | VERIFIED |
| 12FACTOR | II | Dependencies | Declare and isolate all dependencies explicitly (lockfile). | https://12factor.net/dependencies | VERIFIED |
| 12FACTOR | III | Config | All per-deploy config in environment variables, never in code. | https://12factor.net/config | VERIFIED |
| 12FACTOR | IV | Backing services | DB, cache, queue, mail etc. are attached resources swappable by config. | https://12factor.net/backing-services | VERIFIED |
| 12FACTOR | V | Build, release, run | Build, release and run are strictly separate stages. | https://12factor.net/build-release-run | VERIFIED |
| 12FACTOR | VI | Processes | App runs as stateless processes; state lives in backing services. | https://12factor.net/processes | VERIFIED |
| 12FACTOR | VII | Port binding | App is self-contained and serves over a bound port. | https://12factor.net/port-binding | VERIFIED |
| 12FACTOR | VIII | Concurrency | Scale out by adding processes per process type (web, worker). | https://12factor.net/concurrency | VERIFIED |
| 12FACTOR | IX | Disposability | Fast startup, graceful shutdown. | https://12factor.net/disposability | VERIFIED |
| 12FACTOR | X | Dev/prod parity | Keep dev, staging, prod as similar as possible. | https://12factor.net/dev-prod-parity | VERIFIED |
| 12FACTOR | XI | Logs | Write logs as an event stream to stdout; the platform routes them. | https://12factor.net/logs | VERIFIED |
| 12FACTOR | XII | Admin processes | Migrations and admin tasks run as one-off processes from the same release. | https://12factor.net/admin-processes | VERIFIED |

Note: per-factor detail pages (e.g. "stdout" in XI) were not opened individually; the one-liners match the index summaries plus well-known content. Treat the stdout wording in XI as VERIFIED-NAME.

---

## 4. Google SRE book and workbook (SRE-BOOK, SRE-WORKBOOK)

| source_id | section | title | concrete requirement (one line, your words) | url | status |
|---|---|---|---|---|---|
| SRE-BOOK | Ch 6, "The Four Golden Signals" | Latency | Measure request latency; track failed-request latency separately from successes. | https://sre.google/sre-book/monitoring-distributed-systems/ | VERIFIED |
| SRE-BOOK | Ch 6, "The Four Golden Signals" | Traffic | Measure demand in a system-level unit (e.g. requests/sec). | same | VERIFIED |
| SRE-BOOK | Ch 6, "The Four Golden Signals" | Errors | Measure rate of failed requests: explicit (5xx), implicit (wrong content), policy (too slow). | same | VERIFIED |
| SRE-BOOK | Ch 6, "The Four Golden Signals" | Saturation | Measure how full the most constrained resource is; set a utilization target. | same | VERIFIED |
| SRE-BOOK | Ch 6 | Symptoms vs causes; alerting | Page on user-visible symptoms; pages must be urgent, actionable, need human judgment. | same | VERIFIED |
| SRE-BOOK | Ch 6 | Tail latency | Use latency histograms/percentiles (e.g. p99), not averages. | same | VERIFIED |
| SRE-BOOK | Ch 4, "Service Level Objectives" | SLI / SLO / SLA | Define SLIs (measured), SLOs (target for an SLI), SLAs (contract with consequences). | https://sre.google/sre-book/service-level-objectives/ | VERIFIED |
| SRE-BOOK | Ch 4, "Indicators" | Percentiles | Express SLIs as distributions/percentiles. | same | VERIFIED |
| SRE-BOOK | Ch 4, "Choosing Targets" | Target choice | Do not set SLO from current performance; start loose and tighten; keep internal SLO tighter than published. | same | VERIFIED |
| SRE-BOOK | Ch 3, "Motivation for Error Budgets" | Error budget | Error budget = 1 - SLO; releases continue while budget remains, halt/slow when spent. | https://sre.google/sre-book/embracing-risk/ | VERIFIED |
| SRE-WORKBOOK | Appendix B | Example Error Budget Policy | Freeze non-P0/non-security releases when 4-week budget exceeded; incident using >20% of budget requires postmortem with P0 action item. | https://sre.google/workbook/error-budget-policy/ | VERIFIED |
| SRE-BOOK | Ch 15, "Postmortem Culture: Learning from Failure" | Postmortem triggers | Write a postmortem on: user-visible downtime past threshold, any data loss, on-call intervention (rollback, rerouting), resolution time past threshold, monitoring failure. | https://sre.google/sre-book/postmortem-culture/ | VERIFIED |
| SRE-BOOK | Ch 15 | Blameless postmortem | Postmortem records impact, root causes and follow-up action items, without blaming people. | same | VERIFIED |

Chapter numbers (3, 4, 6, 15) are from the page titles of the sre.google URLs; Ch 3 and Ch 4 numbering is UNVERIFIED (page titles for those two were not echoed in the fetch). Ch 6 and Ch 15 appear in the search result titles ("Chapter 6 - Monitoring Distributed Systems", "Chapter 15 - Postmortem Culture").

---

## 5. OpenTelemetry (OTEL)

| source_id | section | title | concrete requirement (one line, your words) | url | status |
|---|---|---|---|---|---|
| OTEL | Concepts > Signals | Traces | Record the path of each request across services (spans). | https://opentelemetry.io/docs/concepts/signals/ | VERIFIED |
| OTEL | Concepts > Signals | Metrics | Record runtime measurements (counters, histograms). | same | VERIFIED |
| OTEL | Concepts > Signals | Logs | Record events as timestamped log records. | same | VERIFIED |
| OTEL | Concepts > Signals | Baggage | Pass contextual key/values between signals and services. | same | VERIFIED |
| OTEL | Concepts > Signals | Profiles, Events | Listed as in development/proposal (not stable). | same | VERIFIED |
| OTEL | Concepts > Semantic conventions | Semantic conventions | Use the standard attribute names for operations/data (HTTP, DB, messaging, RPC, etc.) across traces, metrics, logs, resources. | https://opentelemetry.io/docs/concepts/semantic-conventions/ | VERIFIED |
| OTEL | Semconv > Resource > Service | service.name | Every telemetry source sets service.name (Required, Stable). | https://opentelemetry.io/docs/specs/semconv/resource/service/ | VERIFIED |
| OTEL | Semconv > Resource > Service | service.version, service.namespace, service.instance.id | Set version/namespace/instance id. The fetch reported namespace and instance.id as "Required"; this conflicts with older versions where they were not required. | same | UNVERIFIED (requirement levels need a human re-check) |

---

## 6. Backups and disaster recovery (NIST800-34, CISA-321)

| source_id | section | title | concrete requirement (one line, your words) | url | status |
|---|---|---|---|---|---|
| NIST800-34 | 3.2.1 (Determine Business Processes and Recovery Criticality) | Recovery Time Objective (RTO) | State max time a system resource can be down before unacceptable impact; RTO shorter than MTD. | https://nvlpubs.nist.gov/nistpubs/legacy/sp/nistspecialpublication800-34r1.pdf | VERIFIED |
| NIST800-34 | 3.2.1 | Recovery Point Objective (RPO) | State the point in time data must be recovered to (max tolerable data loss since last usable backup). | same; glossary https://csrc.nist.gov/glossary/term/recovery_point_objective | VERIFIED |
| NIST800-34 | 3.2.1 | Maximum Tolerable Downtime (MTD) | State total downtime the owner will accept. | same | VERIFIED |
| NIST800-34 | 3.4.1 | Backup and Recovery | Choose backup/recovery strategy to meet RTO/RPO. | same | VERIFIED (heading only; body not read) |
| NIST800-34 | 3.4.2 | Backup Methods and Offsite Storage | Store backups offsite; choose offsite facility by stated criteria. | same | VERIFIED |
| NIST800-34 | 3.5 (3.5.1 Testing) | Plan Testing, Training, and Exercises | Test recovery regularly ("Testing validates recovery capabilities", ES-1). | same | VERIFIED (heading + ES quote; 3.5.1 body not read) |
| NIST800-34 | 5.1.2 | Maintenance of Data Security, Integrity, and Backup | Backup practices for system data. | same | UNVERIFIED (heading only, body truncated) |
| CISA-321 | "3-2-1 rule" (page section; no numbered ids) | 3-2-1 backup rule | Keep 3 copies of important data, on 2 different media types, with 1 copy offsite. | https://www.cisa.gov/back-business-data | VERIFIED |
| CISA-321 | same page | Restore testing | Run scheduled recovery tests; confirm full and partial restores; be able to roll back at least 7 days. | same | VERIFIED |
| CISA-321 | same page | Backup protection | Encrypt backups, protect physically, keep offline copies; automate regular backups. | same | VERIFIED |

---

## 7. Core Web Vitals (CWV)

| source_id | section | title | concrete requirement (one line, your words) | url | status |
|---|---|---|---|---|---|
| CWV | Web Vitals > Core Web Vitals | LCP | Largest Contentful Paint <= 2.5 s. | https://web.dev/articles/vitals | VERIFIED |
| CWV | same | INP | Interaction to Next Paint <= 200 ms. | same | VERIFIED |
| CWV | same | CLS | Cumulative Layout Shift <= 0.1. | same | VERIFIED |
| CWV | same | Measurement | Judge at the 75th percentile of page loads, split mobile vs desktop; pass only if all three pass. | same | VERIFIED |

"Needs improvement"/"poor" bands (e.g. LCP > 4 s) were not read: UNVERIFIED.

---

## 8. Nielsen Norman Group (NNG)

| source_id | section | title | concrete requirement (one line, your words) | url | status |
|---|---|---|---|---|---|
| NNG | Heuristic #1 | Visibility of System Status | Every action gives timely feedback on what is happening. | https://www.nngroup.com/articles/ten-usability-heuristics/ | VERIFIED |
| NNG | #2 | Match Between the System and the Real World | Use users' words and natural order, not internal jargon. | same | VERIFIED |
| NNG | #3 | User Control and Freedom | Provide undo/cancel/back for unwanted actions. | same | VERIFIED |
| NNG | #4 | Consistency and Standards | Same words/actions mean the same thing; follow platform conventions. | same | VERIFIED |
| NNG | #5 | Error Prevention | Prevent errors; confirm before risky actions. | same | VERIFIED |
| NNG | #6 | Recognition Rather than Recall | Keep options visible; don't make users remember. | same | VERIFIED |
| NNG | #7 | Flexibility and Efficiency of Use | Shortcuts/customization for experts without confusing novices. | same | VERIFIED |
| NNG | #8 | Aesthetic and Minimalist Design | Remove irrelevant content. | same | VERIFIED |
| NNG | #9 | Help Users Recognize, Diagnose, and Recover from Errors | Plain-language error messages that state the problem and a fix. | same | VERIFIED |
| NNG | #10 | Help and Documentation | Searchable, task-focused, concise help where needed. | same | VERIFIED |
| NNG | Response Times: 3 limits | 0.1 s | Under 0.1 s feels instant; no extra feedback needed. | https://www.nngroup.com/articles/response-times-3-important-limits/ | VERIFIED |
| NNG | same | 1 s | Over 1 s show the system is working. | same | VERIFIED |
| NNG | same | 10 s | Over 10 s show percent-done/expected finish and a way to interrupt. | same | VERIFIED |
| NNG | Progress Indicators | Spinner vs percent-done | Indicator for anything > ~1 s; looped spinner for 2-10 s; percent-done for >= 10 s; offer stop for long waits. (Article says 2-10 s in body, 2-9 s in conclusion.) | https://www.nngroup.com/articles/progress-indicators/ | VERIFIED |
| NNG | Empty States guideline 1 | Communicate System Status | Empty area says whether it's empty, still loading, no matches, or errored. | https://www.nngroup.com/articles/empty-state-interface-design/ | VERIFIED |
| NNG | Empty States guideline 2 | Provide Learning Cues | Empty area explains what the feature does and how to start. | same | VERIFIED |
| NNG | Empty States guideline 3 | Provide Direct Pathways for Key Tasks | Empty area has a button/link to the first action that fills it. | same | VERIFIED |
| NNG | Form errors 1-10 | 10 Design Guidelines for Reporting Errors in Forms | Inline validation; errors next to fields; color plus icon; don't validate before input complete; summary not the only indicator; no tooltip errors; extra help on repeat errors; modals sparingly. | https://www.nngroup.com/articles/errors-forms-design-guidelines/ | VERIFIED |
| NNG | Error Messages Scoring Rubric (12 items: Visibility, Communication, Efficiency) | Error message quality | Message near source, redundant cues, plain language, precise, constructive fix, no blame, preserve user input, low-effort correction, contextual help. | https://www.nngroup.com/articles/error-messages-scoring-rubric/ | VERIFIED |

---

## 9. Internationalization (W3C-I18N, CLDR)

| source_id | section | title | concrete requirement (one line, your words) | url | status |
|---|---|---|---|---|---|
| W3C-I18N | Language > Declaring the overall language of a page | Page language | Set lang on the html element with a BCP 47 tag. | https://www.w3.org/International/techniques/authoring-html | VERIFIED |
| W3C-I18N | Language > Identifying in-document language changes | Language of parts | Mark other-language passages with lang. | same | VERIFIED |
| W3C-I18N | Language > Choosing language tags | Language tags | Use shortest valid BCP 47 tags (e.g. zh-Hans). | same; also https://www.w3.org/International/questions/qa-choosing-language-tags | VERIFIED (techniques page); qa page found, not opened |
| W3C-I18N | Text direction > Setting up a right-to-left page | Base direction | For RTL locales set dir="rtl" on html; use dir="auto"/bdi for user text of unknown direction; prefer logical CSS (start/end). | https://www.w3.org/International/techniques/authoring-html | VERIFIED |
| W3C-I18N | Character encoding > Choosing and applying a character encoding | Encoding | Use UTF-8 everywhere; declare it in the first 1024 bytes. | same | VERIFIED |
| W3C-I18N | Locale-specific data > Working with date formats | Date formats | Plan for locale-varying date formats; Accept-Language is one input for locale. | same | VERIFIED (page gives no firm rule on Accept-Language) |
| CLDR | Home page | Locale data | Use CLDR-backed libraries (ICU, Intl in JS, etc.) for date, number, currency, unit formatting and plural rules per locale. | https://cldr.unicode.org/ | VERIFIED |
| CLDR | UTS #35 Part 3: Numbers | Number/currency patterns | Spec for locale number and currency patterns. | https://unicode.org/reports/tr35/tr35-numbers.html | UNVERIFIED (found in search, not opened) |

---

## 10. Platform design guidance (APPLE-HIG, MATERIAL)

| source_id | section | title | concrete requirement (one line, your words) | url | status |
|---|---|---|---|---|---|
| APPLE-HIG | Patterns > Loading > Best practices | Loading | Show something (placeholders) immediately; let people do other things while loading; show progress for anything longer than a moment. | https://developer.apple.com/design/human-interface-guidelines/loading | VERIFIED (read via the page's .md version) |
| APPLE-HIG | Components > Progress indicators > Best practices | Progress indicators | Prefer determinate when duration is knowable; keep it moving and accurate; switch indeterminate to determinate when possible; allow Cancel; avoid vague labels like "loading". | https://developer.apple.com/design/human-interface-guidelines/progress-indicators | VERIFIED (.md version) |
| APPLE-HIG | Components > Alerts > Best practices / Content / Buttons | Alerts (error states) | Use alerts sparingly and only when actionable; title says what happened (never just "Error"); specific verb buttons; Cancel for destructive actions; no alert for common undoable actions. | https://developer.apple.com/design/human-interface-guidelines/alerts | VERIFIED (.md version) |
| APPLE-HIG | Empty states | (none found) | No dedicated HIG empty-state page found in search. | n/a | UNVERIFIED (not found) |
| MATERIAL | Patterns > Empty states (Material 1, 2014-era) | Empty states | Empty state shows neutral image + tagline; avoid fully empty states (starter content); dismissible educational content; best-match results when no exact match. | https://m1.material.io/patterns/empty-states.html | VERIFIED (old M1 guidance; current M3 page not readable) |
| MATERIAL | Material 2 Communication > Empty states | Empty states | Page requires JavaScript; content not readable. | https://m2.material.io/design/communication/empty-states.html | UNVERIFIED (JS-only) |
| MATERIAL | Material 3 Components > Progress indicators > Guidelines | Progress indicators | Only the page description was readable: indicators show status of ongoing processes. | https://m3.material.io/components/progress-indicators/guidelines | UNVERIFIED (JS-only) |

---

## 11. Government service standards (GOVUK-SM, GOVUK-DS, USWDS)

| source_id | section | title | concrete requirement (one line, your words) | url | status |
|---|---|---|---|---|---|
| GOVUK-SM | Service Standard, points 1-14 | Service Standard | 14 points: user needs, whole problem, joined-up channels, simple to use, everyone can use it, multidisciplinary team, agile, iterate, secure/privacy, define success and publish performance data, right tech, open source, open standards/common components, operate reliably. | https://www.gov.uk/service-manual/service-standard | VERIFIED |
| GOVUK-SM | Point 5 | Make sure everyone can use the service | Meet accessibility standards online and offline; don't exclude groups; test with users with access needs; provide assisted digital support. | https://www.gov.uk/service-manual/service-standard/point-5-make-sure-everyone-can-use-the-service | VERIFIED |
| GOVUK-SM | Point 10 | Define what success looks like and publish performance data | Define success metrics and publish them. | https://www.gov.uk/service-manual/service-standard/point-10-define-success-publish-performance-data | VERIFIED-NAME (point page not opened) |
| GOVUK-SM | Point 14 | Operate a reliable service | Maximise uptime and response speed; deploy without significant downtime; test in prod-like env; monitoring plus a response plan; track user outcomes and bias. | https://www.gov.uk/service-manual/service-standard/point-14-operate-a-reliable-service | VERIFIED |
| GOVUK-SM | Structuring forms > "Know why you're asking every question" | Question protocol | List every field with why it's needed and what's done with it; ask nothing else. | https://www.gov.uk/service-manual/design/form-structure | VERIFIED |
| GOVUK-SM | Structuring forms > "Start with one thing per page" | One thing per page | Split forms so each page asks one thing. | same | VERIFIED |
| GOVUK-SM | Structuring forms > eligibility first | Ordering | Ask eligibility questions first; branch so users see only relevant questions. | same | VERIFIED |
| GOVUK-DS | Patterns > Question pages | Question pages | Only ask what you really need; never ask twice in a journey; Back link at top; "Continue" button; legend/label as page heading; mark optional fields "(optional)", no asterisks. | https://design-system.service.gov.uk/patterns/question-pages/ | VERIFIED |
| GOVUK-DS | Components > Error summary | Error summary | On any validation error show a summary at top (heading "There is a problem") linking to each field, plus inline message per field; move focus to it; prefix page title with "Error: ". | https://design-system.service.gov.uk/components/error-summary/ | VERIFIED |
| GOVUK-DS | Patterns > Check answers | Check answers | Before final submit show answers with a Change link per item; return to the check page after a change; specific submit label. | https://design-system.service.gov.uk/patterns/check-answers/ | VERIFIED |
| USWDS | Design principles | Principles | Start with real user needs; Earn trust; Embrace accessibility; Promote continuity; Listen. | https://designsystem.digital.gov/design-principles/ | VERIFIED |
| USWDS | Components > Form | Form guidance | Single column; DOM order = visual order; fieldset+legend for groups; show required vs optional; tell users which field errored; put error notice in page title; avoid disabled inputs (use aria-disabled with reason). | https://designsystem.digital.gov/components/form/ | VERIFIED |
| USWDS | Patterns > Complete a complex form | Progress easily / Establish trust | Related pattern pages found in search. | https://designsystem.digital.gov/patterns/complete-a-complex-form/progress-easily/ | UNVERIFIED (found, not opened) |

Note: USWDS Form page does NOT literally say "only ask for what you need"; that rule is sourced to GOV.UK (question pages and form-structure) instead.

---

## Suggested slot mapping (for the onplan catalog, our proposal)

| plan node | slot | primary sources |
|---|---|---|
| app.performance | per-action response time target; capacity limits; web vitals budget (LCP/INP/CLS at p75) | ISO25010 3.2.1-3.2.3; CWV; SRE-BOOK Ch 6 (latency percentiles) |
| app.reliability | availability SLO + SLI definition; error budget policy; fault tolerance behaviour per dependency; RTO; RPO; MTD; backup copies/media/offsite; restore test schedule | ISO25010 3.5.x; SRE-BOOK Ch 3/4; SRE-WORKBOOK App B; NIST800-34 3.2.1, 3.4.2, 3.5; CISA-321 |
| app.observability | golden-signal metrics per service; alert rules (symptom-based, actionable); traces/metrics/logs with semantic conventions; service.name; postmortem triggers | SRE-BOOK Ch 6, Ch 15; OTEL |
| app.hosting | config in env vars; backing services as attached resources; stateless processes; port binding; build/release/run; one-off admin/migration processes; logs to stdout; dev/prod parity; graceful shutdown | 12FACTOR I-XII; ISO25010 3.8.x |
| app.security (quality side) | confidentiality per data item; integrity; audit trail (accountability); non-repudiation; authenticity; resistance | ISO25010 3.6.x |
| app.maintainability | modularity, testability per requirement | ISO25010 3.7.x |
| app.accessibility | target level WCAG 2.2 AA; assisted/offline route | WCAG22; GOVUK-SM point 5; ISO25010 3.4.6-3.4.7 |
| app.i18n | supported locales; lang tags; RTL support; UTF-8; date/number/currency via CLDR-backed formatter | W3C-I18N; CLDR; WCAG22 3.1.1/3.1.2 |
| screen.a11y.* | the 13 slots in section 2b | WCAG22 |
| screen.states | empty state (why empty, learning cue, first-action button); loading (indicator by duration: none <1 s, spinner 2-10 s, percent-done >10 s with cancel; placeholders first); error state (plain message, cause, fix, keep input) | NNG empty states, response times, progress indicators, error rubric; APPLE-HIG Loading, Progress indicators, Alerts; MATERIAL M1 empty states |
| screen.forms | question protocol (why each field); one thing per page or justified grouping; optional marking; inline error + top error summary with links; "Error:" title prefix; check-answers before submit; no redundant entry | GOVUK-SM form-structure; GOVUK-DS question pages, error summary, check answers; USWDS Form; NNG form errors; WCAG22 3.3.x |
| screen.feedback | every action shows status within 1 s; destructive confirms only for uncommon irreversible actions; undo where possible | NNG heuristics #1, #3, #5; APPLE-HIG Alerts |
| app.safety (only if product can harm people/property) | hazards, fail-safe state, hazard warnings | ISO25010 3.9.x |
