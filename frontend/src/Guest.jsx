import React, { useState } from "react";
import {
  ArrowRight,
  Database,
  FileText,
  Lightbulb,
  List,
  Lock,
  MessageCircle,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { api, shortDay, useResult } from "./lib";
import { Change, Compare } from "./Meeting";
import { Avatar, ErrorBox, Heading, Loading, Modal, Sources, Task } from "./ui";
import "./guest.css";

function Provenance({ result, operation = "recall" }) {
  if (result.status === "unavailable")
    return <small>Sample records · Hindsight unavailable</small>;
  const time = new Date(result.retrieved * 1000).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
  return (
    <small className="guestStatus">
      <Database size={15} />
      Hindsight {operation} ·{" "}
      {result.status === "live"
        ? "Live"
        : result.status === "cached"
          ? "Cached"
          : "Last successful result"}{" "}
      at {time}
    </small>
  );
}

function Reflection({ question, ctx }) {
  const [attempt, setAttempt] = useState(0);
  const result = useResult(
    (signal) => api("guest/reflect", undefined, "POST", signal),
    [attempt],
  );
  const answer = result.data;
  return (
    <div className="stack">
      <strong>{question}</strong>
      {result.error ? (
        <ErrorBox
          message={result.error}
          onRetry={() => setAttempt((n) => n + 1)}
        />
      ) : !answer ? (
        <Loading>Checking the original meetings with Hindsight…</Loading>
      ) : (
        <>
          <p className="guestAnswer">{answer.answer}</p>
          <Provenance result={answer} operation="reflection" />
          <div>
            <h3>Supporting meetings</h3>
            <Sources
              ctx={{
                showSource: (id) =>
                  ctx.showRecord(answer.sources.find((s) => s.id === id)),
              }}
              rows={answer.sources}
            />
          </div>
        </>
      )}
    </div>
  );
}

function GuestDialog({ dialog, ctx, data }) {
  const titles = {
    sources: "Source meetings",
    reflect: "Hindsight Reflect",
    record: dialog.record?.title,
  };
  return (
    <Modal title={titles[dialog.type]} close={ctx.close} wide>
      {dialog.type === "reflect" ? (
        <Reflection question={data.question} ctx={ctx} />
      ) : dialog.type === "record" ? (
        <div className="stack">
          <small>
            {shortDay(dialog.record.date)} · {data.meeting.name} · Original
            notes
          </small>
          <p className="guestNotes">{dialog.record.notes}</p>
          <button className="link" onClick={() => ctx.open("sources")}>
            View all sources <ArrowRight size={16} />
          </button>
        </div>
      ) : (
        <div className="stack">
          <Provenance result={data} />
          <p className="explain">
            {data.retrieved
              ? "Each meeting below matched a document ID returned by Hindsight. Select a meeting to read the original notes."
              : "These are the fictional notes for rehearsal. Live retrieval is currently unavailable."}
          </p>
          <div>
            <Sources ctx={ctx} rows={data.sources} />
          </div>
        </div>
      )}
    </Modal>
  );
}

// Only the selected fictional documents feed the on side. Completion stays in
// this React tree, so comparing or resetting never changes another visitor's brief.
function comparison(data, tasks) {
  const first = data.sources[0];
  const pending = tasks.filter((t) => t.status === "pending");
  const drafts = pending.length === tasks.length ? data.drafts : null;
  const writer = drafts ? "Groq" : "Rules-based";
  const decision = data.changes[1]?.quote || first.decisions[0]?.text;
  const points = [
    ...pending.map((t) => t.owner + " — " + t.text),
    decision,
    ...first.questions,
    "Confirm the launch date and owners.",
  ]
    .filter(Boolean)
    .slice(0, 3);
  return {
    off: {
      ...data.off,
      ...drafts?.off,
      mode: "off",
      summary: data.meeting.objective,
      sources: [],
      tasks: [],
      writer,
    },
    on: {
      mode: "on",
      provider: data.retrieved ? "Hindsight" : "Local",
      writer,
      summary: first.summary,
      sources: data.sources,
      tasks: pending,
      points,
      opening: pending.length
        ? "Can we start with the first open item, ‘" + pending[0].text + "’?"
        : "Can we agree on the launch date and next steps?",
      ...drafts?.on,
      recalled: !!data.retrieved,
    },
  };
}

function Review({ data, retry }) {
  const [tab, setTab] = useState("Brief");
  const [memory, setMemory] = useState(true);
  const [completed, setCompleted] = useState([]);
  const [dialog, setDialog] = useState(null);
  const m = data.meeting;
  const tasks = data.tasks.map((t) =>
    completed.includes(t.id) ? { ...t, status: "completed" } : t,
  );
  const pair = comparison(data, tasks);
  const brief = memory ? pair.on : pair.off;
  const ctx = {
    guest: true,
    data: { today: data.day, meetings: data.sources, contacts: [] },
    open: () => setDialog({ type: "sources" }),
    close: () => setDialog(null),
    showSource: (id) =>
      setDialog({
        type: "record",
        record: data.sources.find((s) => s.id === id),
      }),
    showRecord: (record) => setDialog({ type: "record", record }),
    updateTask: (id, status) =>
      setCompleted((prev) =>
        status === "completed"
          ? [...prev, id]
          : prev.filter((item) => item !== id),
      ),
  };
  function reset() {
    setTab("Brief");
    setMemory(true);
    setCompleted([]);
    setDialog(null);
  }
  const preferences = data.sources.flatMap((d) => d.preferences);
  return (
    <div className="app collapsed guest">
      <header className="toolbar">
        <div className="brand">
          <img alt="" src="/mark.svg" />
          Prelude
        </div>
        <span className="guestTag">Guest demo</span>
        <div className="tools">
          <button className="btn" aria-label="Reset demo" onClick={reset}>
            <RotateCcw size={16} />
            <span>Reset demo</span>
          </button>
          <a
            className="btn dark"
            href="/workspace"
            aria-label="Private workspace"
          >
            <Lock size={16} />
            <span>Private workspace</span>
          </a>
        </div>
      </header>
      <main>
        <div className="masthead">
          <img className="paper" alt="" src="/plane.png" />
          <div className="titleLine">
            <h1>{m.title}</h1>
          </div>
          <div className="attendee">
            <Avatar name={m.name} />
            <span>
              <strong>{m.name}</strong> · {m.role}, {m.company}
            </span>
          </div>
          <p className="explain">
            Fictional meeting on {shortDay(data.day)}. Your changes stay in this
            tab.
          </p>
        </div>
        <div className="tabbar">
          <div className="tabs">
            {["Brief", "Compare", "Sources"].map((name) => (
              <button
                key={name}
                aria-pressed={tab === name}
                onClick={() => {
                  setTab(name);
                  if (name !== "Brief") setMemory(true);
                }}
              >
                {name}
                {name === "Sources" && " (" + data.sources.length + ")"}
              </button>
            ))}
          </div>
          <div className="guestControls">
            {memory ? (
              <Provenance result={data} />
            ) : (
              <small>Current objective only</small>
            )}
            <button
              className="switch"
              role="switch"
              aria-label="Use meeting memory"
              aria-checked={memory}
              onClick={() => {
                setMemory((v) => !v);
                setTab("Brief");
              }}
            >
              Memory {memory ? "on" : "off"}
              <i />
            </button>
          </div>
        </div>
        {data.status === "unavailable" && (
          <ErrorBox
            message="Showing the sample notes while Hindsight is unavailable. Retry in two minutes for live recall."
            onRetry={retry}
          />
        )}
        {tab === "Compare" ? (
          <Compare pair={pair} ctx={ctx} />
        ) : tab === "Sources" ? (
          <section className="guestHistory">
            <Heading icon={FileText}>
              {data.retrieved
                ? "Meetings retrieved by Hindsight"
                : "Sample meetings"}
            </Heading>
            <p>Choose a meeting to inspect the original wording.</p>
            <Sources
              ctx={ctx}
              rows={data.sources.map((s) => ({ ...s, match: s.summary }))}
            />
          </section>
        ) : (
          <div className="briefGrid">
            <div className="reading">
              <section>
                <Heading icon={Sparkles}>
                  {memory ? "Where you left off" : "Meeting objective"}
                </Heading>
                <p>{brief.summary}</p>
                <button
                  className="link"
                  onClick={() => {
                    setMemory(true);
                    setTab("Compare");
                  }}
                >
                  Compare with memory {memory ? "off" : "on"}{" "}
                  <ArrowRight size={16} />
                </button>
              </section>
              <section>
                <Heading icon={List}>Talking points</Heading>
                <small className="guestWriter">
                  {brief.writer === "Groq"
                    ? "Groq · " +
                      (data.drafts.status === "live"
                        ? "Generated now"
                        : data.drafts.status === "cached"
                          ? "Cached agenda"
                          : "Last successful agenda")
                    : completed.length
                      ? "Updated locally from your checklist"
                      : "Rules-based outline"}
                </small>
                <ol className="points" aria-live="polite">
                  {brief.points.map((p, i) => (
                    <li key={i}>
                      <b>0{i + 1}</b>
                      <span>{p}</span>
                    </li>
                  ))}
                </ol>
              </section>
              <section>
                <Heading icon={MessageCircle}>Suggested opening</Heading>
                <p className="quote">“{brief.opening}”</p>
              </section>
              {memory && preferences.length > 0 && (
                <section>
                  <Heading icon={Lightbulb}>Meeting style</Heading>
                  <p>{preferences[0].text}</p>
                </section>
              )}
            </div>
            <aside className="insight">
              <section className="boxPanel">
                <div className="heading">
                  <h2>Open follow-ups</h2>
                  <span className="guestCount" aria-live="polite">
                    {brief.tasks.length}
                  </span>
                </div>
                {memory && tasks.length ? (
                  <>
                    <p className="explain">
                      Check off a promise to update the agenda.
                    </p>
                    {tasks.map((t) => (
                      <Task key={t.id} t={t} ctx={ctx} />
                    ))}
                  </>
                ) : (
                  <p className="explain">
                    {memory
                      ? "No open promises in the retrieved meetings."
                      : "Memory is off. Earlier promises are excluded."}
                  </p>
                )}
              </section>
              {memory && (
                <>
                  <Change items={data.changes} ctx={ctx} />
                  {data.retrieved && (
                    <button
                      className="btn primary guestAsk"
                      onClick={() => setDialog({ type: "reflect" })}
                    >
                      <Sparkles size={17} />
                      Why did the pilot change?
                    </button>
                  )}
                  <button className="link" onClick={ctx.open}>
                    Inspect {data.sources.length} source meetings{" "}
                    <ArrowRight size={16} />
                  </button>
                </>
              )}
            </aside>
          </div>
        )}
        <footer className="guestFoot">
          The demo reuses Hindsight recall for five minutes, reflections for
          fifteen minutes and Groq agendas for an hour. Checking a task updates
          the outline locally. Reset the demo to restore the original brief.
        </footer>
      </main>
      {dialog && <GuestDialog dialog={dialog} data={data} ctx={ctx} />}
    </div>
  );
}

export default function Guest() {
  const [attempt, setAttempt] = useState(0);
  const result = useResult(
    (signal) => api("guest/recall", undefined, "POST", signal),
    [attempt],
  );
  const retry = () => setAttempt((n) => n + 1);
  if (result.error)
    return (
      <main>
        <ErrorBox message={result.error} onRetry={retry} />
      </main>
    );
  if (!result.data)
    return <Loading>Preparing the Northstar review with Hindsight…</Loading>;
  return <Review data={result.data} retry={retry} />;
}
