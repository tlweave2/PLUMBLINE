# Repo step: onplan makes the repo and saves the plan in it

**Merge after `overnight/flow-3-catalog`.** This branch is stacked on it.

## Needs Tim

1. GitHub, Settings, Developer settings, GitHub Apps, onplan, **Permissions & events**. Add, each with read and write:
   - **Secrets** (repository permission)
   - **Repository creation**
   - **GitHub App installation repository access** (account permission)
2. GitHub, Settings, Applications, Installed GitHub Apps, onplan: accept the new permissions.
3. Sign in to onplan with GitHub again, so your sign-in carries them.
4. The `GITHUB_APP_*` variables in Coolify (PR 1) must be set, or this step says the App is not set up.

Without 1 to 3 nothing breaks: the page says what GitHub refused and shows the manual way.

## Before

- A finished plan could only be locked if a repo was already linked on another page.
- Merging the plan's pull request never locked the plan. The App opens it, GitHub calls the App a bot, and onplan ignored bots.
- Someone with an email account couldn't connect GitHub to it unless the two emails matched; they got a second account.

## After

- After the plan is done the page asks **Where should the code live?** One button makes a private repo and names it exactly. Nothing is made before it's pressed.
- A new empty repo gets the plan as its first commits, with no pull request, and the plan is locked.
- An existing repo gets one pull request, as before, with **Merge the plan PR on GitHub**. Merging it locks the plan.
- If the App isn't on the repo, one step says so and the page moves on when you come back.
- onplan stores the agent token as the repo's `ONPLAN_TOKEN` secret when it may. Otherwise it shows that as one step by hand.
- If GitHub refuses to make the repo, its message is shown, with a link to make it on GitHub.
- Signing in with GitHub while logged in adds GitHub to your account.

## How

- `packages/server/src/newrepo.ts`: make the repo, give the App access, store the secret. `firstCommit` in `github.ts` refuses any repo that has a branch.
- `apps/web/app/p/[id]/repo.tsx`: the step. DEC-96.
- New dependency: `libsodium-wrappers` (ISC), the library GitHub's docs use to encrypt secrets.

## Changes to know about

- **Two commits, not one.** GitHub's Git data API refuses empty repos (409), so the first file goes in through the contents API and a second commit adds the rest.
- **The first lock makes a new agent token.** Only a hash is stored, so an existing token can't be put in the secret. This happens only when onplan may write secrets, and the new one is shown once.
- **The manifest gets only `secrets`.** GitHub's docs list no manifest key for the other two, so they're ticked by hand.
- **An empty repo you already had** also gets first commits instead of a pull request: there is nothing to open one against.
- **One expected value changed:** `deploy-safety.test.ts` lists the manifest's permissions and now includes `secrets`.
- **Not tried against real GitHub**, only mocks written from its docs. Try one throwaway repo first.

## Checks

| Command | Result |
|---|---|
| `npm test` | core 158, mcp 35, server 164, planner 55 pass, 1 skipped; 0 fail |
| `npm run build:web` | passes |
| `npm run e2e` | 131 checks pass, on PGlite and Postgres |
| `npm run e2e:browser` | 25 of 25 pass |
| `npm run plan -- --check` | the plan and the code agree |

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01PuVFkWvJovEkjgEGaBoxM6
