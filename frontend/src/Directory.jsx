import React, { useState } from "react";
import {
  FileText,
  Calendar,
  ChevronRight,
  Plus,
  CloudUpload,
  Search,
  Brain,
  ArrowRight,
} from "lucide-react";
import { Avatar, Task, Empty, ErrorBox, Loading, Sources } from "./ui";
import { api, time, shortDay } from "./lib";

export const delivery = {
  saved: "In Hindsight",
  pending: "Sync pending",
  local: "Workspace only",
  forgotten: "Excluded",
  none: "Scheduled",
};
export function MeetingList({ ctx, rows }) {
  return rows.map((m) => (
    <button
      key={m.id}
      className="listRow"
      onClick={() => ctx.select(m.id, m.notes ? "Notes" : "Brief")}
    >
      {m.notes ? <FileText /> : <Calendar />}
      <span className="grow">
        <strong>{m.title}</strong>
        <small>
          {shortDay(m.starts)}, {m.starts.slice(0, 4)} · {time(m.starts)} ·{" "}
          {ctx.data.contacts.find((c) => c.id === m.contact_id)?.name}
        </small>
      </span>
      <span className={"status " + m.delivery}>{delivery[m.delivery]}</span>
      <ChevronRight size={16} />
    </button>
  ));
}
function Filter({ ctx }) {
  return (
    <select
      aria-label="Filter by contact"
      value={ctx.scope}
      onChange={(e) => ctx.setScope(e.target.value)}
    >
      <option value="all">All contacts</option>
      {ctx.data.contacts.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name} · {c.company || c.role}
        </option>
      ))}
    </select>
  );
}
export function Contacts({ ctx }) {
  const [search, setSearch] = useState("");
  const people = ctx.data.contacts.filter((c) =>
    (c.name + " " + c.company + " " + c.role)
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <div className="page">
      <div className="headRow">
        <h1>Contacts</h1>
        <button className="btn primary" onClick={() => ctx.open("person")}>
          <Plus size={17} />
          New contact
        </button>
      </div>
      <label className="search">
        <Search size={18} />
        <input
          placeholder="Find a name or company"
          aria-label="Search contacts"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      {people.length ? (
        people.map((c) => {
          const total = ctx.data.meetings.filter(
            (m) => m.contact_id === c.id && m.notes,
          ).length;
          return (
            <button
              className="listRow"
              key={c.id}
              onClick={() => ctx.open("contact", c)}
            >
              <Avatar name={c.name} />
              <span className="grow">
                <strong>{c.name}</strong>
                <small>{[c.role, c.company].filter(Boolean).join(" · ")}</small>
              </span>
              <span className="status">
                {total} past meeting{total === 1 ? "" : "s"}
              </span>
              <ChevronRight size={18} />
            </button>
          );
        })
      ) : (
        <Empty text="No matching contacts." />
      )}
    </div>
  );
}
export function FollowUps({ ctx }) {
  const [filter, setFilter] = useState("Open");
  const rows = ctx.data.tasks.filter(
    (t) =>
      (ctx.scope === "all" || t.contact_id === ctx.scope) &&
      (filter === "All" ||
        (filter === "Open" && t.status === "pending") ||
        (filter === "Overdue" &&
          t.due &&
          t.due < ctx.data.today &&
          t.status === "pending") ||
        filter.toLowerCase() === t.status),
  );
  return (
    <div className="page">
      <div className="headRow">
        <h1>Follow-ups</h1>
        <Filter ctx={ctx} />
      </div>
      <div className="tabs filterTabs">
        {["Open", "Overdue", "Completed", "Cancelled", "All"].map((f) => (
          <button
            aria-pressed={filter === f}
            key={f}
            onClick={() => setFilter(f)}
          >
            {f}
          </button>
        ))}
      </div>
      {rows.length ? (
        rows.map((t) => <Task ctx={ctx} key={t.id} t={t} full />)
      ) : (
        <Empty text="No follow-ups in this view." />
      )}
    </div>
  );
}
export function History({ ctx, rows, all = false }) {
  const meetings = (
    all
      ? ctx.data.meetings.filter(
          (m) => ctx.scope === "all" || m.contact_id === ctx.scope,
        )
      : rows
  )
    .slice()
    .reverse();
  if (all)
    return (
      <div className="page">
        <div className="headRow">
          <h1>All meetings</h1>
          <Filter ctx={ctx} />
        </div>
        <MeetingList rows={meetings} ctx={ctx} />
        {!meetings.length && <Empty text="No meetings scheduled." />}
      </div>
    );
  return (
    <div className="sectionTop">
      <div className="headRow">
        <h2>Earlier meetings with {ctx.person.name}</h2>
        <button className="btn" onClick={() => ctx.open("memory", ctx.person)}>
          <Brain size={18} />
          Inspect memory
        </button>
      </div>
      <MemorySync person={ctx.person} ctx={ctx} />
      {meetings.length ? (
        <MeetingList ctx={ctx} rows={meetings} />
      ) : (
        <Empty text="Add an earlier meeting and confirm its notes to start a history." />
      )}
    </div>
  );
}
export function MemorySync({ ctx, person }) {
  const [status, setStatus] = useState({}),
    [confirm, setConfirm] = useState(false);
  const count = ctx.data.meetings.filter(
    (m) =>
      m.contact_id === person.id && ["pending", "local"].includes(m.delivery),
  ).length;
  async function sync() {
    setStatus({ busy: true });
    try {
      const r = await api("contacts/" + person.id + "/memory/sync", {});
      await ctx.load();
      setStatus({ success: r.saved });
      setConfirm(false);
    } catch (e) {
      setStatus({ error: e.message });
    }
  }
  if (!count && !status.success) return null;
  return (
    <div className="syncLine">
      {status.error && <ErrorBox message={status.error} />}
      {status.success > 0 && <p>{status.success} synced to Hindsight.</p>}
      {count > 0 &&
        (status.busy ? (
          <Loading>Retaining approved notes…</Loading>
        ) : (
          <>
            <p>
              {count} approved meeting{count === 1 ? "" : "s"} for {person.name}{" "}
              saved in this workspace.
              {!ctx.health.hindsight
                ? " Configure Hindsight to sync."
                : !ctx.live
                  ? " Switch to connected mode in Settings to sync."
                  : !ctx.memory
                    ? " Enable memory to sync."
                    : ""}
            </p>
            {ctx.memory &&
              ctx.live &&
              ctx.health.hindsight &&
              (confirm ? (
                <>
                  <p>
                    Send up to ten summaries, decisions, preferences and
                    promises to this contact’s Hindsight bank?
                  </p>
                  <div className="actions">
                    <button className="btn" onClick={() => setConfirm(false)}>
                      Cancel
                    </button>
                    <button className="btn primary" onClick={sync}>
                      Confirm sync
                    </button>
                  </div>
                </>
              ) : (
                <button className="link" onClick={() => setConfirm(true)}>
                  <CloudUpload size={16} />
                  Sync notes
                </button>
              ))}
          </>
        ))}
    </div>
  );
}
export function Inspector({ ctx, person }) {
  const [q, setQ] = useState("What decisions changed and why?");
  const [state, setState] = useState({});
  async function ask(reflect) {
    setState({ busy: true });
    try {
      const r = await api("contacts/" + person.id + "/memory/recall", {
        question: q,
        reflect,
      });
      setState({ ...r, reflect });
    } catch (e) {
      setState({ error: e.message });
    }
  }
  return (
    <div className="stack">
      <MemorySync ctx={ctx} person={person} />
      {ctx.live && ctx.memory ? (
        <>
          <label>
            Ask Hindsight about {person.name}
            <input
              maxLength={500}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setState({});
              }}
              disabled={state.busy}
            />
          </label>
          <div className="actions">
            <button
              disabled={state.busy || q.trim().length < 3}
              className="btn primary"
              onClick={() => ask(false)}
            >
              Recall <ArrowRight size={16} />
            </button>
            <button
              disabled={state.busy || q.trim().length < 3}
              className="btn"
              onClick={() => ask(true)}
            >
              Reflect
            </button>
          </div>
          {state.busy && <Loading>Checking Hindsight…</Loading>}
          {state.error && <ErrorBox message={state.error} />}
          {state.reflect && (
            <>
              <h3>Advisory reflection</h3>
              <p>
                {state.answer ||
                  "No fully sourced reflection. Review the original notes."}
              </p>
              <small>
                Answers describe historical notes. Check Follow-ups for current
                completion status.
              </small>
            </>
          )}
          {state.sources && (
            <>
              <h3>Verified sources · {state.sources.length}</h3>
              <Sources ctx={ctx} rows={state.sources} />
            </>
          )}
        </>
      ) : (
        <p>Enable memory and connected mode to query Hindsight.</p>
      )}
      <h3>Memory records</h3>
      <MeetingList
        ctx={ctx}
        rows={ctx.data.meetings
          .filter((m) => m.contact_id === person.id && m.notes)
          .reverse()}
      />
    </div>
  );
}
