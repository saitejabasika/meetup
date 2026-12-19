import React, { useState } from "react";
import {
  Calendar,
  Clock,
  Copy,
  SquarePen,
  Sparkles,
  Lightbulb,
  List,
  ArrowRight,
  MessageCircle,
  RefreshCw,
  Printer,
  CircleHelp,
  FileText,
  ArrowUpRight,
  GitCompareArrows,
  Pencil,
  Mail,
} from "lucide-react";
import {
  api,
  shortDay,
  nextDay,
  humanDay,
  time,
  styles,
  useResult,
  copy,
  asText,
  deadline,
} from "./lib";
import { History, MemorySync } from "./Directory";
import Practice from "./Practice";
import {
  Avatar,
  Heading,
  Loading,
  ErrorBox,
  Task,
  Sources,
  IconButton,
  Empty,
} from "./ui";

export function Change({ items, ctx }) {
  if (!items.length) return null;
  return (
    <section className="changes">
      <Heading icon={GitCompareArrows}>What changed</Heading>
      {items.map((d, i) => (
        <button key={d.id} onClick={() => ctx.showSource(d.id)}>
          <small>
            {i ? "Updated" : "Earlier"} · {shortDay(d.date)}{" "}
            <ArrowUpRight size={13} />
          </small>
          <span>{d.quote}</span>
        </button>
      ))}
    </section>
  );
}
function Trace({ b, ctx }) {
  return (
    <section className="trace">
      <div className="subhead">Evidence & processing</div>
      <div className="metrics">
        <div>
          Memory <strong>{b.provider}</strong>
        </div>
        <div>
          Agenda <strong>{b.writer}</strong>
        </div>
        <div>
          Prep time <strong>{(b.elapsed_ms / 1000).toFixed(2)}s</strong>
        </div>
      </div>
      {b.provider === "Hindsight" && (
        <p className="explain">
          {b.recalled
            ? "Live recall · Matched by original document ID."
            : "No synced earlier meetings. Sync notes in History."}
        </p>
      )}
      <Sources ctx={ctx} rows={b.sources} />
    </section>
  );
}
function Brief({ ctx, b, retry, history }) {
  const { data, open, go, memory, style } = ctx;
  // The tracker can see earlier obligations beyond the retrieval window.
  // Keep this local count separate from the writer input and source list.
  const earlier = new Set(history.map((row) => row.id));
  const included = new Set(b.tasks.map((t) => t.id));
  const missed = memory
    ? data.tasks.filter(
        (t) =>
          t.status === "pending" &&
          earlier.has(t.meeting_id) &&
          !included.has(t.id),
      )
    : [];
  const late = missed.filter((t) => t.due && t.due < data.today).length;
  const openTracker = () => go("Follow-ups", ctx.person.id);
  return (
    <>
      {b.warning && <ErrorBox message={b.warning} onRetry={retry} />}
      <div className="briefGrid">
        <div className="reading">
          <section>
            <Heading icon={Sparkles}>
              {b.sources.length ? "Where you left off" : "Meeting objective"}
            </Heading>
            <p className="lead">{b.summary}</p>
            {b.sources.length ? (
              <button className="link" onClick={() => open("evidence", b)}>
                {b.sources.length} past meeting
                {b.sources.length !== 1 ? "s" : ""} <ArrowRight size={17} />
              </button>
            ) : (
              <p className="explain">
                {memory
                  ? b.recalled
                    ? "No verified matches for this objective."
                    : "No previous notes available for this meeting."
                  : "Memory is off. This brief uses the current objective only."}
              </p>
            )}
          </section>
          <section>
            <Heading
              icon={List}
              action={
                <select
                  aria-label="Brief style"
                  className="stylePick"
                  value={style}
                  onChange={(e) => ctx.chooseStyle(e.target.value)}
                >
                  {styles.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              }
            >
              Talking points
            </Heading>
            <ol className="points">
              {b.points.map((p, i) => (
                <li key={i}>
                  <b>{String(i + 1).padStart(2, "0")}</b>
                  <span>{p}</span>
                </li>
              ))}
            </ol>
          </section>
          {b.preferences.length > 0 && (
            <section>
              <Heading icon={Lightbulb}>Meeting style</Heading>
              <p>{b.preferences.join(" ")}</p>
            </section>
          )}
          <section>
            <Heading icon={MessageCircle}>Suggested opening</Heading>
            <p className="quote">“{b.opening}”</p>
          </section>
          {!!b.questions.length && (
            <section>
              <Heading icon={CircleHelp}>Questions to ask</Heading>
              <ul className="questions">
                {b.questions.map((q, i) => (
                  <li key={i}>{q}</li>
                ))}
              </ul>
            </section>
          )}
          <div className="actions noPrint">
            <button className="btn" onClick={retry}>
              <RefreshCw size={16} />
              Regenerate
            </button>
            <button className="btn" onClick={() => window.print()}>
              <Printer size={16} />
              Print / PDF
            </button>
          </div>
        </div>
        <aside className="insight">
          <section className="boxPanel">
            <div className="heading">
              <h2>Open follow-ups</h2>
              <IconButton
                label="View all follow-ups"
                onClick={openTracker}
                icon={ArrowUpRight}
              />
            </div>
            {b.tasks.length ? (
              b.tasks.map((t) => <Task key={t.id} ctx={ctx} t={t} />)
            ) : (
              <p className="explain">
                {memory
                  ? "No open promises in the retrieved meetings."
                  : "Follow-ups are excluded with memory off."}
              </p>
            )}
            {missed.length > 0 && (
              <button className="link" onClick={openTracker}>
                {missed.length} more open in the local tracker
                {late ? " · " + late + " overdue" : ""} <ArrowRight size={16} />
              </button>
            )}
          </section>
          <Change items={b.changes} ctx={ctx} />
          <Trace b={b} ctx={ctx} />
        </aside>
      </div>
    </>
  );
}
export function Compare({ pair, ctx, retry }) {
  return (
    <div className="compare">
      <div className="compareTitle">
        <div>
          <h2>Same meeting, different context</h2>
          <p className="explain">
            Same objective, format and writer. Only the second brief can use
            meeting history.
          </p>
        </div>
        {retry && (
          <IconButton
            icon={RefreshCw}
            label="Run comparison again"
            onClick={retry}
          />
        )}
      </div>
      {(pair.off.warning || pair.on.warning) && (
        <ErrorBox
          message={pair.off.warning || pair.on.warning}
          onRetry={retry}
        />
      )}
      <div className="pair">
        {[pair.off, pair.on].map((b) => (
          <section key={b.mode} className={"compareSide " + b.mode}>
            <div className="cap">
              <h2>Memory {b.mode}</h2>
              <small>
                {b.writer}
                {b.elapsed_ms != null &&
                  " · " + (b.elapsed_ms / 1000).toFixed(2) + "s"}
              </small>
            </div>
            <div className="evidenceLine">
              {b.sources.length} {b.sources.length === 1 ? "source" : "sources"}{" "}
              · {b.tasks.length} open{" "}
              {b.tasks.length === 1 ? "follow-up" : "follow-ups"} ·{" "}
              {b.recalled
                ? "Hindsight recall"
                : b.mode === "off"
                  ? "No history"
                  : b.provider === "Local"
                    ? "Local history"
                    : "No synced history"}
            </div>
            <h3>{b.sources.length ? "Previous context" : "Objective"}</h3>
            <p>{b.summary}</p>
            <h3>Opening</h3>
            <p>“{b.opening}”</p>
            <h3>Talking points</h3>
            <ol className="compareList">
              {b.points.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ol>
            {b.tasks.map((t) => (
              <div className="compact" key={t.id}>
                {t.text} · {t.owner} ·{" "}
                <span className="accent">{deadline(t, ctx.data.today)}</span>
              </div>
            ))}
            {b.sources.length > 0 && (
              <button className="link" onClick={() => ctx.open("evidence", b)}>
                {ctx.guest && !b.recalled
                  ? "Inspect sources"
                  : "Inspect recall"}{" "}
                <ArrowRight size={16} />
              </button>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
export default function Meeting({ ctx }) {
  const { m, person, memory, live, open, tab, setTab, data } = ctx;
  const [reload, setReload] = useState(0);
  const [allow, setAllow] = useState(!!m.sample);
  const [cached, setCached] = useState({});
  const finished = !!m.notes;
  const compare = tab === "Compare";
  const body = { style: ctx.style, memory, live };
  const history = data.meetings.filter(
    (x) => x.contact_id === m.contact_id && x.notes && x.starts < m.starts,
  );
  const date = humanDay(m.starts, data.today);
  const blocked = compare && !memory;
  const needed = tab !== "History" && !finished && !blocked;
  const key = [
    m.id,
    ctx.style,
    memory,
    live,
    ctx.revision,
    reload,
    compare,
  ].join("-");
  const result = useResult(
    async (signal) => {
      if (!needed || (!allow && live)) return null;
      if (cached[key]) return cached[key];
      const b = await api(
        "meetings/" + m.id + (compare ? "/compare" : "/brief"),
        body,
        "POST",
        signal,
      );
      if (!signal.aborted) setCached((old) => ({ ...old, [key]: b }));
      return b;
    },
    [key, needed, allow],
  );
  const retry = () => setReload((r) => r + 1);
  const b = compare ? result.data?.on : result.data;
  const initial = time(m.starts),
    end = time(m.starts, m.minutes);
  const start = initial.endsWith(end.slice(-2))
    ? initial.slice(0, -3)
    : initial;
  return (
    <>
      <div className="masthead">
        <img className="paper" alt="" src="/plane.png" />
        <div className="titleLine">
          <h1>{m.title}</h1>
          {!finished && (
            <IconButton
              label="Edit meeting"
              icon={Pencil}
              onClick={() => open("event", m)}
            />
          )}
        </div>
        <div className="meetingTime">
          <Calendar size={21} />
          {date}
          {["Today", "Tomorrow", "Yesterday"].includes(date)
            ? ", " + shortDay(m.starts)
            : ""}
          <i />
          <Clock size={21} />
          {start} – {end}
        </div>
        <button className="attendee" onClick={() => open("contact", person)}>
          <Avatar name={person.name} />
          <span>
            <strong>{person.name}</strong>
            {(person.role || person.company) && (
              <span className="sub">
                {" "}
                · {[person.role, person.company].filter(Boolean).join(", ")}
              </span>
            )}
          </span>
        </button>
      </div>
      <div className="tabbar">
        <div className="tabs">
          {(finished
            ? ["Notes", "History"]
            : ["Brief", "History", "Compare", "Practice"]
          ).map((t) => (
            <button
              key={t}
              aria-pressed={
                tab === t || (finished && tab !== "History" && t === "Notes")
              }
              onClick={() => setTab(t)}
            >
              {t}
              {t === "History" ? " (" + history.length + ")" : ""}
            </button>
          ))}
        </div>
        <div className="actions">
          {!finished && tab !== "History" && (
            <button
              className="btn"
              disabled={!b}
              onClick={() => copy(asText(m, b), ctx.notice)}
            >
              <Copy size={17} />
              Copy brief
            </button>
          )}
          {!finished ? (
            <button
              className="btn primary"
              onClick={() => {
                if (m.starts.slice(0, 10) > data.today) {
                  ctx.notice(
                    "Add notes on the meeting day, or edit the date for an earlier conversation.",
                  );
                } else open("notes", m);
              }}
            >
              <SquarePen size={17} />
              Add notes
            </button>
          ) : (
            <button
              className="btn primary"
              onClick={() =>
                open("event", {
                  contact_id: m.contact_id,
                  starts: nextDay(data.today) + m.starts.slice(10),
                  minutes: m.minutes,
                })
              }
            >
              Schedule next
            </button>
          )}
        </div>
      </div>
      {needed &&
        memory &&
        live &&
        history.some((h) => ["local", "pending"].includes(h.delivery)) && (
          <MemorySync person={person} ctx={ctx} />
        )}
      {tab === "History" ? (
        <History ctx={ctx} rows={history} />
      ) : finished ? (
        <div className="sectionTop">
          <Heading icon={FileText}>Confirmed notes</Heading>
          <p className="original">{m.notes}</p>
          <div className="actions">
            <button className="btn" onClick={() => ctx.showSource(m.id)}>
              Review details
            </button>
            <button className="btn" onClick={() => open("email", m)}>
              <Mail size={16} />
              Draft recap
            </button>
          </div>
        </div>
      ) : blocked ? (
        <Empty text="Turn memory on to compare a fresh brief with and without meeting history." />
      ) : !allow && live ? (
        <Empty
          text={[
            memory
              ? "Use the meeting details to search this contact’s Hindsight history."
              : "History is off.",
            ctx.health.groq
              ? "Groq drafts the agenda from the meeting details and any verified matches."
              : "Prelude will prepare a local outline.",
          ].join(" ")}
          label="Prepare meeting"
          action={() => setAllow(true)}
        />
      ) : result.error ? (
        <>
          <ErrorBox message={result.error} onRetry={retry} />
          {live && (
            <button
              className="btn"
              onClick={() => {
                ctx.changeMode(false);
                ctx.notice(
                  "Local rehearsal selected for this tab. Reconnect in Settings.",
                );
              }}
            >
              Use local rehearsal
            </button>
          )}
        </>
      ) : !result.data ? (
        <Loading>
          {compare
            ? "Comparing two briefs…"
            : memory && live
              ? "Checking earlier meetings and preparing your brief…"
              : "Preparing your brief…"}
        </Loading>
      ) : compare ? (
        <Compare ctx={ctx} pair={result.data} retry={retry} />
      ) : tab === "Practice" ? (
        <Practice key={key} ctx={ctx} b={b} />
      ) : (
        <Brief ctx={ctx} b={b} retry={retry} history={history} />
      )}
    </>
  );
}
