# Privacy, legal, app store, email, children, accessibility: requirements catalog

Research date: 2026-12-22. Every row was read on the page in the url column (WebFetch), unless the row is marked **UNVERIFIED** or **SECONDARY**.
- **UNVERIFIED** = the id or requirement was not visible in the fetched text (truncated page, rate limit, or not stated). Don't cite it as verified.
- **SECONDARY** = read on a reputable mirror because the official host could not be fetched. The section id is right, but re-check against the official text before shipping.
- Requirement text is my own one-line paraphrase, not a quote.

Fetch notes:
- eur-lex.europa.eu was rate-limited by the fetch service for most GDPR article pages. GDPR rows were read on gdpr-info.eu, which reproduces the official text. The eur-lex ELI form is `https://eur-lex.europa.eu/eli/reg/2016/679/art_N/oj/eng`.
- leginfo.legislature.ca.gov could not be reached. CCPA rows were read on the CPPA's own published statute PDF (cppa.ca.gov, stored copy dated 2026-10-27). CalOPPA was read on Justia (SECONDARY).
- The fetcher reads only the first 120,000 characters of a page. So EAA Art. 31/32 and the EN 301 549 clause 9 body text were not reached.

---

## 1. GDPR: Regulation (EU) 2016/679

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| GDPR | Art. 5(1)(e) | Principles: storage limitation | Keep identifiable personal data no longer than its purpose needs, so every entity holding personal data needs a retention period. | https://gdpr-info.eu/art-5-gdpr/ |
| GDPR | Art. 5(1)(f) | Principles: integrity and confidentiality | Process personal data with appropriate security against unauthorised access, loss or damage. | https://gdpr-info.eu/art-5-gdpr/ |
| GDPR | Art. 5(2) | Principles: accountability | The controller must be able to show it complies with the Art. 5(1) principles. | https://gdpr-info.eu/art-5-gdpr/ |
| GDPR | Art. 6(1)(a)-(f) | Lawfulness of processing | Each processing purpose needs one lawful basis: consent, contract, legal obligation, vital interests, public task or legitimate interests. | https://gdpr-info.eu/art-6-gdpr/ |
| GDPR | Art. 7(1) | Conditions for consent | Where consent is the basis, store proof that the user consented (who, when, what). | https://gdpr-info.eu/art-7-gdpr/ |
| GDPR | Art. 7(2) | Conditions for consent | A consent request inside a wider document must be clearly separate and in plain language. | https://gdpr-info.eu/art-7-gdpr/ |
| GDPR | Art. 7(3) | Conditions for consent | Users can withdraw consent at any time, withdrawing must be as easy as giving it, and users are told this before they consent. | https://gdpr-info.eu/art-7-gdpr/ |
| GDPR | Art. 7(4) | Conditions for consent | Don't make a service conditional on consent to processing the service doesn't need. | https://gdpr-info.eu/art-7-gdpr/ |
| GDPR | Art. 8(1) | Child's consent (information society services) | Where consent is the basis and the service is offered to children, users under 16 (member states may lower this, but not below 13) need a parent's consent. | https://gdpr-info.eu/art-8-gdpr/ |
| GDPR | Art. 8(2) | Child's consent | Make reasonable efforts, using available technology, to verify parental consent. | https://gdpr-info.eu/art-8-gdpr/ |
| GDPR | Art. 9(1) | Special categories | Processing health, biometric (for ID), genetic, racial/ethnic, political, religious, trade-union, or sex-life/orientation data is prohibited unless an Art. 9(2) exception applies. | https://gdpr-info.eu/art-9-gdpr/ |
| GDPR | Art. 9(2)(a) | Special categories: explicit consent | Explicit consent for specified purposes is one way to lift the Art. 9(1) prohibition. | https://gdpr-info.eu/art-9-gdpr/ |
| GDPR | Art. 12(1) | Transparent information | Privacy information must be concise, transparent, easy to reach and in plain language. | https://gdpr-info.eu/art-12-gdpr/ |
| GDPR | Art. 12(3) | Response time for rights requests | Answer a data subject request within one month. This can be extended by two more months if the user is told why within the first month. | https://gdpr-info.eu/art-12-gdpr/ |
| GDPR | Art. 12(5) | Free of charge | Rights requests are free, unless they are manifestly unfounded or excessive. | https://gdpr-info.eu/art-12-gdpr/ |
| GDPR | Art. 13(1)(a)-(f) | Notice: data collected from the user | At collection, state: controller identity and contact, DPO contact, purposes and legal basis, legitimate interests, recipients, and third-country transfers. | https://gdpr-info.eu/art-13-gdpr/ |
| GDPR | Art. 13(2)(a)-(f) | Notice: further information | Also state: retention period or criteria, the user's rights, right to withdraw consent, right to complain to a regulator, whether giving data is required, and any automated decision-making. | https://gdpr-info.eu/art-13-gdpr/ |
| GDPR | Art. 14(3)(a) | Notice: data not collected from the user | If data comes from a third party, give the notice within a reasonable period and at the latest within one month. | https://gdpr-info.eu/art-14-gdpr/ |
| GDPR | Art. 15(1),(3) | Right of access | Give users confirmation of processing and a copy of their data, in a common electronic form if they asked electronically. | https://gdpr-info.eu/art-15-gdpr/ |
| GDPR | Art. 16 | Right to rectification | Let users correct inaccurate data and complete incomplete data without undue delay. | https://gdpr-info.eu/art-16-gdpr/ |
| GDPR | Art. 17(1) | Right to erasure | Delete a user's data without undue delay on request when a ground applies, for example it is no longer needed or consent was withdrawn. | https://gdpr-info.eu/art-17-gdpr/ |
| GDPR | Art. 17(2) | Right to erasure: data made public | If the data was made public, take reasonable steps to tell other controllers to erase links and copies. | https://gdpr-info.eu/art-17-gdpr/ |
| GDPR | Art. 18(1) | Right to restriction | Be able to freeze (restrict) processing of a user's data while accuracy or an objection is disputed, or for legal claims. | https://gdpr-info.eu/art-18-gdpr/ |
| GDPR | Art. 20(1),(2) | Right to data portability | Export data the user provided, where processing rests on consent or contract, in a structured, machine-readable format, and send it directly to another controller where feasible. | https://gdpr-info.eu/art-20-gdpr/ |
| GDPR | Art. 21(2),(3) | Right to object: direct marketing | Users can object to direct marketing at any time, and marketing processing must then stop. | https://gdpr-info.eu/art-21-gdpr/ |
| GDPR | Art. 21(4) | Right to object: notice | Present the right to object clearly and separately, no later than the first communication. | https://gdpr-info.eu/art-21-gdpr/ |
| GDPR | Art. 22(1) | Automated decision-making | Users have the right not to be subject to solely automated decisions with legal or similarly significant effects. | https://gdpr-info.eu/art-22-gdpr/ |
| GDPR | Art. 22(3) | Automated decision-making: safeguards | Where such decisions are allowed, offer human intervention, a way to express a view, and a way to contest the decision. | https://gdpr-info.eu/art-22-gdpr/ |
| GDPR | Art. 25(2) | Data protection by design and by default | By default, process only the data each purpose needs, and don't expose personal data to an unlimited audience without the user acting. | https://gdpr-info.eu/art-25-gdpr/ |
| GDPR | Art. 28(2) | Processor: sub-processors | A processor may not use a sub-processor without the controller's written authorisation. | https://gdpr-info.eu/art-28-gdpr/ |
| GDPR | Art. 28(3)(a)-(h) | Processor contract (DPA) | Each processor needs a contract covering: instructions only, confidentiality, Art. 32 security, sub-processor terms, help with rights requests, help with Arts. 32-36, delete or return data at the end, and audits. | https://gdpr-info.eu/art-28-gdpr/ |
| GDPR | Art. 30(1) | Records of processing activities | Keep a record of controller contacts, purposes, data and subject categories, recipients, transfers, erasure time limits and security measures. | https://gdpr-info.eu/art-30-gdpr/ |
| GDPR | Art. 30(5) | Records: small-organisation exemption | Organisations under 250 people are exempt unless the processing is risky, not occasional, or involves Art. 9/10 data. | https://gdpr-info.eu/art-30-gdpr/ |
| GDPR | Art. 32(1)(a)-(d) | Security of processing | Use appropriate measures: pseudonymisation/encryption, ongoing confidentiality, integrity and availability, timely restore after an incident, and regular testing. | https://gdpr-info.eu/art-32-gdpr/ |
| GDPR | Art. 33(1) | Breach: notify the authority | Notify the supervisory authority within 72 hours of becoming aware of a breach, unless it is unlikely to risk users, and give reasons if late. | https://gdpr-info.eu/art-33-gdpr/ |
| GDPR | Art. 33(2) | Breach: processor duty | A processor must notify the controller of a breach without undue delay. | https://gdpr-info.eu/art-33-gdpr/ |
| GDPR | Art. 33(3) | Breach: notice contents | The notice describes the nature of the breach, a DPO or contact point, likely consequences, and measures taken. | https://gdpr-info.eu/art-33-gdpr/ |
| GDPR | Art. 33(5) | Breach: documentation | Keep a record of every breach: facts, effects and remedial action. | https://gdpr-info.eu/art-33-gdpr/ |
| GDPR | Art. 34(1),(3) | Breach: tell the users | Tell affected users without undue delay when a breach is high-risk. Exceptions: data was encrypted, the risk has been neutralised, or a public notice is used where direct notice would be disproportionate. | https://gdpr-info.eu/art-34-gdpr/ |
| GDPR | Art. 35(1) | DPIA | Do a data protection impact assessment before high-risk processing, especially with new technologies. | https://gdpr-info.eu/art-35-gdpr/ |
| GDPR | Art. 35(3)(a)-(c) | DPIA: mandatory cases | A DPIA is required for systematic profiling with significant effects, large-scale special-category or criminal data, and large-scale monitoring of public areas. | https://gdpr-info.eu/art-35-gdpr/ |
| GDPR | Art. 35(7) | DPIA: contents | A DPIA describes the processing, its necessity and proportionality, the risks to users, and the mitigating measures. | https://gdpr-info.eu/art-35-gdpr/ |
| GDPR | Art. 44 | Transfers: general principle | Transfer personal data outside the EU (including onward transfers) only under Chapter V conditions. | https://gdpr-info.eu/art-44-gdpr/ |
| GDPR | Art. 45(1) | Transfers: adequacy | Transfers to a country with a Commission adequacy decision need no further authorisation. | https://gdpr-info.eu/art-45-gdpr/ |
| GDPR | Art. 46(1),(2)(a)-(f) | Transfers: appropriate safeguards | Without adequacy, use safeguards such as Commission standard clauses (2)(c), binding corporate rules (2)(b), codes or certifications, plus enforceable rights for users. | https://gdpr-info.eu/art-46-gdpr/ |

## 2. CCPA/CPRA: Cal. Civ. Code Title 1.81.5, and CPPA regulations (11 CCR)

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| CCPA | Civ. Code 1798.100(a)(3) | General duties: notice at collection | At or before collection, disclose how long each category of personal information is kept, or the criteria used. | https://cppa.ca.gov/regulations/pdf/cppa_act.pdf |
| CCPA | Civ. Code 1798.105(a) | Right to delete | Consumers can request deletion of personal information the business collected from them. | https://cppa.ca.gov/regulations/pdf/cppa_act.pdf |
| CCPA | Civ. Code 1798.106(a) | Right to correct | Consumers can request correction of inaccurate personal information. | https://cppa.ca.gov/regulations/pdf/cppa_act.pdf |
| CCPA | Civ. Code 1798.110(a)(5) | Right to know / access | Consumers can request the specific pieces of personal information collected about them, along with the categories and sources. | https://cppa.ca.gov/regulations/pdf/cppa_act.pdf |
| CCPA | Civ. Code 1798.120(a) | Right to opt out of sale/sharing | Consumers can direct a business not to sell or share their personal information. | https://cppa.ca.gov/regulations/pdf/cppa_act.pdf |
| CCPA | Civ. Code 1798.120(c) | Minors: opt-in | With actual knowledge, don't sell or share data of consumers under 16 without opt-in: from the consumer if aged 13-15, from a parent if under 13. | https://cppa.ca.gov/regulations/pdf/cppa_act.pdf |
| CCPA | Civ. Code 1798.121(a) | Right to limit sensitive PI | Consumers can limit the use of sensitive personal information to the purposes the statute allows. | https://cppa.ca.gov/regulations/pdf/cppa_act.pdf |
| CCPA | Civ. Code 1798.125(a)(1) | Non-discrimination | Don't deny service, change price or quality, or otherwise penalise consumers for using their rights, except as (a)(2) and (b) allow. | https://cppa.ca.gov/regulations/pdf/cppa_act.pdf |
| CCPA | Civ. Code 1798.130(a)(2)(A) | Response timeline | Respond to a verifiable consumer request within 45 days. One 45-day extension is allowed, with notice during the first 45 days. | https://cppa.ca.gov/regulations/pdf/cppa_act.pdf |
| CCPA | Civ. Code 1798.135(a)(1) | "Do Not Sell or Share" link | If the business sells or shares PI, put a clear "Do Not Sell or Share My Personal Information" link on the homepage. | https://cppa.ca.gov/regulations/pdf/cppa_act.pdf |
| CCPA | Civ. Code 1798.135(a)(2) | "Limit the Use" link | If the business uses sensitive PI beyond permitted purposes, provide a "Limit the Use of My Sensitive Personal Information" link. | https://cppa.ca.gov/regulations/pdf/cppa_act.pdf |
| CCPA | Civ. Code 1798.135(b)(1),(b)(3) | Opt-out preference signal | A business may instead honour opt-out preference signals as a valid opt-out and skip the links. It may choose either route. | https://cppa.ca.gov/regulations/pdf/cppa_act.pdf |
| CCPA-REGS | 11 CCR 7025(b),(b)(1) | Opt-out preference signals | Treat a qualifying opt-out preference signal, in a commonly used format, as a valid request to opt out of sale/sharing. | https://www.cppa.ca.gov/regulations/pdf/cppa_regs.pdf |
| CCPA-REGS | 11 CCR 7025 (GPC by name) | Opt-out preference signals | **UNVERIFIED**: the fetched text did not name "Global Privacy Control". Cite 7025(b) for the duty, not the GPC name. | https://www.cppa.ca.gov/regulations/pdf/cppa_regs.pdf |
| CCPA-REGS | 11 CCR 7013 | Notice of right to opt out and the "Do Not Sell or Share" link | Title verified from the table of contents. Body not read: **UNVERIFIED**. | https://www.cppa.ca.gov/regulations/pdf/cppa_regs.pdf |
| CCPA-REGS | 11 CCR 7026 | Requests to opt out of sale/sharing | Title verified from the table of contents. Body not read: **UNVERIFIED**. | https://www.cppa.ca.gov/regulations/pdf/cppa_regs.pdf |
| CCPA-REGS | 11 CCR 7027 | Requests to limit use of sensitive PI | Title verified from the table of contents. Body not read: **UNVERIFIED**. | https://www.cppa.ca.gov/regulations/pdf/cppa_regs.pdf |

## 3. CalOPPA: Cal. Bus. & Prof. Code 22575 (SECONDARY: Justia; leginfo not reachable)

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| CALOPPA | B&P 22575(a) | Privacy policy must be posted | An operator of a commercial site or online service that collects PII from California residents must conspicuously post a privacy policy. Violation occurs 30 days after notice. | https://law.justia.com/codes/california/code-bpc/division-8/chapter-22/section-22575/ |
| CALOPPA | B&P 22575(b)(1) | Policy contents | List the PII categories collected and the categories of third parties it is shared with. | same |
| CALOPPA | B&P 22575(b)(2) | Policy contents | Describe any process for users to review and request changes to their PII. | same |
| CALOPPA | B&P 22575(b)(3) | Policy contents | Describe how users are told of material policy changes. | same |
| CALOPPA | B&P 22575(b)(4) | Policy contents | State the policy's effective date. | same |
| CALOPPA | B&P 22575(b)(5),(b)(7) | Do Not Track disclosure | Disclose how the site responds to browser Do Not Track signals, or link to a description of the opt-out program used. | same |
| CALOPPA | B&P 22575(b)(6) | Third-party tracking | Disclose whether third parties may collect PII about users' activity across sites over time. | same |

## 4. Apple App Store Review Guidelines, and App Privacy Details

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| APPLE-ARG | 1.2 | User-Generated Content | UGC/social apps must have a filter for objectionable content, a report mechanism with timely responses, the ability to block abusive users, and published contact info. | https://developer.apple.com/app-store/review/guidelines/ |
| APPLE-ARG | 1.3 | Kids Category | No links out, purchases or distractions unless behind a parental gate. No PII or device info sent to third parties. No third-party analytics or ads. | https://developer.apple.com/app-store/review/guidelines/ |
| APPLE-ARG | 2.3 | Accurate Metadata | All metadata, including privacy information, must accurately reflect the app and stay current. | https://developer.apple.com/app-store/review/guidelines/ |
| APPLE-ARG | 3.1.1 | In-App Purchase | Unlocking features or digital content (subscriptions, currencies, premium content) must use Apple in-app purchase, not license keys, QR codes, crypto and the like. | https://developer.apple.com/app-store/review/guidelines/ |
| APPLE-ARG | 4.2 / 4.2.2 | Minimum Functionality | The app must offer more than a repackaged website, and must not be mainly marketing, web clippings, aggregated content or links. | https://developer.apple.com/app-store/review/guidelines/ |
| APPLE-ARG | 4.8 | Login Services | If a third-party/social login sets up the primary account, also offer an equivalent login option that limits data to name and email, lets the user hide their email, and doesn't track for ads without consent. (Sign in with Apple qualifies, but the guideline doesn't name it as mandatory.) | https://developer.apple.com/app-store/review/guidelines/ |
| APPLE-ARG | 5.1.1(i) | Privacy Policies | Link the privacy policy in App Store Connect and inside the app. It must cover data collected and uses, equal protection by third parties, retention/deletion, and how to revoke consent or request deletion. | https://developer.apple.com/app-store/review/guidelines/ |
| APPLE-ARG | 5.1.1(ii) | Permission | Get consent to collect user or usage data (even anonymous data), don't gate paid features on it, and provide an easy way to withdraw consent. | https://developer.apple.com/app-store/review/guidelines/ |
| APPLE-ARG | 5.1.1(v) | Account Sign-In | Don't force login without significant account features. If the app supports account creation, it must offer account deletion within the app. | https://developer.apple.com/app-store/review/guidelines/ |
| APPLE-ARG | 5.1.2(i) | Data Use and Sharing | Disclose sharing with third parties, including third-party AI, and get explicit permission. Tracking requires the App Tracking Transparency prompt. | https://developer.apple.com/app-store/review/guidelines/ |
| APPLE-ARG | 5.1.4 | Kids (privacy) | Apps for minors, or that collect minors' personal info, need a privacy policy and must follow children's privacy laws. A parental gate is not the same as parental consent. | https://developer.apple.com/app-store/review/guidelines/ |
| APPLE-ARG | 5.1.5 | Location Services | Use location only when directly relevant. Notify and get consent before collecting it, and explain the purpose in the app. | https://developer.apple.com/app-store/review/guidelines/ |
| APPLE-ARG | 5.6 | Developer Code of Conduct | Don't force users to share unnecessary data or use manipulative or tricky purchase practices. | https://developer.apple.com/app-store/review/guidelines/ |
| APPLE-PRIV | App Privacy Details (intro) | Privacy nutrition label: required | Privacy practices, including third-party SDKs, must be declared in App Store Connect to submit new apps and updates. | https://developer.apple.com/app-store/app-privacy-details/ |
| APPLE-PRIV | Data collection / Data use | Privacy nutrition label: data types and purposes | Declare every data type you or partners collect (unless all optional-disclosure criteria are met), mapped to purposes: third-party ads, developer marketing, analytics, personalization, app functionality, other. | https://developer.apple.com/app-store/app-privacy-details/ |
| APPLE-PRIV | Data linked to the user / Tracking | Privacy nutrition label: linkage and tracking | For each data type, declare whether it is linked to the user's identity and whether it is used for tracking. Keep answers current. | https://developer.apple.com/app-store/app-privacy-details/ |

## 5. Google Play policies (Play Console Help)

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| GPLAY | Account deletion requirements (answer 13327111) | In-app path | If users can create an account in the app, provide an in-app path to delete the account and its data. | https://support.google.com/googleplay/android-developer/answer/13327111?hl=en |
| GPLAY | Account deletion requirements (answer 13327111) | Web link | Also provide a web page where users can request account and data deletion without reinstalling the app, and enter its URL in the Data safety form. | https://support.google.com/googleplay/android-developer/answer/13327111?hl=en |
| GPLAY | Account deletion requirements (answer 13327111) | Data scope | Delete all user data declared as collected in Data safety. Data may be kept only for legitimate reasons such as security, fraud or regulation. | https://support.google.com/googleplay/android-developer/answer/13327111?hl=en |
| GPLAY | User Data policy: Account Deletion Requirement (answer 10144311) | Deactivation is not deletion | Temporary deactivation, disabling or freezing does not count as account deletion. | https://support.google.com/googleplay/android-developer/answer/10144311?hl=en |
| GPLAY | User Data policy: Privacy Policy (answer 10144311) | Privacy policy | Post a privacy policy link in the Play Console field and inside the app. | https://support.google.com/googleplay/android-developer/answer/10144311?hl=en |
| GPLAY | User Data policy: Prominent Disclosure & Consent (answer 10144311) | Prominent disclosure | Show in-app disclosure (not only in the policy or terms) and get affirmative consent before collecting the data. Navigating away doesn't count as consent. | https://support.google.com/googleplay/android-developer/answer/10144311?hl=en |
| GPLAY | Data safety section (answer 10787469) | Data safety form | Every published app must complete the form, even if it collects no data. Declare collection, sharing, encryption in transit and deletion requests, including data handled by third-party SDKs. | https://support.google.com/googleplay/android-developer/answer/10787469?hl=en |
| GPLAY | User Generated Content (answer 9876937) | UGC requirements | Require acceptance of terms before posting UGC, define objectionable content, provide in-app reporting and blocking of UGC and users, and run ongoing moderation suited to the content. | https://support.google.com/googleplay/android-developer/answer/9876937?hl=en |
| GPLAY | Payments policy, Section 2 (answer 9858738) | Play Billing | In-app purchases of digital goods/services must use Google Play's billing system, unless Section 3, 8 or 9 applies. | https://support.google.com/googleplay/android-developer/answer/9858738?hl=en |
| GPLAY | Payments policy, Section 3.1 (answer 9858738) | Physical goods exception | Don't use Play Billing for physical goods or physical services. | https://support.google.com/googleplay/android-developer/answer/9858738?hl=en |
| GPLAY | Target API level requirements (answer 11926878) | New apps and updates | From Aug 31, 2026, new apps and updates must target Android 16 (API 36) or higher. Wear OS and Automotive need API 35. TV and XR need API 34. | https://support.google.com/googleplay/android-developer/answer/11926878?hl=en |
| GPLAY | Target API level requirements (answer 11926878) | Existing apps | Existing apps must target API 35+ by Aug 31, 2026 to stay available to new users on newer Android. Extension available to Nov 1, 2026. | https://support.google.com/googleplay/android-developer/answer/11926878?hl=en |
| GPLAY | Families Policies (answer 9893335) | Target audience and law | Declare the target audience before publishing. If it includes children, comply with COPPA, GDPR and other laws, including through SDKs. | https://support.google.com/googleplay/android-developer/answer/9893335?hl=en |
| GPLAY | Families Policies: Data practices (answer 9893335) | Identifiers | Apps that solely target children must not transmit AAID, IMEI and similar identifiers. Mixed-audience apps must not send them from children or users of unknown age. | https://support.google.com/googleplay/android-developer/answer/9893335?hl=en |
| GPLAY | Families Policies: Ads and SDKs (answer 9893335) | Ads to children | Use only Families Self-Certified Ads SDKs, with no interest-based ads or remarketing for children or users of unknown age. Use a neutral age screen in mixed-audience apps. | https://support.google.com/googleplay/android-developer/answer/9893335?hl=en |

## 6. Email: CAN-SPAM, Gmail and Yahoo sender rules, RFC 8058

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| CANSPAM | Act Sec. 5(a)(1) (15 U.S.C. 7704(a)(1)) | No false or misleading transmission info | From, To, Reply-To and routing information must be accurate and identify the sender. This applies to transactional mail too. | https://www.ftc.gov/sites/default/files/documents/cases/2007/11/canspam.pdf |
| CANSPAM | Act Sec. 5(a)(2) (15 U.S.C. 7704(a)(2)) | No deceptive subject headings | The subject line must reflect the content. | https://www.ftc.gov/sites/default/files/documents/cases/2007/11/canspam.pdf |
| CANSPAM | Act Sec. 5(a)(3) (15 U.S.C. 7704(a)(3)) | Opt-out mechanism | Commercial email must include a working return email or web opt-out that keeps working for at least 30 days after sending. | https://www.ftc.gov/sites/default/files/documents/cases/2007/11/canspam.pdf |
| CANSPAM | Act Sec. 5(a)(4) (15 U.S.C. 7704(a)(4)) | Honour opt-out | Stop commercial email to an opted-out recipient within 10 business days. | https://www.ftc.gov/sites/default/files/documents/cases/2007/11/canspam.pdf |
| CANSPAM | Act Sec. 5(a)(5) (15 U.S.C. 7704(a)(5)) | Identifier, opt-out notice, physical address | Commercial email must identify itself as an ad, explain how to opt out, and include a valid physical postal address (street, registered PO box or private mailbox). | https://www.ftc.gov/sites/default/files/documents/cases/2007/11/canspam.pdf |
| CANSPAM | 16 CFR 316.5 | No fee or extra steps to opt out | Opting out can't require a fee, information beyond email address and preferences, or steps beyond a reply email or a single web page visit. | https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-316/section-316.5 |
| CANSPAM | FTC compliance guide (item 8) | Monitor vendors | Both the company promoted and the sending vendor can be liable, so an email provider doesn't remove responsibility. | https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business |
| GMAIL-SENDER | Email sender guidelines: all senders | Authentication and hygiene | Use SPF or DKIM, valid forward and reverse DNS (PTR), TLS and RFC 5322 format. Keep the Postmaster spam rate below 0.3% (aim for under 0.1%). | https://support.google.com/mail/answer/81126?hl=en |
| GMAIL-SENDER | Email sender guidelines: 5,000+/day senders | Bulk sender rules | Use SPF and DKIM, DMARC (p=none allowed), From-domain alignment with SPF or DKIM, and one-click unsubscribe plus a visible body unsubscribe link for marketing and subscribed mail. | https://support.google.com/mail/answer/81126?hl=en |
| GMAIL-SENDER | Sender guidelines FAQ | Bulk definition and timing | A bulk sender sends about 5,000+ messages a day to personal Gmail, and the status is permanent once reached. Transactional mail is exempt from one-click unsubscribe. Google recommends honouring unsubscribes within 48 hours. | https://support.google.com/mail/answer/14229414?hl=en |
| YAHOO-SENDER | Best practices: all senders | Baseline | Use SPF or DKIM, keep the spam rate below 0.3%, have valid forward and reverse DNS, and comply with RFC 5321/5322. | https://senders.yahooinc.com/best-practices |
| YAHOO-SENDER | Best practices: bulk senders | Bulk rules | Use SPF and DKIM, a DMARC policy of at least p=none that passes, and From alignment. Support a List-Unsubscribe one-click header (RFC 8058 POST recommended) and honour unsubscribes within 2 days. | https://senders.yahooinc.com/best-practices |
| RFC8058 | §3.1 | One-click unsubscribe: senders | List-Unsubscribe must include one HTTPS URI. List-Unsubscribe-Post must be exactly "List-Unsubscribe=One-Click". A valid DKIM signature must cover both headers. | https://datatracker.ietf.org/doc/html/rfc8058 |
| RFC8058 | §3.1 | One-click endpoint behaviour | The unsubscribe POST must work without cookies or auth context, and the endpoint must not answer with an HTTPS redirect. | https://datatracker.ietf.org/doc/html/rfc8058 |

## 7. COPPA: 16 CFR Part 312 (amended 90 FR 16977, effective June 23, 2025, compliance date April 22, 2026)

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| COPPA | 16 CFR 312.2 | Definitions: child | A child is anyone under 13. | https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-312 |
| COPPA | 16 CFR 312.4 | Notice | Make reasonable efforts to give parents direct notice, and post a prominent, clearly labelled online notice link on the home page and wherever child data is collected. | https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-312 |
| COPPA | 16 CFR 312.4(d)(2) | Notice: retention | The online notice must include the operator's data retention policy. | https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-312 |
| COPPA | 16 CFR 312.5(a)(1) | Verifiable parental consent | Get verifiable parental consent before collecting, using or disclosing a child's personal information. | https://www.law.cornell.edu/cfr/text/16/312.5 (SECONDARY; eCFR section page failed) |
| COPPA | 16 CFR 312.5(a)(2) | Separate consent for disclosure | Let parents consent to collection without consenting to third-party disclosure, and get separate consent for disclosure unless it is integral to the service. | https://www.law.cornell.edu/cfr/text/16/312.5 (SECONDARY) |
| COPPA | 16 CFR 312.5(c)(1)-(9) | Consent exceptions | Narrow exceptions, for example contact info collected only to seek consent, a one-time response, safety, or a persistent identifier used only for internal operations ((c)(7)). | https://www.law.cornell.edu/cfr/text/16/312.5 (SECONDARY) |
| COPPA | 16 CFR 312.6 | Parental review | Parents can review what was collected from their child and can refuse further use or collection at any time. | https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-312 |
| COPPA | 16 CFR 312.7 | No conditioning | Don't require a child to give more personal info than an activity reasonably needs. | https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-312 |
| COPPA | 16 CFR 312.8(b) | Written information security program | Keep a written security program with a named coordinator, annual risk assessment, testing and monitoring, and annual review. | https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-312 |
| COPPA | 16 CFR 312.10 | Retention and deletion | Keep child data only as long as reasonably necessary, under a written retention policy that states purposes, business need and a deletion timeframe. | https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-312 |
| COPPA | Final rule DATES | Effective and compliance dates | The amended rule took effect June 23, 2025. Compliance is required by April 22, 2026, except 312.11(d)(1), (d)(4) and (g). | https://www.federalregister.gov/documents/2025/04/22/2025-05904/childrens-online-privacy-protection-rule |

## 8. Accessibility law

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| ADA-T2 | 28 CFR 35.200 (2024 final rule) | Web and mobile accessibility: scope | Applies to state and local governments, including content and mobile apps that contractors or vendors provide for them. Private-sector apps are only in scope when built for a public entity. | https://www.ada.gov/resources/2024-03-08-web-rule/ |
| ADA-T2 | 28 CFR 35.200 (2024 final rule) | Technical standard | Web content and mobile apps must conform to WCAG 2.1 Level AA, with limited exceptions (archived content, old documents, third-party posts, individual password-protected documents, old social posts). | https://www.ada.gov/resources/2024-03-08-web-rule/ |
| ADA-T2 | 28 CFR 35.200(b)(1), as amended by 2026 IFR | Compliance date: large entities | Entities with population 50,000+ must comply by April 26, 2027 (moved from April 24, 2026 by an IFR effective April 20, 2026). | https://www.ada.gov/assets/pdfs/2026-ifr.pdf |
| ADA-T2 | 28 CFR 35.200(b)(2), as amended by 2026 IFR | Compliance date: small entities | Entities under 50,000 and special districts must comply by April 26, 2028 (moved from April 26, 2027). WCAG 2.1 AA is unchanged. | https://www.ada.gov/assets/pdfs/2026-ifr.pdf |
| EAA | Directive (EU) 2019/882 Art. 2(2) | Scope: services | Covers listed services provided to consumers after 28 June 2025, including e-commerce, consumer banking, e-books, electronic communications and passenger transport elements. | https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX%3A32019L0882 |
| EAA | Art. 3(23) | Microenterprise definition | A microenterprise has fewer than 10 staff and turnover or balance sheet of EUR 2M or less. | https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX%3A32019L0882 |
| EAA | Art. 4(3) | Accessibility requirements for services | Covered services must meet the accessibility requirements in Annex I Section IV. | https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX%3A32019L0882 |
| EAA | Art. 4(5) | Microenterprise exemption | Microenterprises providing services are exempt. | https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX%3A32019L0882 |
| EAA | Art. 13(2) | Service information | Publish Annex V information on how the service meets the accessibility requirements, in written and oral format. Recital 81 points to the general terms and conditions. | https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX%3A32019L0882 |
| EAA | Art. 31(2), Art. 32(1) | Application date / transitional period | **UNVERIFIED**: the page was cut before these articles. The 28 June 2025 date is verified in Art. 2. The 2030 transitional date was not seen. | https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX%3A32019L0882 |
| EN301549 | ETSI EN 301 549 V3.2.1 (2021-03), clauses 9, 10, 11, 12 | Harmonised ICT accessibility standard | Clause 9 covers web, 10 non-web documents, 11 software (incl. mobile apps), 12 documentation and support. The standard reflects WCAG 2.1. | https://www.etsi.org/deliver/etsi_en/301500_301599/301549/03.02.01_60/en_301549v030201p.pdf |
| EN301549 | clause 9.6 "WCAG conformance requirements" | WCAG 2.1 AA mapping | **UNVERIFIED** in body text (only the table of contents was read). Clause 9.5 holds the AAA criteria, so 9.1-9.4 hold A/AA. A V4.1.1 exists on etsi.org but its harmonised status was not checked. | https://www.etsi.org/deliver/etsi_en/301500_301599/301549/03.02.01_60/en_301549v030201p.pdf |

## 9. Cookies: ePrivacy Directive 2002/58/EC

| source_id | section | title | concrete requirement | url |
|---|---|---|---|---|
| EPRIVACY | Art. 5(3) (as amended by 2009/136/EC) | Storing or reading on the user's device | Setting or reading cookies or similar storage needs consent, unless strictly necessary for transmission or for a service the user explicitly requested. The exemption wording was quoted in EDPB Guidelines 2/2023. | https://www.edpb.europa.eu/system/files/2024-10/edpb_guidelines_202302_technical_scope_art_53_eprivacydirective_v2_en_0.pdf |
| EPRIVACY | Art. 5(3) (original 2002 text) | Original wording | The 2002 text required clear and comprehensive information and a right to refuse. It was replaced by consent in 2009. The exact amended consent wording was not read on eur-lex (rate-limited): **UNVERIFIED verbatim**. | https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32002L0058 |

---

## 10. Companion rules this research supports ("if the plan has X, it needs Y")

| if the plan has | it needs | cite |
|---|---|---|
| any personal-data entity | a retention period slot, and a lawful-basis slot per purpose | GDPR Art. 5(1)(e), Art. 6(1); CCPA 1798.100(a)(3) |
| account sign-up | account deletion: in-app (iOS and Android), plus a web deletion request page (Android); deactivation doesn't count | APPLE-ARG 5.1.1(v); GPLAY 13327111; GPLAY 10144311 |
| account sign-up (EU or CA users) | a data export (access/portability) action, a correct-profile action, and request tracking with a deadline (GDPR 1 month, CCPA 45 days) | GDPR Arts. 12(3), 15, 16, 20; CCPA 1798.110, 1798.106, 1798.130(a)(2)(A) |
| consent-based processing or marketing opt-in | a consent record entity (who, when, what version) and a withdraw-consent action as easy as giving it | GDPR Art. 7(1),(3); APPLE-ARG 5.1.1(ii) |
| third-party/social login (iOS) | an equivalent privacy-preserving login option (e.g. Sign in with Apple) | APPLE-ARG 4.8 |
| sale of digital goods or subscriptions in a mobile app | Apple IAP / Google Play Billing integration | APPLE-ARG 3.1.1; GPLAY Payments §2 |
| user-generated content | report content, block user, a filter/moderation queue, published contact, and terms accepted before posting | APPLE-ARG 1.2; GPLAY 9876937 |
| marketing email | unsubscribe link plus RFC 8058 one-click headers, a physical address in the footer, an opt-out honoured within 10 business days (2 days for Yahoo bulk), and SPF/DKIM/DMARC on the sending domain | CANSPAM 5(a)(3)-(5); 16 CFR 316.5; GMAIL-SENDER; YAHOO-SENDER; RFC8058 §3.1 |
| any outbound email | SPF or DKIM, PTR, TLS, and accurate headers | GMAIL-SENDER (all senders); CANSPAM 5(a)(1) |
| non-essential cookies, analytics or ad pixels (EU users) | a cookie consent banner before setting them | EPRIVACY Art. 5(3) |
| ad/analytics sharing that counts as sale or sharing (CA) | a "Do Not Sell or Share" link or honouring opt-out preference signals | CCPA 1798.120, 1798.135(a)(1),(b); 11 CCR 7025(b) |
| any web app collecting PII from Californians | a posted privacy policy with an effective date and a Do Not Track disclosure | CALOPPA 22575(a),(b) |
| a mobile app | privacy policy links in-app and in the store, an App Privacy label, and a Data safety form (incl. SDK data) | APPLE-ARG 5.1.1(i); APPLE-PRIV; GPLAY 10144311; GPLAY 10787469 |
| an Android app | target SDK ≥ API 36 for new apps and updates from Aug 31, 2026 | GPLAY 11926878 |
| users under 13 (US) or a child audience | verifiable parental consent flow, separate consent for third-party disclosure, parent review/delete, written retention and security policies; on stores, the Kids/Families rules (no third-party ads or analytics, no AAID) | COPPA 312.5(a), 312.6, 312.8(b), 312.10; APPLE-ARG 1.3, 5.1.4; GPLAY 9893335 |
| EU users with consent as the basis and minors possible | an age gate (16, or a member-state age ≥13) and a parental consent path | GDPR Art. 8(1),(2) |
| health, biometric or other special-category data | an explicit consent slot or other Art. 9(2) basis, and a DPIA when at large scale | GDPR Art. 9(1),(2)(a), Art. 35(3)(b) |
| AI/automated decisions with significant effects on users | a human review / contest action and disclosure in the notice | GDPR Art. 22(3), Art. 13(2)(f) |
| data sent to a third-party AI provider (iOS) | disclosure and explicit permission | APPLE-ARG 5.1.2(i) |
| any processor (hosting, email provider, analytics) | a DPA per vendor and a sub-processor list | GDPR Art. 28(2),(3) |
| non-EU hosting or vendors for EU data | a transfer mechanism (adequacy or SCCs) | GDPR Arts. 44, 45, 46(2)(c) |
| any personal data | a breach response runbook: notify the authority within 72h, notify users if high risk, keep a breach log | GDPR Arts. 33(1),(3),(5), 34 |
| location data (iOS) | a purpose string and consent before collection | APPLE-ARG 5.1.5 |
| consumer e-commerce/banking/e-book service in the EU (not a microenterprise) | an accessibility requirements slot (Annex I §IV) and a published accessibility statement | EAA Art. 2(2), 4(3), 4(5), 13(2) |
| product built for a US state or local government | WCAG 2.1 AA for web and app, by the 2027/2028 dates | ADA-T2 28 CFR 35.200 |
