# Verification and demo playbook

## Reproduce the offline checks

From a new checkout use Python 3.12 and Node.js 22.12 or later. Install Chrome for the browser suite. On Windows replace `.venv/bin/python` with `.venv\Scripts\python.exe` and use `npm.cmd` in PowerShell.

```sh
python launch.py --setup
.venv/bin/python -m pip install -r backend/requirements-dev.txt
.venv/bin/python -m ruff check backend launch.py
.venv/bin/python -m pytest -q
npm run build --prefix frontend
npm test --prefix frontend
```

If Chrome is unavailable, run `npx playwright install chromium` inside frontend, set `PRELUDE_BROWSER=chromium` for the test process and run `npm test` there. The automated browser suite starts its own server on port 4312 and refuses to reuse an existing one. Keep port 4310 for the interactive demo.

| Check | Observed locally |
| --- | --- |
| Backend | 63 tests without Postgres plus one integration test on temporary PostgreSQL 17. The suite includes guest access, isolation, source validation, separate credentials, concurrent requests, provider failures and cache reuse |
| Frontend | 18 Playwright tests passed with Chrome. They cover the desktop workflows plus the guest comparison, task isolation, reset, mobile reflection and source inspection |
| Viewports | 320, 390, 768, 1024 and 1440 CSS pixels, including note review and horizontal overflow checks |
| Build | Local Vite production build and Ruff checks passed. An extracted source archive installed in a path containing spaces and served the workspace without keys |

The API suite uses an isolated database for every test and disables outgoing provider requests. Provider contract tests use synthetic HTTP responses. Playwright uses a separate temporary database with blank service keys and rejects unexpected requests from the page. Clipboard writes use a test double to leave the computer clipboard alone. Printing produces an in-memory PDF. The test dependencies include Starlette's preferred TestClient transport.

## Hosted checks

Set `PRELUDE_TEST_DATABASE_URL` only to a new disposable PostgreSQL database on loopback. Install the dev dependencies above and rerun pytest. The extra case requires a database without a `prelude` schema. It creates fictional records and leaves them in that test database. It refuses an existing schema and checks initialization, locking, memory comparison, transaction rollback, task completion, forgetting, guest cache isolation and persistence after another initialization. Omit the variable for the usual 63 tests.

The deployment candidate passed a local Vercel production build and a Linux Python 3.12 check of its packaged FastAPI entry point, frontend assets, sign-in challenge and unavailable-database response. A separate Chrome run over local HTTPS with PostgreSQL verified sign-in, comparison, completion, reload, the hosted storage notice and phone layout. This run used rules-based rehearsal. No hosted URL or production credentials were involved.

## Public guest checks

1. Open the [demo](https://prelude-meeting-prep.vercel.app/demo) in a fresh private window. Expect a fictional Northstar review, no password prompt and a Hindsight recall status. Live and cached results carry the retrieval time. A sample label means the connected check has not passed.
2. Open **Compare**. Check that both writers say Groq. Memory off should have zero sources and zero follow-ups. Memory on should have three source meetings and two open promises on a complete retrieval.
3. Select **Inspect recall → Pilot scope review**. Find the original replacement of the 50-store proposal with a 20-store pilot. Return to **Brief** and choose **Why did the pilot change?**. Inspect the cited source about training capacity.
4. Mark the revised terms complete. The count should drop to one and the local outline should change. A second tab should still have two open promises. Choose **Reset demo**. Switch memory off to check the objective-only brief.
5. A signed-out visit to `/workspace` should ask for credentials. The public page should call only `/api/v1/guest/recall` and `/api/v1/guest/reflect`. Confirm the operator's workspace still has its original records.

## Production verification

The following checks describe the original private [release 7091b39](https://github.com/saitejabasika/meetup/commit/7091b39f090b0d6565e6c8f6972dce20d4541d87) with a dedicated Neon database on 19 December 2026. That release required a password at the root. The [private workspace](https://prelude-meeting-prep.vercel.app/workspace?meeting=review) now lives at `/workspace`. After login the database supplied three fictional contacts and nine meetings.

| Connected check | Observed |
| --- | --- |
| Retain | Hindsight acknowledged three approved Mira meetings |
| Compare with Groq | Memory off gave 0 sources and 0 tasks. Memory on returned 3 sources and 2 open tasks |
| Inspect | The pilot scope source showed the original replacement of 50 stores with 20 |
| Reflect | The scope explanation included two supporting meetings |
| Chrome | Desktop and phone widths passed with no console errors. Both original tasks were left open for judging |

The persistent completion and rollback cases used an isolated PostgreSQL workspace. On a new deployment, repeat the [Vercel checks](vercel.md#verify-the-deployment). For screenshots from the connected desktop run see [the retrieved meetings](screenshots/02-evidence.png) and [the next brief](screenshots/06-next-meeting.png).

## Connected replay

These steps use provider quotas. Use fictional or authorized data only. Start with the [README setup](../README.md). On a new installation, sync Mira's examples through History before comparing. Confirming notes changes the local storyline. To rehearse again, use a separate `PRELUDE_DB` and start with `PRELUDE_SEED=1`. Reusing a database preserves the outcome and the contact bank identifiers.

1. Open [Northstar rollout review](http://127.0.0.1:4310/?meeting=review). Confirm the interface says Hindsight and that **Evidence & processing** says live recall. Verify the writer is Groq.
2. Turn memory off. Read the objective. Turn memory on and choose Compare. Keep the same meeting and style on both sides.
3. Return to Brief. Click the later quotation in **What changed**. It replaces the 50-store proposal with a 20-store pilot. Open the three past meetings, select Inspect memory and ask “Why did the Northstar pilot change from 50 stores to 20?” Try Recall, then Reflect.
   - Before completing the promises, open Practice and reveal the decision. Use Review again on the follow-up, finish the round and start another. The follow-up moves to the front. Check that switching to Leo does not carry over Mira's priority.
   - To test calendar entry, open New meeting, choose [the sample invite](../examples/northstar-check-in.ics) and check that 04:30 UTC appears as 10:00 in India. Pick a contact explicitly or cancel the preview to leave the original example unchanged.
4. Mark **Send revised data terms** complete. Check the Follow-ups page if you want to reopen it.
5. Open **Add notes**. Import [the update](../examples/northstar-update.txt). Change the training date to several days after today if necessary. The sample matches the original recording.
6. Analyze, check the supporting quote, confirm the owner and tick **Share the launch checklist** as completed. Click **Confirm & remember**. Inspect the recorded notes or copy a draft recap.
7. Schedule the next review with Mira. Use a later date and the objective “Check pilot readiness and training owners.” Choose Prepare meeting. The new summary should describe two waves of ten stores. The old promises remain historical. The training plan is the single new open task in the recorded example.
8. Switch to Action-first. Reload and check the selected format. If you used other styles recently, inspect the preferred format in Settings.

| Observed during the connected recording | Earlier sources | Open tasks | Agenda writer |
| --- | ---: | ---: | --- |
| Same objective, memory off | 0 | 0 | Groq |
| Same objective, Hindsight on | 3 | 2 | Groq |
| After completing the data terms | 3 | 1 | Groq |
| Next review after confirmation | 4 | 1 | Groq |

Reflection cited two earlier meetings and explained the training capacity limit. The final open task was the training plan. These observations describe one synthetic scenario. They are neither a retrieval benchmark nor a guarantee of identical wording on later runs. The example dates are relative to the first database initialization.

## Check a blank installation

In an isolated copy, configure a new database file with `PRELUDE_SEED=0` and leave both provider keys empty. Create a first meeting using Add new contact. Import [Cedar's notes](../examples/cedar-first-call.md), review the commitment and confirm locally. Choose Schedule next and save a new title. Expect one previous source and one open action. Practice should reveal the north region decision. Reload and confirm the same follow-up meeting opens. This exercises the same path as a first-time operator who has never loaded the example workspace.

## Troubleshooting

- **No matches**. Check the contact, meeting order and delivery labels in History. Sync reviewed records, wait for indexing and regenerate. Verify the account matches the one that retained the notes.
- **Rate limit or incomplete comparison**. Retry later or use Local rehearsal. Present local results as a rehearsal. If one side changes writers, the comparison stops.
- **Sync pending**. Keep the original database and retry through History. A successful local confirmation survives a failed cloud call.
- **Unexpectedly empty follow-ups**. The tracker link in a brief is filtered to that contact. If a prior promise falls outside the retrieved meetings, a separate local count shows how many are open and overdue. Open the tracker to inspect them. The count is hidden with memory off.
- **Port already occupied**. Open the existing Prelude tab, or stop the previous Prelude terminal with Ctrl+C before starting it again.
