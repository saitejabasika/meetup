import React, { useState } from "react";
import { FileUp, Plus, X, ArrowRight, Check, LoaderCircle } from "lucide-react";
import { Modal, IconButton, ErrorBox } from "./ui";
import { api } from "./lib";

const groups = [
  ["promises", "Commitments"],
  ["decisions", "Decisions"],
  ["preferences", "Preferences"],
  ["questions", "Open questions"],
];
function ItemList({ name, label, facts, setFacts }) {
  const rows = facts[name];
  const isQuestion = name === "questions",
    isPromise = name === "promises";
  function update(i, field, value) {
    setFacts({
      ...facts,
      [name]: rows.map((row, n) =>
        n === i ? (isQuestion ? value : { ...row, [field]: value }) : row,
      ),
    });
  }
  function add() {
    const item = isQuestion
      ? ""
      : isPromise
        ? { text: "", quote: "", owner: "You", due: null }
        : { text: "", quote: "" };
    setFacts({ ...facts, [name]: [...rows, item] });
  }
  return (
    <section className="reviewGroup">
      <div className="headRow">
        <h3>{label}</h3>
        <button type="button" className="textAction" onClick={add}>
          <Plus size={16} />
          Add{" "}
          {name === "preferences"
            ? "preference"
            : label.toLowerCase().slice(0, -1)}
        </button>
      </div>
      {rows.map((v, i) => (
        <div className="editItem" key={i}>
          <div className="headRow">
            <input
              required
              placeholder={isQuestion ? "Question" : "Short description"}
              aria-label={label + " " + (i + 1)}
              value={isQuestion ? v : v.text}
              onChange={(e) => update(i, "text", e.target.value)}
            />
            <IconButton
              label={"Remove " + label + " " + (i + 1)}
              icon={X}
              onClick={() =>
                setFacts({ ...facts, [name]: rows.filter((_, n) => n !== i) })
              }
            />
          </div>
          {isPromise && (
            <div className="fields">
              <label>
                Owner
                <input
                  required
                  value={v.owner}
                  onChange={(e) => update(i, "owner", e.target.value)}
                />
              </label>
              <label>
                Due date
                <input
                  type="date"
                  value={v.due || ""}
                  onChange={(e) => update(i, "due", e.target.value || null)}
                />
              </label>
            </div>
          )}
          {!isQuestion && (
            <label>
              Supporting quote
              <textarea
                rows={2}
                required
                placeholder="Copy exact words from the notes"
                value={v.quote}
                onChange={(e) => update(i, "quote", e.target.value)}
              />
            </label>
          )}
        </div>
      ))}
    </section>
  );
}
export default function Notes({ ctx, event }) {
  const [notes, setNotes] = useState(""),
    [facts, setFacts] = useState(null);
  const [source, setSource] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [completed, setCompleted] = useState([]);
  const [useAI, setAI] = useState(ctx.live && ctx.health.groq);
  const [remember, setRemember] = useState(
    ctx.live && ctx.memory && ctx.health.hindsight,
  );
  const previous = ctx.data.tasks.filter(
    (t) =>
      t.contact_id === event.contact_id &&
      t.status === "pending" &&
      ctx.data.meetings.find((m) => m.id === t.meeting_id)?.starts <
        event.starts,
  );
  async function importFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = "";
    if (!/\.(txt|md)$/i.test(file.name) || file.size > 72000)
      return setError("Choose a .txt or .md file up to 72 KB.");
    try {
      const s = await file.text();
      if (s.length > 18000 || s.includes("\0")) throw new Error();
      setNotes(s);
      setError("");
    } catch {
      setError("Use a plain text file with up to 18,000 characters.");
    }
  }
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (!facts) {
        const r = await api("meetings/" + event.id + "/analyze", {
          notes,
          use_ai: useAI,
        });
        setFacts(r.facts);
        setSource(r.provider);
        setError(r.warning || "");
        document.querySelector("dialog")?.scrollTo(0, 0);
      } else {
        const r = await api("meetings/" + event.id + "/confirm", {
          notes,
          facts,
          remember,
          completed,
        });
        await ctx.load();
        ctx.select(event.id, "Notes");
        ctx.notice(
          r.warning
            ? "Saved in this workspace. " + r.warning
            : r.delivery === "saved"
              ? "Confirmed and retained in Hindsight."
              : "Confirmed and saved in this workspace.",
        );
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      wide
      title={facts ? "Review meeting notes" : "Add meeting notes"}
      close={() => {
        if (!busy) ctx.close();
      }}
    >
      <form className="stack" onSubmit={submit}>
        <p className="explain">
          {ctx.person.name} · {event.title}
        </p>
        {!facts ? (
          <>
            <label>
              Notes or transcript
              <textarea
                autoFocus
                required
                minLength={3}
                maxLength={18000}
                rows="9"
                placeholder={
                  "Paste your notes here…\n\nDecision: Start with 20 stores.\nYou will send the timeline by 2026-12-21.\nPreference: Lead with a decision."
                }
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>
            <div className="headRow">
              <label className="filePick">
                <FileUp size={17} />
                Import .txt or .md
                <input
                  aria-label="Import file"
                  type="file"
                  accept=".txt,.md,text/plain,text/markdown"
                  onChange={importFile}
                />
              </label>
              <small>{notes.length} / 18,000</small>
            </div>
            {ctx.live && ctx.health.groq ? (
              <label className="checkLine">
                <input
                  type="checkbox"
                  checked={useAI}
                  onChange={(e) => setAI(e.target.checked)}
                />
                Send these notes to Groq for analysis
              </label>
            ) : (
              <p className="explain">
                Local review recognizes labeled decisions, preferences and “You
                will…” tasks. You can edit all entries.
              </p>
            )}
          </>
        ) : (
          <>
            <details>
              <summary>Original notes · {source}</summary>
              <p className="original">{notes}</p>
            </details>
            <label>
              Summary
              <textarea
                required
                rows="3"
                maxLength={2000}
                value={facts.summary}
                onChange={(e) =>
                  setFacts({ ...facts, summary: e.target.value })
                }
              />
            </label>
            {groups.map(([name, label]) => (
              <ItemList key={name} {...{ name, label, facts, setFacts }} />
            ))}
            {!!previous.length && (
              <div className="stack">
                <h3>Which earlier promises are now complete?</h3>
                {previous.map((t) => (
                  <label className="checkLine" key={t.id}>
                    <input
                      type="checkbox"
                      checked={completed.includes(t.id)}
                      onChange={(e) =>
                        setCompleted(
                          e.target.checked
                            ? [...completed, t.id]
                            : completed.filter((id) => id !== t.id),
                        )
                      }
                    />
                    {t.owner} · {t.text}
                  </label>
                ))}
              </div>
            )}
            {ctx.live && ctx.memory && ctx.health.hindsight ? (
              <label className="checkLine">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
                Send the reviewed summary and facts to this contact’s Hindsight
                bank
              </label>
            ) : (
              <p className="explain">
                {ctx.health.hosted
                  ? "Notes will be saved in this hosted workspace."
                  : "Notes will be saved on this device."}{" "}
                You can sync approved notes later in History.
              </p>
            )}
            <small>
              Check owners and dates. Confirmed notes become a fixed record of
              this meeting.
            </small>
          </>
        )}
        {error && <ErrorBox message={error} />}
        <footer>
          <button
            className="btn"
            type="button"
            disabled={busy}
            onClick={() => (facts ? setFacts(null) : ctx.close())}
          >
            {facts ? "Back" : "Cancel"}
          </button>
          <button
            className="btn primary"
            disabled={busy || notes.trim().length < 3}
          >
            {busy ? (
              <>
                <LoaderCircle className="spin" size={16} />
                {facts ? "Saving…" : "Analyzing…"}
              </>
            ) : facts ? (
              <>
                <Check size={17} />
                {remember
                  ? "Confirm & remember"
                  : ctx.health.hosted
                    ? "Save to workspace"
                    : "Confirm locally"}
              </>
            ) : (
              <>
                {useAI ? "Analyze notes" : "Review notes"}
                <ArrowRight size={17} />
              </>
            )}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
