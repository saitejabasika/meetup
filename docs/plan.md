# Meeting Prep Agent implementation plan

## Who it serves

A partner lead has minutes to prepare for a recurring review. Their most expensive mistakes are repeating a superseded decision and asking someone else about a deadline the lead missed. Prelude should recover the relevant history, show the exact evidence, and change its next brief when the lead reports an outcome.

## Definition of done

One local browser workspace must complete the entire cycle. A user can log notes, verify the extracted actions, retain an approved record, retrieve earlier decisions, see missed follow-ups, compare two agendas and prepare a later conversation. A new developer must be able to reproduce the workflow with synthetic data. Cloud-backed results and local rehearsal must be distinguishable on screen.

## Milestones

| Priority | Feature | Implementation | Acceptance check |
| --- | --- | --- | --- |
| P0 | Independent workspace | `db.py`, `seed.py` | Three contacts, six past conversations, three upcoming reviews or an empty database by choice |
| P0 | Meeting intake | `intake.py`, `ai.py`, `models.py`, `Notes.jsx` | Import or paste, correct fields, confirm once. A mismatched quote blocks the write |
| P0 | Persistent contact memory | `hindsight.py`, `memory.py` | Retain reviewed facts, recall by contact and resolve document IDs to approved history |
| P0 | Pre-meeting brief | `briefing.py`, `Meeting.jsx` | Prior discussion, owner, overdue date, preferences, opening, talking points and questions appear together |
| P0 | Same meeting comparison | `briefing.compare` | Same objective and writer, with zero history on the left and retrieved sources on the right |
| P0 | Close the loop | `Directory.jsx`, `memory.confirm` | Complete a promise, add a new one and schedule a follow-up. The next brief reflects the update |
| P1 | Explain and control memory | Inspector and source dialogs | Ask why a decision changed, inspect evidence, retry sync and exclude an obsolete memory |
| P1 | Adapt preparation | `db.default_style`, settings | Learn the most frequent of the last five format choices and support reset |
| P1 | Import meeting details | `calendar_import.py`, `Invite.jsx` | Preview an invite locally, select the event and require an explicit contact |
| P1 | Practice before the call | `practice.py`, `Practice.jsx` | Reveal a prior decision, follow-up and preference with source links. Revisit weak topics first |
| P1 | Rehearse and share | Local outline, copy, browser print and editable recap | Run without keys and share a reviewed result manually |
| P1 | Reproducible delivery | `launch.py`, API and Playwright suites | Test from a clean source archive without provider keys or personal data |

The first implementation used separate local branches for foundation, intake, memory, briefing, workspace, verification, handoff, workflow polish and documentation. The source archive carries the files at the final revision. The working copy retains branch history separately.

## What to demonstrate

1. Ask which launch number is current and who missed a promise.
2. Show the same objective with memory off and on. Open the source for the 20-store decision.
3. Ask Hindsight why scope changed. Point to the supporting meetings.
4. Mark both prior tasks complete and confirm a fresh training commitment.
5. Open a later meeting. Confirm the new promise appears and the old ones have left the open list.

## Scope limits

One operator, one primary contact per meeting and text notes in local time. Scheduling supports manual entry and .ics previews. The desktop build uses SQLite. The [Vercel option](vercel.md) adds Postgres, private single-operator access and a public, fixed Northstar example for judges. Each guest can complete and reset demo tasks in that tab. Continuous calendar synchronization, recording, transcription, email delivery, individual accounts and multi-user workspaces are outside this MVP. The rules for style and decision changes are deliberately small enough to explain and test.
