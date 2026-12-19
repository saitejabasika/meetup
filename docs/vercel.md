# Run Prelude on Vercel

Prelude serves the React build and FastAPI from one origin. One operator signs in with a workspace password. That operator can read every note, edit commitments and use connected provider quotas. Use synthetic records for a judging demonstration. Never share the workspace password in posts, the repository or a form.

## Before importing

1. Create a dedicated Postgres database. The easiest option is a [pooled Neon URL](https://neon.com/docs/guides/vercel-native-integration) from a new project. With the Vercel integration, use its default `DATABASE_URL` variable. A dedicated [Supabase transaction pooler](https://supabase.com/docs/guides/database/connecting-to-postgres) URI also works with the adapter's prepared statements disabled. Use a role that can create the private `prelude` schema and its tables. Keep that schema outside the Data API.
2. Generate a random password in a password manager and save it there. The built-in login accepts 24–128 printable ASCII characters. Use only [HTTPS for HTTP Basic authentication](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Authentication). Use a private browser window on shared equipment and close all its tabs when finished.
3. For the connected demo use fresh project-specific [Hindsight](https://ui.hindsight.ai/) and [Groq](https://console.groq.com/keys) keys. Keep each value in the server environment. Never prefix a secret with `VITE_`.

## Import and configure

Go to [Vercel New Project](https://vercel.com/new) and import [saitejabasika/meetup](https://github.com/saitejabasika/meetup) using an account with repository access. Use branch `main`, root **./**, the **FastAPI** preset, Node.js 22.x and the repository's build settings. Leave the output directory unset. Do not import just `frontend/`. The [FastAPI runtime](https://vercel.com/docs/frameworks/backend/fastapi) loads `backend.app:app` from the [Python project](../pyproject.toml). [vercel.json](../vercel.json) builds the interface with npm and includes it in the Python function.

Keep [system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables) enabled. Set these in **Production** before deploying. Give previews their own credentials and database or leave them unconfigured.

| Variable | What to enter |
| --- | --- |
| `DATABASE_URL` | Required. A pooled Postgres connection URI with TLS. Confirm the integration uses this exact variable name. |
| `PRELUDE_PASSWORD` | Required. Your random workspace password. The fixed username is `prelude`. |
| `HINDSIGHT_API_KEY` | Required to demonstrate real retain, recall and reflect. |
| `GROQ_API_KEY` | Enables AI extraction and writing. Without this key the app can still recall memories and write a rules-based outline. |
| `PRELUDE_SEED` | Defaults to `1`. Inserts synthetic contacts and meetings only in an empty workspace. Use `0` before first access for a blank workspace. |
| `PRELUDE_TIMEZONE` | Defaults to `Asia/Kolkata`. Use an IANA timezone corresponding to your browser for due dates and confirmation. |
| `PRELUDE_HOST` | Optional extra domain name, such as `meetings.example.org`. Omit the protocol, path, port and wildcard. |
| `HINDSIGHT_URL`, `GROQ_MODEL` | Optional overrides. Defaults are `https://api.hindsight.ai` and `openai/gpt-oss-120b`. |

If you attach storage after the initial import, check the variables and redeploy. There is no separate migration command. The first authenticated database request creates the tables and example bank identifiers. This is a fresh workspace. Desktop SQLite history and Hindsight bank identifiers do not transfer automatically.

## Verify the deployment

1. Open the production URL in a private window. Confirm the browser asks for credentials. Sign in as `prelude`. The app serves one workspace. Do not use the deployment for separate customers.
2. Open `/api/v1/health` in that window. Expect `ok` and `hosted` to be true. Provider flags only tell you that keys are present.
3. Visit `/?meeting=review`. Choose **Settings → Connected · Hindsight**. In **History** use **Sync notes → Confirm sync** for Mira. Regenerate once indexing completes. Seeding alone makes no Hindsight writes.
4. Open **Compare**. Memory off has zero sources. A fresh connected run should retrieve three meetings and two commitments. Open **Inspect recall**, inspect the wording behind the 20-store decision and ask why scope changed.
5. Check off **Send revised data terms**. Reload. Confirm the checklist remains open. Reopen the terms in **Follow-ups → Completed** before a second demonstration. See the [full replay](verification.md#connected-replay) for confirming new notes.

## Troubleshooting and recovery

| Symptom | Check |
| --- | --- |
| Invalid host or origin | Use the project URL in a top-level tab. Verify `VERCEL_URL`, `VERCEL_BRANCH_URL`, `VERCEL_PROJECT_PRODUCTION_URL` or set `PRELUDE_HOST` for your alias. Writes require a matching HTTPS origin. |
| Sign-in fails | Check the username, password length and Production scope. Redeploy after changing environment variables. Close the private browser session to clear cached credentials. |
| 503 response | Read the generic error. Verify database availability, URI encoding, schema creation privileges, password and timezone. Hosted mode never switches to a temporary SQLite file. |
| No evidence | Check connected mode, sync approval, the contact's delivery status and the configured Hindsight account. Retry a pending sync. An empty match stays empty. |
| Previous release needed | Roll back the application in Vercel. Database state and Hindsight records are independent of code rollbacks. Back up the database before schema changes. Keep the original contact bank mappings. |

The desktop option remains available via [the local launcher](../README.md#run-locally) if a network or service is unavailable. It uses its own data.
