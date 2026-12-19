# Run Prelude on Vercel

Prelude serves the React build and FastAPI from one origin. Share the root URL or `/demo` with judges and developers. The public page shows only a fixed, fictional Northstar review. One operator signs in at `/workspace` and can read every private note, edit commitments and use the private provider accounts. Keep the workspace password out of posts, the repository and submission forms.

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
| `HINDSIGHT_API_KEY` | Enables retain, recall and reflect for the private workspace. |
| `GROQ_API_KEY` | Enables private extraction and writing. |
| `GUEST_HINDSIGHT_API_KEY` | Separate Hindsight Cloud secret for publishing and retrieving the fictional review. |
| `GUEST_GROQ_API_KEY` | Separate Groq secret for the two public agendas. Without it the guest page uses a rules-based outline. |
| `PRELUDE_SEED` | Defaults to `1`. Inserts synthetic contacts and meetings only in an empty workspace. Use `0` before first access for a blank workspace. |
| `PRELUDE_TIMEZONE` | Defaults to `Asia/Kolkata`. Use an IANA timezone corresponding to your browser for due dates and confirmation. |
| `PRELUDE_HOST` | Optional extra domain name, such as `meetings.example.org`. Omit the protocol, path, port and wildcard. |
| `HINDSIGHT_URL`, `GROQ_MODEL` | Optional overrides. Defaults are `https://api.hindsight.ai` and `openai/gpt-oss-120b`. |

Mark keys and the password as sensitive server variables. Redeploy after configuration changes. The first database request creates any missing tables. Desktop SQLite history and Hindsight bank identifiers do not transfer automatically.

## Publish the fictional guest example

The hosted landing page redirects to `/demo`. Until the operator publishes, the page labels its sample notes and makes no provider calls. Publishing retains only three fictional meetings in a new Hindsight bank, independent of the private seed setting and workspace records. The server uses only the two guest keys for this path. The guest Hindsight endpoint is fixed to Hindsight Cloud.

After deployment, replace the example origin below with your own trusted HTTPS origin. Run this once as the operator. Curl prompts for the password. On Windows use `curl.exe`.

```sh
curl --fail --user prelude --request POST --header "Origin: https://your-project.vercel.app" https://your-project.vercel.app/api/v1/guest/publish
```

Expect `retained` to be 3, then 0 on repeat. For desktop testing, set the guest variables in the ignored `.env`, restart and run `curl -X POST http://127.0.0.1:4310/api/v1/guest/publish` on loopback. This also uses provider quota. The local workspace has no password.

Open the site signed out and run [the guest checks](verification.md#public-guest-checks). Check **Why did the pilot change?** once before sharing the link. The server reuses recall for five minutes, reflection for fifteen minutes and the paired Groq agendas for one hour. If a refresh fails, the page marks the prior result or uses an explicit sample or local outline. Unverified reflections stay hidden. Wait two minutes before retrying a failed first call.

For rotation, use new keys in the same provider accounts to retain access to the guest bank. Redeploy, check a fresh retrieval after the cache expires, then revoke the previous keys. Removing both guest keys and redeploying leaves the sample page available without provider calls. The operator's private keys and records are independent.

## Verify the deployment

1. Open the production URL in a private window. Expect the guest review without a sign-in prompt. Visit `/workspace` to see the password prompt and sign in as `prelude`.
2. Open `/api/v1/health` in that window. Expect `ok` and `hosted` to be true. Provider flags only tell you that keys are present.
3. Visit `/workspace?meeting=review`. Choose **Settings → Connected · Hindsight**. In **History** use **Sync notes → Confirm sync** for Mira. Regenerate once indexing completes. Seeding alone makes no Hindsight writes.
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
