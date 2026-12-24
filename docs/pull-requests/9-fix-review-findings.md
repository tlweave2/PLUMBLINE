Fixes the findings Copilot raised on PRs 23 and 25 after they were merged. All six held on `main`. Every new test failed before its fix and passes after.

## Before and after

**1. Agent token on the wrong project**
- Before: a token made for one project showed on any other project's Build view and Settings for two minutes.
- After: the cookie is sent only to that project's pages and names the project, and a page shows the token only if it's its own. The cookie is cleared as soon as the token has been shown.
- A page can't clear a cookie while it renders, so the site's script calls the new `POST /api/projects/[id]/token-shown`. With scripts off, the cookie runs out after two minutes, as before.

**2. GitHub link overwritten**
- Before: signing in with a second GitHub account could replace the linked one through a matching email, or switch you to another account while signed in.
- After: both are refused with a message, and no second account is made. First-time links and repeat sign-ins work as before.

**3. Empty repo**
- Before: a 409 for a repo's branches stopped the plan from being saved.
- After: 409 counts as no branches. GitHub probably answers `[]` here, so this is insurance.

**4. Older plan pull request**
- Before: merging an older plan pull request locked the newer plan, which wasn't in git.
- After: only the newest one locks, and only if the plan hasn't been changed since. Merging an older one is recorded, and the project page says so (DEC-98).

**5. docs/DEPLOY.md**
- Before: it said to deploy `claude/overnight-build` until PR 3.
- After: it says `main` everywhere.

**6. docs/USING.md and /help**
- Before: neither said what happens when you pick an empty repo.
- After: both say an empty repo gets the plan straight away as its first commits, and a repo with commits gets one pull request that locks the plan when merged. It's "commits" because GitHub needs two for an empty repo.

## Changed test

The Build view test in `walk.spec.mjs` saw a token in Settings and expected it again on the Build view. It now makes a new token on the Build view first. What it checks is unchanged.

## Not fixed here

The invite link (`plm_invite`) and Coolify webhook address (`plm_coolify_hook`) use the same kind of cookie as finding 1, so they can also show on another project's Settings for a short time.

## Checks

| Command | Result |
|---|---|
| `npm test` | core 156, mcp 35, server 168, planner 55 pass, 1 skipped; 0 fail |
| `npm run build:web` | passes |
| `npm run e2e` | 134 checks pass, on PGlite and Postgres |
| `npm run e2e:browser` | 29 of 29 pass |
| `npm run plan -- --check` | the plan and the code agree |

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01PuVFkWvJovEkjgEGaBoxM6
