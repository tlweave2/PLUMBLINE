## Round 0
- C5: Does tests/flow.test.ts drive the real pages in a browser, or call the server code in-process? -> Real browser (Playwright)
- C6: How do tests get a fresh Postgres database while the suite has no network access? -> Local Postgres server
- C8: Does a team have a name? -> Required name
- C10: Which email provider sends sign-in and invite emails? -> Resend
- C15: How long does a sign-in link and a session last? -> 15 min link, 30 day session
- C16: Does opening the emailed link sign the person in at once, or show a button to press? -> Confirm button
- C18: How does an invited person join a team? -> Join on sign-in
- C19: Can members other than the team's creator invite people? -> Creator only
- C23: Is the Markdown body rendered, and how is unsafe HTML handled? -> Render, no raw HTML
- C24: What are the limits on a note's title and body, and are empty values allowed? -> Title 200, body 100,000, body may be empty
- C25: Are sign-in emails and invites rate limited? -> Limit emails
- C26: What happens when two members edit the same note at once, or a note is deleted while someone edits it? -> Version check
- C28: What do signed-out visitors and non-members see, and where are they sent? -> Not found for non-members

## Round 1
- C19: Does the test network guard allow Unix socket connections (DEC-06 says yes, DEC-05 says no)? -> Allow Unix sockets
- C33: Does `npm run db:migrate` read a .env file, or must DATABASE_URL already be set in the shell? -> Load .env if present
- C40: What exact command does the `db:migrate` script use to run scripts/migrate.ts on Node 22 (Q21 d)? -> tsx
- C64: Do invite resends (which update a row instead of creating one) count toward the 20 invites per team per 60 minutes limit? -> Count resends too
- C73: For a note id that does not exist, does updateNote return "deleted" or "not_found", and what do getNote and deleteNote return? -> Missing note on save shows 'deleted'
- C85: Is the `next` path carried through the emailed sign-in link, given DEC-16 redirects to /teams (Q21 h)? -> Carry next in the link

