# Prelude build log

Single-user meeting preparation for recurring reviews. The delivery check is a live, source-backed comparison after a missed commitment, followed by a new brief after completion.

## Public demo and private workspace

The [guest demo](https://prelude-meeting-prep.vercel.app/demo) uses three fixed Northstar records. Visitors can compare briefs, inspect evidence, request one grounded reflection and try changing follow-ups in the current tab. The operator publishes the records once into a separate bank. Guest provider keys are independent of private keys. See [setup and cache behavior](docs/vercel.md#publish-the-fictional-guest-example).

The Vercel build serves React and FastAPI together. A password protects one workspace, Postgres preserves commitments across instances and the desktop launcher still uses SQLite. Local checks passed with a disposable Postgres database. A separate [production check](docs/verification.md#production-verification) verified Hindsight and Groq with synthetic meetings. See [Vercel setup and recovery](docs/vercel.md).

## Desktop milestones

- Foundation. Independent Git repository with SQLite runtime storage and separate provider configuration. No service credentials, personal transcripts or built assets belong in Git.
- Meeting intake. Seeded nine fictional meetings. A live Groq check returned both commitments, owners, exact quotes and due dates from the legal review. UI verification follows integration.
- Hindsight memory. Retained three fictional Northstar reviews with stable source IDs in a new contact bank. Live recall returned all three IDs, including the updated pilot size. Rehearsal mode uses only local records.
- Meeting agent. A live comparison on the same rollout objective returned 0 historical meetings and 0 tasks with memory off, then 3 sources and 2 open commitments with Hindsight. Both sides used Groq. Reflection cited two original meetings explaining the reduced scope.
- Workspace. Checked the brief, original evidence, comparison and note entry at desktop and phone widths. Added a direct sync prompt for fresh workspaces, a separate confirmation before sending custom meeting details, and a meeting link for the demo.
- Verification. All 31 offline backend cases and 9 Chrome flows passed. The tests use temporary databases and blank provider keys. The responsive checks cover 320, 390, 768, 1024 and 1440 pixel viewport widths.
- Handoff. A clean source archive installed in a separate path containing spaces. The Windows launcher served the offline brief and comparison with zero provider keys.
- Connected rehearsal. Groq extracted an update, Hindsight acknowledged retention, and a later brief retrieved four sources. It showed the new training plan and excluded both completed promises from the open list. The recording used an independent synthetic workspace.
- Final polish. Schedule next defaults to tomorrow at the previous meeting time. Added copy and print checks plus mobile contact filtering. The expanded Chrome suite passed all 11 tests alongside 31 backend cases.
- Reliability. The brief flags open local promises outside its retrieval window, links to that contact's tracker and preserves the current meeting on reload. Cloud errors offer an explicit local rehearsal option. The two new cases bring the Chrome suite to 13.
- Connected onboarding. A separate synthetic workspace synced three meetings from the interface. After forgetting one, the brief and inspector returned two sources. A custom meeting required explicit preparation. A missing icon on this path was repaired and a regression test added.
- Calendar import. Eleven parser cases passed, including named time zones and private field exclusion. A phone-sized browser test imported the second of two events and required a contact selection.
- Practice. Dated answers link to the same records as the brief. The live browser check verified contact-specific priority and one preparation call per meeting with no additional request for practice. The full test suite passed 44 backend cases and 16 Chrome flows.
- Startup. The Windows launcher built an extracted archive using the installed Python 3.12 runtime. A separate test starting with no contacts, keys or seed records completed the first-contact workflow, imported notes, scheduled a second meeting and verified practice, comparison and reload without external browser requests.

See [the local setup](README.md), [scope](docs/plan.md), [memory architecture](docs/architecture.md) and [verification procedure](docs/verification.md).
