/** The plan the mock project uses. */
export const PLAN = `# Todo App

## Goal

A tiny todo app students can host for free, with persistence.

## Design

- **S1** Shows a list of todo items on one screen, stored in SQLite.
- **S2** A restart keeps every saved item.

## Milestones

- [ ] **M1** List UI — owner: unassigned — delivers: S1 — check: \`npm test\` — done when: items render
- [ ] **M2** Persistence — owner: unassigned — delivers: S2 — check: \`npm test\` — done when: items survive a restart

## Decisions

- **D1** (2026-12-05) Use SQLite, no external database.

## Out of scope

- User accounts and login
- Mobile app

## Open questions

## Agent log
`;
