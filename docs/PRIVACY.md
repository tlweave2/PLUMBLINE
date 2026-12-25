# What onplan sees (plain words)

**AI:** onplan runs no AI of its own unless the operator turns it on with `PLAN_WITH_SERVER_AI=true` and an Anthropic key. It is off by default, and off on https://onplan.dev as of 2026-12-24. While it is off, onplan sends nothing to an AI company. You plan with your own AI: the prompts it gets from onplan hold your idea, your answers, the plan so far and, if you start from a repo, some of its files. What that AI company does with them is between you and them.

**If the operator turns onplan's own AI on:** planning sends the same content, and any pictures you add, to the Anthropic API and to a second model company if one is set up. When a pull request is checked or merged, your plan and the pull request's title, description and changed lines (capped at about 24,000 characters, with lockfiles, images and docs left out) go to the Anthropic API.

**GitHub App permissions,** only on the repos you install it on:

| Permission | Access | What it's for |
| --- | --- | --- |
| Contents, Workflows | write | Save the plan and its check workflow |
| Pull requests | write | Open plan and fix pull requests, and comment |
| Checks | read | See whether the plan check and the milestone checks passed |
| Secrets | write | Update the `ONPLAN_TOKEN` secret in repos set up before 2026-12-24; new ones don't get it |
| Metadata | read | The repo's name and default branch |

onplan writes to a default branch once, for the first commits of an empty repo. Everything else is a pull request. Creating a repo for you uses your own GitHub sign-in.

**What onplan stores:**

- Your account: email, password (only as a hash), and if you sign in with GitHub, your GitHub name and an encrypted sign-in token.
- Your plan: the idea, your answers and pictures, each prompt with its accepted answer, the plan files and `BUILD.md`. If you start from a repo, that includes the files read from it for planning.
- What agents report: log entries (summary, milestone, file names, author label), questions, claims and check results, with the end of the output when a check fails.
- Pull requests: number, title, the check's verdict and reason, and your thumbs rating. Not the diff.
- Usage counts: when something happened (a plan was read, a check ran), with the project's id.

Don't put secrets in the plan or in a check's output.

**Tokens:** agent tokens and connector sign-ins are stored only as hashes. The team page link is unguessable but not secret from anyone you give it to; share it only with people who should see your plan.

**Leaving:** the owner can delete a project in its Settings, which removes everything stored about it. Uninstall the GitHub App on GitHub, and disconnect the connector in your AI. There is no button to delete an account yet; ask whoever runs the site.
