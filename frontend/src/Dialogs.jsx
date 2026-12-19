import React, { useState } from "react";
import { Plus, Trash2, Copy, ArrowRight, RefreshCw } from "lucide-react";
import { api, shortDay, time, copy, deadline } from "./lib";
import { Avatar, Modal, ErrorBox, Sources } from "./ui";
import { Inspector, MeetingList, delivery } from "./Directory";
import Notes from "./Notes";
import Invite from "./Invite";

function Form({ ctx, title, children, submit, label }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function save(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await submit(Object.fromEntries(new FormData(e.currentTarget)));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={title}
      close={() => {
        if (!busy) ctx.close();
      }}
    >
      <form className="stack" onSubmit={save}>
        {children}
        {error && <ErrorBox message={error} />}
        <footer>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={ctx.close}
          >
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? "Saving…" : label}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
function PersonFields() {
  return (
    <>
      <label>
        Full name
        <input name="name" placeholder="Mira Patel" maxLength={80} required />
      </label>
      <div className="fields">
        <label>
          Role
          <input name="role" placeholder="VP of Product" maxLength={80} />
        </label>
        <label>
          Company
          <input name="company" placeholder="Northstar" maxLength={100} />
        </label>
      </div>
    </>
  );
}
function PersonForm({ ctx }) {
  return (
    <Form
      ctx={ctx}
      title="New contact"
      label="Create contact"
      submit={async (body) => {
        await api("contacts", body);
        await ctx.load();
        ctx.close();
        ctx.notice("Contact created.");
      }}
    >
      <PersonFields />
    </Form>
  );
}
function EventForm({ ctx, event = {} }) {
  const [cid, setCid] = useState(
    event.contact_id || ctx.person?.id || ctx.data.contacts[0]?.id || "new",
  );
  const [newId, setNewId] = useState("");
  const editing = !!event.id;
  const [invite, setInvite] = useState(null);
  const details = invite || event;
  const starts = details.starts || ctx.data.today + "T10:00";
  function loadInvite(row) {
    setInvite(row);
    setCid("");
    setNewId("");
  }
  async function save(data) {
    const { name, role, company, date, clock, ...meeting } = data;
    if (!meeting.title.trim()) throw new Error("Enter a meeting title.");
    if (
      invite &&
      ctx.data.meetings.some(
        (m) =>
          m.contact_id === cid &&
          m.starts === date + "T" + clock &&
          m.title === meeting.title.trim(),
      )
    ) {
      throw new Error("This meeting already exists for the selected contact.");
    }
    let contact = cid;
    if (cid === "new") {
      contact = newId || (await api("contacts", { name, role, company })).id;
      setNewId(contact);
    }
    const res = await api(
      "meetings" + (editing ? "/" + event.id : ""),
      {
        ...meeting,
        starts: date + "T" + clock,
        minutes: Number(meeting.minutes),
        contact_id: contact,
      },
      editing ? "PATCH" : "POST",
    );
    await ctx.load();
    ctx.select(res.id);
    ctx.notice(editing ? "Meeting updated." : "Meeting created.");
  }
  return (
    <Form
      ctx={ctx}
      title={editing ? "Edit meeting" : "New meeting"}
      label={editing ? "Save changes" : "Create meeting"}
      submit={save}
    >
      {!editing && <Invite onSelect={loadInvite} />}
      <React.Fragment key={invite ? JSON.stringify(invite) : "manual"}>
        <label>
          Meeting title
          <input
            autoFocus={!invite}
            required
            name="title"
            defaultValue={details.title}
            maxLength={160}
            placeholder="Rollout review"
          />
        </label>
        <label>
          Contact
          <select required value={cid} onChange={(e) => setCid(e.target.value)}>
            {invite && (
              <option value="" disabled>
                Choose a contact
              </option>
            )}
            {ctx.data.contacts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.company ? " · " + p.company : ""}
              </option>
            ))}
            <option value="new">+ Add new contact</option>
          </select>
        </label>
        {cid === "new" && <PersonFields />}
        <div className="fields schedule">
          <label>
            Date
            <input
              type="date"
              name="date"
              required
              defaultValue={starts.slice(0, 10)}
            />
          </label>
          <label>
            Time
            <input
              type="time"
              name="clock"
              required
              defaultValue={starts.slice(11, 16)}
            />
          </label>
          <label>
            Minutes
            <input
              type="number"
              min="5"
              max="480"
              name="minutes"
              defaultValue={details.minutes || 30}
              required
            />
          </label>
        </div>
      </React.Fragment>
      <label>
        Meeting objective
        <textarea
          rows={3}
          name="objective"
          placeholder="What decision do you want to leave with?"
          maxLength={600}
          defaultValue={event.objective}
        />
      </label>
      <small>
        Use local time. To record an earlier conversation, choose its original
        date and add notes.
      </small>
    </Form>
  );
}
function Settings({ ctx }) {
  const [live, setLive] = useState(ctx.live);
  const [reset, setReset] = useState(false);
  return (
    <Form
      ctx={ctx}
      title="Workspace settings"
      label="Save settings"
      submit={async (body) => {
        if (reset) {
          await api("preferences", null, "DELETE");
          ctx.setStyle("Concise");
        }
        const name = body.name.trim();
        if (!name) throw new Error("Enter a display name.");
        localStorage.setItem("prelude.user", name);
        ctx.setUser(name);
        ctx.changeMode(live);
        await ctx.load();
        ctx.close();
        ctx.notice("Settings saved.");
      }}
    >
      <label>
        Display name
        <input name="name" required maxLength="50" defaultValue={ctx.user} />
      </label>
      <div className="settingsRow">
        <strong>Hindsight</strong>
        <span>{ctx.health.hindsight ? "Key configured" : "No key"}</span>
      </div>
      <div className="settingsRow">
        <strong>Groq</strong>
        <span>{ctx.health.groq ? "Key configured" : "No key"}</span>
      </div>
      <label>
        Processing mode
        <select
          value={live ? "live" : "local"}
          onChange={(e) => setLive(e.target.value === "live")}
        >
          <option value="local">Local rehearsal</option>
          <option value="live" disabled={!ctx.health.hindsight}>
            Connected · Hindsight
          </option>
        </select>
      </label>
      <p className="explain">
        {live
          ? "Hindsight recalls history from the selected contact’s bank. Groq can use verified matches and meeting details to draft an agenda."
          : "Rehearsal uses approved workspace records and a rules-based outline without calling Hindsight or Groq."}
      </p>
      {ctx.health.hosted && (
        <p className="explain">
          This hosted workspace saves notes and tasks in PostgreSQL, even in
          rehearsal mode. Anyone with the workspace password can see them.
        </p>
      )}
      <h3>Preferred format · {reset ? "Concise" : ctx.data.style}</h3>
      <p className="explain">
        Prelude learns the most selected format from your last five style
        choices and uses it next time you open the app.
      </p>
      <button
        className="textAction"
        type="button"
        onClick={() => setReset(true)}
        disabled={reset}
      >
        <RefreshCw size={15} />
        {reset ? "Will reset on save" : "Reset style history"}
      </button>
    </Form>
  );
}
function Source({ ctx, id }) {
  const m = ctx.data.meetings.find((m) => m.id === id);
  const [ask, setAsk] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function forget() {
    setBusy(true);
    try {
      await api("contacts/" + m.contact_id + "/memory/" + id, null, "DELETE");
      await ctx.load();
      ctx.close();
      ctx.notice("Removed from memory. Original notes remain in History.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={m.title}
      close={() => {
        if (!busy) ctx.close();
      }}
      wide
    >
      <div className="stack">
        <div className="headRow">
          <small>
            {shortDay(m.starts)}, {m.starts.slice(0, 4)} · {time(m.starts)}
          </small>
          <span className={"status " + m.delivery}>{delivery[m.delivery]}</span>
        </div>
        <p>{m.facts.summary}</p>
        {["decisions", "preferences", "promises", "questions"].map(
          (group) =>
            m.facts[group].length > 0 && (
              <div key={group}>
                <h3 className="capitalize">{group}</h3>
                {m.facts[group].map((item, i) =>
                  typeof item === "string" ? (
                    <p key={i}>{item}</p>
                  ) : (
                    <div className="finding" key={i}>
                      <div>
                        {item.owner && item.owner + " · "}
                        {item.text}
                        {item.due && " · " + shortDay(item.due)}
                      </div>
                      <small>“{item.quote}”</small>
                    </div>
                  ),
                )}
              </div>
            ),
        )}
        <h3>Original notes</h3>
        <p className="original">{m.notes}</p>
        <small>Document ID · {m.id}</small>
        {error && <ErrorBox message={error} />}
        {m.delivery !== "forgotten" &&
          (ask ? (
            <>
              <p>
                Remove this document from memory, including its Hindsight copy
                if retained? The original meeting stays in History. Related
                follow-ups will leave the tracker.
              </p>
              <div className="actions">
                <button
                  disabled={busy}
                  className="btn"
                  onClick={() => setAsk(false)}
                >
                  Cancel
                </button>
                <button
                  disabled={busy}
                  className="btn primary"
                  onClick={forget}
                >
                  Remove memory
                </button>
              </div>
            </>
          ) : (
            <button className="textAction danger" onClick={() => setAsk(true)}>
              <Trash2 size={15} />
              Forget this memory
            </button>
          ))}
      </div>
    </Modal>
  );
}
function Recap({ event, ctx }) {
  const recipient = ctx.data.contacts
    .find((p) => p.id === event.contact_id)
    .name.split(" ")[0];
  const tasks = ctx.data.tasks.filter(
    (t) => t.meeting_id === event.id && t.status === "pending",
  );
  const [text, setText] = useState(
    [
      "Hi " + recipient + ",",
      "",
      "Thanks for today’s discussion.",
      event.facts.summary,
      "",
      ...event.facts.decisions.map((d) => "• " + d.text),
      ...(tasks.length
        ? [
            "",
            "Next steps",
            ...tasks.map(
              (t) =>
                "• " +
                (t.owner === "You" ? ctx.user : t.owner) +
                " — " +
                t.text +
                (t.due ? " by " + t.due : ""),
            ),
          ]
        : []),
      "",
      "Let me know if I missed anything.",
      "",
      ctx.user,
    ].join("\n"),
  );
  return (
    <Modal title="Draft recap" close={ctx.close} wide>
      <div className="stack">
        <p className="explain">
          Review and edit before sharing. Prelude never sends email.
        </p>
        <textarea
          rows={14}
          aria-label="Recap draft"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <footer>
          <button
            className="btn primary"
            onClick={() => {
              copy(text, ctx.notice);
              ctx.close();
            }}
          >
            <Copy size={16} />
            Copy recap
          </button>
        </footer>
      </div>
    </Modal>
  );
}
export default function Dialogs({ ctx }) {
  const { type, payload: p } = ctx.dialog;
  if (type === "settings") return <Settings ctx={ctx} />;
  if (type === "event") return <EventForm ctx={ctx} event={p} />;
  if (type === "person") return <PersonForm ctx={ctx} />;
  if (type === "notes") return <Notes ctx={ctx} event={p} />;
  if (type === "source") return <Source ctx={ctx} id={p} />;
  if (type === "email") return <Recap ctx={ctx} event={p} />;
  if (type === "memory")
    return (
      <Modal title={"Memory · " + p.name} close={ctx.close} wide>
        <Inspector ctx={ctx} person={p} />
      </Modal>
    );
  if (type === "contact") {
    const meetings = ctx.data.meetings
      .filter((m) => m.contact_id === p.id)
      .reverse();
    const promises = ctx.data.tasks.filter(
      (t) => t.contact_id === p.id && t.status === "pending",
    );
    return (
      <Modal title={p.name} close={ctx.close} wide>
        <div className="stack">
          <div className="attendee">
            <Avatar name={p.name} />
            {[p.role, p.company].filter(Boolean).join(" · ") ||
              "Personal contact"}
          </div>
          <div className="actions">
            <button
              className="btn primary"
              onClick={() => ctx.open("event", { contact_id: p.id })}
            >
              <Plus size={16} />
              New meeting
            </button>
            <button className="btn" onClick={() => ctx.open("memory", p)}>
              Inspect memory
              <ArrowRight size={15} />
            </button>
          </div>
          {!!promises.length && (
            <>
              <h3>Open follow-ups</h3>
              {promises.map((t) => (
                <div className="compact" key={t.id}>
                  {t.owner} · {t.text} · {deadline(t, ctx.data.today)}
                </div>
              ))}
            </>
          )}
          <h3>Meeting timeline</h3>
          <div>
            <MeetingList rows={meetings} ctx={ctx} />
            {!meetings.length && <small>No meetings recorded.</small>}
          </div>
        </div>
      </Modal>
    );
  }
  if (type === "evidence")
    return (
      <Modal
        title={p.recalled ? "Hindsight recall" : "Local meeting history"}
        close={ctx.close}
        wide
      >
        <div className="stack">
          <p className="explain">
            {p.recalled
              ? "Each match is linked to a confirmed meeting by its Hindsight document ID."
              : "Local rehearsal uses recent approved meetings without calling Hindsight."}
          </p>
          <div>
            <Sources rows={p.sources} ctx={ctx} />
          </div>
          <button
            className="textAction"
            onClick={() => ctx.open("memory", ctx.person)}
          >
            Inspect memory <ArrowRight size={15} />
          </button>
        </div>
      </Modal>
    );
  return null;
}
