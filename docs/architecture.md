# How Prelude uses memory

## Data flow

```text
Browser on loopback or private HTTPS
  Add notes  -> analyze -> Groq extraction or local parser -> editable fields
  Confirm    -> validate evidence -> database transaction -> optional Hindsight retain
  Brief      -> Hindsight recall -> eligible document IDs -> current tasks in the database
             -> Groq agenda or local outline -> brief with source links
  Inspector  -> recall or reflect -> check sources -> advisory answer
  Follow-ups -> task status change -> regenerated brief
```

All HTTP calls from React go to FastAPI on the same origin. Python reads provider configuration from the environment or an ignored desktop .env file. The private workspace sends its records to one trusted operator's browser. Provider credentials stay on the server.

On Vercel, [runtime.py](../backend/runtime.py) selects exact allowed hosts and a workspace password. [postgres.py](../backend/postgres.py) opens short transactions with a transaction-local schema path. The first database operation on each cold instance takes a Postgres advisory lock for idempotent setup. A separate transaction lock serializes memory delivery and removal across workers. The pending record commits before the external call. The desktop version uses one process and a Python lock. See [hosting constraints](vercel.md).

## Public guest flow

- Hosted `/` redirects to `/demo`. The public page loads the interface assets and two same-origin actions. Both reject query parameters and request bodies. The rest of the API, the schema, publishing and the workspace require operator authentication on Vercel.
- [guest.py](../backend/guest.py) recreates the same three Northstar examples in memory using the publication date. It never selects records from the private meeting, contact or task tables. The operator publishes those examples once to a dedicated Hindsight bank using the guest key.
- Recall selects known document IDs. Each title, decision, quote and promise comes from the corresponding fixture. Groq receives two prompts with the same objective. The history-free prompt has zero records and actions. A change in the matched IDs invalidates the displayed model drafts. Incomplete pairs use local outlines on both sides.
- Reflect answers a single question. Every supporting memory must map to one of those examples. The server rejects unsupported sources and hides raw provider errors. Checking off promises changes React state only and rebuilds the outline locally.
- The database stores four guest cache entries for the fixture, recall, reflection and paired agendas. An atomic update reserves each refresh across instances before a provider call. A failed request has a two-minute cooldown. Results are marked live, cached, stale or unavailable. The [operator guide](vercel.md#publish-the-fictional-guest-example) lists expiration times.

## What the services do

**Hindsight** provides the memory across sessions. Each new contact gets a separate opaque bank name. The meeting ID is its stable document ID within that bank. Retention sends the approved summary, decisions, questions, preferences and promises with meeting context and timestamp. A human confirms each new record or a batch of already reviewed records. The provider adapter uses synchronous retention. A local document remains pending until the provider confirms success.

**Groq** is the structured extraction and writing step. The default model is `openai/gpt-oss-120b`. Analyze returns candidate fields and never persists a draft. The server checks the original text for literal supporting quotes on decisions, preferences and promises, both after extraction and on confirmation. This proves the quote exists. The human still has to check its interpretation, the owner, due date, summary and open questions.

**SQLite on desktop or Postgres on Vercel** holds originals, approved fields, document eligibility and current task state. The original promise is historically valid even after someone completes it. Every brief reads the current tasks associated with selected documents and sorts pending tasks by deadline. The inspector reports historical memory. It can mention a promise that has since been completed.

## Retrieval policy

1. Select up to 100 confirmed, earlier records for this contact. Exclude forgotten records. Connected mode additionally requires successful retention.
2. Query Hindsight with the meeting title, attendee and objective. Recall requests world and experience facts. Missing, irrelevant and unrecognized document IDs are discarded. Matching IDs are deduplicated and joined with local records in reverse date order, capped at eight meetings.
3. Recheck eligibility at use. Load current tasks. Groq receives a bounded set of history fields and separate open and closed actions. The latest matched summary, quotes, follow-ups and source list come from approved records. Generated talking points are suggestions.
4. Detect a change only when a newer decision explicitly signals revision and shares a number or two relevant words with an older decision. The UI links both quotations. This heuristic can miss changes or pair unrelated decisions with the same number.
5. For an inspector reflection, withhold the answer when the provider cannot supply a complete eligible set of memory references, or cites directives or mental models. The user can still inspect verified sources.

A hit identifies a document. It does not prove every sentence of a generated agenda. An empty recall gives the writer no historical context. The browser separately compares retrieved task IDs with the local tracker for the contact’s earlier meetings. It links to missing open actions and counts overdue items, even beyond the eight-document limit. This local warning is hidden with memory off and never goes into the model input or the retrieved evidence list.

## Comparison and preferences

The comparison runs two preparations concurrently. Both receive the same contact, title, objective, date, format and writer instructions. One branch skips memory retrieval and supplies no historical context or tasks. If only one writer falls back, comparison fails visibly. Both branches record timing and source counts in the local runs table. No brief is retained as a new memory.

Format learning uses a rolling count over the last five selections, with the most recent vote breaking a tie. The contact's communication preferences come from earlier reviewed notes. Resetting the user's format history leaves these contact records intact.

## Retry, exclusion and failure modes

- Confirming a meeting and closing earlier tasks is one database transaction. A stale or cross-contact completion rolls the transaction back. Confirmed originals cannot be edited in place.
- Before a retention call, the app marks the record pending and records that a remote copy may exist. A timeout preserves the local record. Retry through History with the same document ID. A batch handles at most ten records per click.
- Forget requests deletion of any potential cloud document first. An unavailable provider leaves the item eligible for retry. A successful removal or an already missing cloud document excludes the local meeting from memory and hides associated tasks. The original notes remain in local history. This feature does not promise complete data erasure.
- Provider failure during extraction produces an editable manual draft. An agenda failure can show a labeled rules-based outline. Hindsight errors surface with a retry action. Local rehearsal avoids provider calls when preparing a brief. A hosted rehearsal still uses the hosted database.
- The display name is browser-local. Processing mode lasts for the tab. A new session defaults to connected mode when configured. Memory off controls briefing and sync, while the Groq analysis checkbox controls note analysis independently.

## Practice

`backend/practice.py` derives questions from selected records in the same preparation request. It prefers a documented change or recent decision, the earliest pending task, and a stated meeting preference. Summary-only history gets one context question. Without verified sources the round is empty. The interface reveals the quoted decision or preference, the task's current status and the relevant dated sources.

The participant self-assesses each topic. Browser storage holds only flagged topic names keyed by contact ID. Reopening Practice prioritizes these topics. Choosing Got it clears the corresponding flag. The round does not retain answers, record audio, send feedback to a provider or generate a second agenda.

## API map

All routes use `/api/v1`. The OpenAPI schema is available at `/openapi.json`. The app deliberately serves no third-party documentation scripts.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/guest/publish` | Operator only on Vercel. Retain the fictional examples once |
| POST | `/guest/recall`, `/guest/reflect` | Fixed public review and evidence-based explanation. No visitor inputs |
| GET | `/health`, `/workspace` | Configuration flags, local contacts, meetings, tasks and format |
| POST | `/calendar/preview` | Parse iCalendar text locally, return timed event candidates and a skipped count without saving the file |
| POST | `/contacts`, `/meetings` | Create a person or scheduled meeting |
| GET, PATCH | `/meetings/{id}` | Read details or edit an unconfirmed meeting |
| POST | `/meetings/{id}/analyze`, `/meetings/{id}/confirm` | Draft or persist reviewed notes |
| POST | `/meetings/{id}/brief`, `/meetings/{id}/compare` | Single brief or a paired run |
| PATCH | `/commitments/{id}` | Complete, cancel or reopen a task |
| POST, DELETE | `/preferences` | Record a format choice or reset history |
| GET | `/contacts/{id}/memory` | Local delivery ledger |
| POST | `/contacts/{id}/memory/sync`, `/contacts/{id}/memory/recall` | Sync approved records, query or reflect |
| DELETE | `/contacts/{id}/memory/{meeting_id}` | Forget an eligible memory |

Calendar preview uses the [icalendar parser](https://icalendar.readthedocs.io/en/latest/how-to/usage.html). The selected title, date and duration populate a new meeting. Attendee display names are hints. The preview excludes attendee email fields, URL and description fields. The original file stays out of storage and provider requests. Check any title for sensitive details before preparing a connected brief.

For provider details see the [Hindsight documentation](https://hindsight.vectorize.io/), [open-source implementation](https://github.com/vectorize-io/hindsight) and [Groq structured outputs guide](https://console.groq.com/docs/structured-outputs).
