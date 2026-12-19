# Prelude

**A meeting prep agent that remembers the promises behind the next call.**

Northstar first proposed 50 stores. Training could support only 20. Mira is waiting for revised data terms, and you promised them two days ago. Open the rollout review to see what changed, inspect the evidence and decide how to start the call.

React and FastAPI share one URL. SQLite stores the desktop workspace. Vercel uses PostgreSQL. Hindsight retrieves prior interactions by contact and Groq can extract reviewable facts and draft the agenda. All examples are fictional.

[Try the public demo](https://prelude-meeting-prep.vercel.app/demo) · [Run locally](#run-locally) · [Deploy to Vercel](docs/vercel.md) · [Demo walkthrough](docs/verification.md) · [Memory design](docs/architecture.md)

## Try it without signing in

1. Open the [Northstar guest review](https://prelude-meeting-prep.vercel.app/demo). Choose **Compare**. Both briefs use the same objective. With memory off, the writer receives no meeting history. With memory on, look for three source meetings and two open follow-ups.
2. Choose **Inspect recall → Pilot scope review** to see the original 20-store decision. Return to **Brief → Why did the pilot change?** for Hindsight Reflect and its supporting meetings.
3. Check off **Send revised data terms**. Watch the agenda change. **Reset demo** restores both promises. Those changes stay in your tab.

Visitors can try the fixed example without an account or API keys. The page labels cached provider results and local outlines. The [private workspace](https://prelude-meeting-prep.vercel.app/workspace) is for the operator. To prepare your own meetings, follow the local instructions below.

![The same rollout review with zero past meetings on the left and three Hindsight sources plus two commitments on the right](docs/screenshots/03-compare.png)

## Deploy to Vercel

Import the **repository root** with the FastAPI preset. Use a dedicated pooled Postgres `DATABASE_URL` and a random `PRELUDE_PASSWORD` of 24–128 printable ASCII characters. Sign in as `prelude`. Add `HINDSIGHT_API_KEY` for connected memory and `GROQ_API_KEY` for AI writing. Follow [the deployment guide](docs/vercel.md) for settings, first sync, troubleshooting and rollback. A hosted workspace is for one trusted operator.

## Run locally

Use Python 3.12 (3.11 minimum), Node.js 22.12+ with npm and a modern browser. First setup downloads dependencies. No database service or sign-in is required.

On Windows, extract the entire folder and double-click **Start Prelude.cmd**. It checks the project environment, registered Python 3.11 or newer, the standard uv-managed Windows x64 Python 3.12 location, then Python on your PATH. From a terminal in the project root on any platform, run the following command with a compatible Python.

```sh
python launch.py
```

Open [Northstar rollout review](http://127.0.0.1:4310/?meeting=review). A separate [guest rehearsal](http://127.0.0.1:4310/demo) works offline with sample notes. See [guest setup](docs/vercel.md#publish-the-fictional-guest-example) to connect it. Stop the server with Ctrl+C. Use `python launch.py --no-open` to skip opening a tab, or `python launch.py --setup` to reinstall and rebuild after dependency changes.

### Connect Hindsight for the live demo

1. Copy `.env.example` to `.env` beside this file. Leave the example unchanged.
2. Enter **your own** keys in the copy. Use [Hindsight Cloud](https://ui.hindsight.ai/) for `HINDSIGHT_API_KEY` and [Groq Console](https://console.groq.com/keys) for `GROQ_API_KEY`. Keep the supplied service URL and model unless your provider requires a different configuration.
3. Restart the server. Under **Settings** check that the keys are configured and choose **Connected · Hindsight**. The status describes configuration. The evidence in a brief verifies an actual retrieval.
4. On the Northstar brief or its **History** tab choose **Sync notes → Confirm sync**. This sends Mira's three reviewed examples to her own Hindsight bank. Repeat per contact as needed. If indexing takes a moment, select **Regenerate**.
5. Choose **Compare**. Expect the left brief to have zero sources and tasks. On a fresh synced example the right brief should show the three past meetings and two open commitments. Inspect recall, click a source and check its exact wording. Model phrasing and number of matches can vary.

**Without keys** the app starts in Local rehearsal. It uses approved local history and a rules-based outline. Connected mode requires Hindsight. A Groq key adds extraction and agenda generation. **Memory off** still allows an agenda from the current meeting when connected. Select Local rehearsal in Settings to avoid cloud processing during normal preparation.

## Use it for a meeting

- Create a contact and schedule a meeting. Dates and times are local. To log an earlier conversation, use its original date.
- In **New meeting**, choose **Import calendar invite (.ics)** or try [the sample invitation](examples/northstar-check-in.ics). Review the local time and duration, select a contact, and enter the objective. The preview skips recurring, cancelled and all-day events. It reads up to 50 events from a 120 KB file. No calendar account or calendar write access is required.
- Paste notes or import a UTF-8 `.txt` or `.md` file. Review owners, dates and literal quotes before confirming. Only meetings dated today or earlier can be confirmed.
- Select earlier promises that are complete. Confirm locally or explicitly retain the approved facts in Hindsight. Open **Draft recap** to edit and copy a follow-up without sending email.
- Schedule the next meeting. Its brief can surface the changed scope, an overdue action, a communication preference and supporting records. Use **Copy brief** or **Print / PDF**.
- If an older action falls outside the brief, follow the local tracker link to see outstanding items for that contact. When a connected request fails, retry or choose **Use local rehearsal**. Reconnect through Settings.
- Try **Action-first**, **Detailed** and **Concise**. Prelude opens with the most frequent format among the last five selections. The most recent choice breaks ties. Reset this preference in Settings.
- Open **Practice** before joining. Answer a short question in your head, reveal the record and open its dated source. Choose **Review again** for a weak topic or **Got it** to clear the flag. Practice uses the current brief with no extra provider calls. Flagged topics come first for that contact on this browser.

## Data boundaries

Keep the desktop launcher on `127.0.0.1`. It has no login. Hosted access to `/workspace` uses one password over HTTPS. Anyone with that password can read and change all meeting records and use the configured services. Guests have access only to a fixed Northstar example in its own bank. Keep the database, credentials and cloud accounts private.

The workspace database stores originals. Selecting analysis sends notes to Groq. Hindsight receives the title, contact name, date, summary, approved decisions, questions, preferences and promises. Approved text can itself contain sensitive excerpts. Connected preparation sends meeting details and eligible context to Groq when configured. The memory inspector sends the question to Hindsight. **Forget this memory** requests removal of the retained document and excludes the meeting and its tasks from later briefs. It preserves the original historical record.

The default workspace is `data/prelude.sqlite`. For a separate empty workspace set `PRELUDE_DB=data/private.sqlite` and `PRELUDE_SEED=0` before starting it. A new database generates new bank identifiers. Keep the original database if you need to access its cloud documents later. Never commit .env files, real meeting notes or local databases.

## Developer checks

Run setup once before testing. Browser tests use installed Chrome and a temporary database on port 4312. They run without provider keys. See [the test guide](docs/verification.md) for alternate browser and Unix commands.

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\ruff.exe check backend launch.py
npm.cmd run build --prefix frontend
npm.cmd test --prefix frontend
```

For UI development keep the API running and run `npm run dev --prefix frontend` on port 4311. Rebuild to refresh the combined app on port 4310.

## Project notes

- [Plan, scope and module ownership](docs/plan.md)
- [How Hindsight, Groq and the workspace database interact](docs/architecture.md)
- [Local verification and live walkthrough](docs/verification.md)
- [Implementation log](PROJECT_STATUS.md)
- [Example update for the next meeting](examples/northstar-update.txt)
