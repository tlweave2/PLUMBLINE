# Requirements catalog

The hand-written list of everything a plan can need: node types, the slots each one has, companion rules ("a password sign-in needs a password reset"), and cross-link checks a program runs over the plan. Every item cites its source and section, or is marked `practice`. At plan time the AI only fills slots; it never adds or removes them.

- `catalog.md`: readable version. `catalog.yaml`: machine version.
- `validation.md`: what it holds, the tests it passed (22 real open-source apps, rebuild, blind fill, question count, database test) and the known gaps.
- `FORMAT.md`: how to add or change items.
- `db/`: Postgres files, loaded in this order: `schema.sql`, `seed.sql`, `checks.sql`, `checks_more.sql`.
- `source/`: research notes, fragments, fix files, the build tools and every test input and result.

## Pre-picked answers

Every question the catalog asks (228 slots with policy `ask`, or `derive` that falls back to asking) carries a recommended answer in `extra->'recommended'`: a list of `{when, value | draft, reason}`, first matching `when` wins and the last entry is the fallback. `value` is the answer itself; `draft` tells the planner what to draft from the idea or the account (product name, domain, legal name, mailing address). The user only changes what they disagree with. A to-do app with sign-in can be accepted with no changes: 23 pre-picked answers and 7 pre-picked additions, 0 questions left open.

```sql
select id, question, extra->'recommended' from onplan_catalog.slot where default_policy = 'ask' limit 5;
```

## How it gets into the database

On server start, after the app's own migrations, `apps/web/lib/hub.ts` calls `loadCatalogFromEnv` (`packages/server/src/catalog.ts`) in the background:

- It uses `DATABASE_URL` on its own connection and puts everything in a separate schema, `onplan_catalog`. App tables are not touched.
- It records a checksum of the four SQL files in `onplan_catalog_meta`. If the files have not changed it does nothing; if they changed it drops and reloads `onplan_catalog` (about 2 seconds).
- If plans are stored in `onplan_catalog.plan`, it keeps the loaded catalog and logs why, so a new catalog never wipes plans.
- It logs one line, for example `[catalog] loaded 1.1.0-draft (1800 ms)` or `[catalog] up_to_date 1.1.0-draft`. A failure is logged and never stops the app.
- `ONPLAN_CATALOG=off` turns it off. `ONPLAN_CATALOG_DIR` points at another `db` folder. Local PGlite (no `DATABASE_URL`) is skipped; set `DATABASE_URL` to a local Postgres to load it there.

To check it after a deploy, in the Postgres terminal:

```sql
select version, loaded_at from onplan_catalog_meta;
select count(*) from onplan_catalog.slot;        -- 2853 in 1.1.0-draft
```

## Trying it with a plan

Plans go in `onplan_catalog.plan`, `plan_node`, `plan_slot_value` and `plan_link`. The database refuses values and links the catalog does not allow. Then:

```sql
set jit = off;
select * from onplan_catalog.v_xl_all      where plan_id = 1;  -- 34 core checks
select * from onplan_catalog.v_xl_more_all where plan_id = 1;  -- 201 more checks
```

The questions, defaults, inheritance and companion rules run in `source/build/tools/check_plan.py` for now (`python3 -I tools/check_plan.py . good --pg "<psql args>"` from `source/build`). The web planner asks the questions with their pre-picked answers (`readRequirements` in `packages/server/src/catalog.ts`, `packages/planner/src/requirements.ts`); companion rules and cross-link checks are not wired in yet.

## Changing the catalog

From `catalog/source/build` (needs Python 3 and PyYAML):

```sh
python3 -I tools/merge.py .          # merge fragments and fix files, validate; problems go to out/problems.txt
python3 -I tools/make_index.py .
python3 -I tools/gen.py . ../..      # writes catalog.md, catalog.yaml, db/schema.sql, db/seed.sql
cp tools/checks.sql tools/checks_more.sql ../../db/
```

Commit the regenerated files; the next deploy reloads the catalog because the checksum changed.
