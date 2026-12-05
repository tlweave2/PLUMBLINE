# Pilot kit (M5) and case study (M6)

Everything here is a **draft for the owner to review and send**. Nothing in this folder has been sent, posted or shared. See decision D8 in [BUILD.md](../../BUILD.md).

| File | Use |
| --- | --- |
| [PILOT-KIT.md](PILOT-KIT.md) | What a pilot team gets and does. Send this after they say yes. |
| [outreach-drafts.md](outreach-drafts.md) | Messages to instructors, sponsors, hackathon organizers, and a public post. |
| [interview-script.md](interview-script.md) | The 15-minute weekly check-in. |
| [PRIVACY.md](PRIVACY.md) | Plain-words data notice to give pilots *before* they install. |
| [CASE-STUDY.md](../CASE-STUDY.md) | Template for the end-of-January write-up and resume line. |

## Order of operations for the owner

1. Run Plumbline on your own projects first (Caddie Connect, Eventful): `plumbline-mcp init` in each. Fix every rough edge yourself.
2. Deploy ([DEPLOY.md](../DEPLOY.md)), run `scripts/drift-eval.mjs` with your key, and tune.
3. Resolve BUILD.md **Q1** (do course rules allow AI coding agents on capstone teams?) before pitching any instructor.
4. Have one person who has never seen it follow the README unaided (that is M4's real finish line).
5. Send the outreach drafts you are comfortable with. Track replies in a private note, not in this repo.
6. Each week: pull metrics (`GET /api/metrics?format=md` with your admin token) and hold the 15-minute interviews.
