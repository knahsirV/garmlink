# garmlink

One athlete's endurance training system, in one repo:

| Folder | What it is | Ships as |
|---|---|---|
| `server/` | The Garmlink MCP server (Python 3.12, FastMCP). Garmin data, the coaching tools, and every read and write of the training plan. | Cloud Run, on push to `main` touching `server/**` (`deploy-server.yml`) |
| `web/` | Source of the "Training today" claude.ai artifact (Svelte 5, TypeScript, Vite). Reads and writes only through the Garmlink connector. | A claude.ai artifact, published by Claude from `web/dist/training-today.html`. CI only builds it (`web.yml`) |
| `widget/` | A Home Screen widget for the Scripting iOS app: today's call, drawn like the artifact's Now screen. It signs in to the server as its own OAuth client and calls only `get_today`. A tap opens the artifact | Copied into Scripting by hand (`widget/README.md`) |

Each folder has its own instructions: `server/CLAUDE.md` and `web/README.md`.
Run each folder's commands from inside it.

## How the pieces connect

```
claude.ai chat ─┐
                ├─ Garmlink connector (GitHub OAuth + account-ID allowlist) ─ server/ ─┬─ Garmin Connect
"Training today"┘                                                                     └─ the plan
  artifact (web/)
```

- **The server is the only way to the plan and to Garmin.** The artifact holds
  no credentials; it calls the Garmlink tools its declaration lists, with the
  viewer's own connector sign-in.
- **The plan's tables are read in two places**, `server/src/garmlink/schedule.py`
  and `web/plan-lib/plan.ts`, both binding tables by column name. Change a
  table's columns and both need to change, in the same commit.
- **The plan document** is three markdown parts (`content/plan.md`,
  `reference.md`, `log.md`), read and written only by
  `server/src/garmlink/tools/plan.py`. `PLAN_BACKEND` says where they live:
  `firestore` (the default and live since Dec 16, 2026: the service's own
  database, private, every version kept, past days frozen) or `github` (a repo
  over the Contents API; the old public repo `knahsirV/training-plan` is
  retired). `server/scripts/migrate_plan.py` imports a repo into Firestore.

## Privacy

This repo is public. No real Garmin readings, plan contents that identify the
athlete, or credentials, anywhere in it: `web/scripts/sample.json` and
`web/scripts/sample-plan/` are invented and must stay that way. The server
never logs tool results (`server/CLAUDE.md`, "Logging & privacy").
