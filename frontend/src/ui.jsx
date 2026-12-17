import React, { useRef, useEffect, useState } from "react";
import {
  X,
  LoaderCircle,
  Check,
  FileText,
  ChevronRight,
  ArrowRight,
} from "lucide-react";
import { shortDay, deadline, initials } from "./lib";

export function Avatar({ name }) {
  return (
    <span className="avatar" aria-hidden="true">
      {initials(name)}
    </span>
  );
}
export function IconButton({ icon: Icon, label, ...props }) {
  return (
    <button
      type="button"
      className="iconButton"
      aria-label={label}
      title={label}
      {...props}
    >
      <Icon size={19} />
    </button>
  );
}
export function Heading({ icon: Icon, children, action }) {
  return (
    <div className="heading">
      <Icon size={24} />
      <h2>{children}</h2>
      {action}
    </div>
  );
}
export function Loading({ children }) {
  return (
    <div className="loading" role="status">
      <LoaderCircle className="spin" size={21} />
      {children}
    </div>
  );
}
export function ErrorBox({ message, onRetry }) {
  return (
    <div className="error" role="alert">
      {message}{" "}
      {onRetry && (
        <button type="button" className="link" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}
export function Modal({ title, children, close, wide = false }) {
  const dialog = useRef(null);
  useEffect(() => {
    const d = dialog.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      className={wide ? "wide" : ""}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="dialogTitle">
        <h2>{title}</h2>
        <IconButton icon={X} label="Close" onClick={close} />
      </div>
      {children}
    </dialog>
  );
}
export function Task({ t, ctx, full = false }) {
  const [busy, setBusy] = useState(false);
  const done = t.status === "completed";
  const event = ctx.data.meetings.find((m) => m.id === t.meeting_id);
  const who = ctx.data.contacts.find((c) => c.id === event?.contact_id);
  async function mark(status) {
    setBusy(true);
    try {
      await ctx.updateTask(t.id, status);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={"task " + (t.status !== "pending" ? "resolved" : "")}>
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        className="box"
        aria-label={done ? "Reopen " + t.text : "Complete " + t.text}
        disabled={busy}
        onClick={() => mark(done ? "pending" : "completed")}
      >
        {done && <Check size={16} />}
      </button>
      <div className="grow">
        <div className="taskName">{t.text}</div>
        <div className="meta">
          {t.owner} <span>·</span>{" "}
          <span
            className={
              t.status === "pending" && t.due && t.due <= ctx.data.today
                ? "accent"
                : ""
            }
          >
            {deadline(t, ctx.data.today)}
          </span>
        </div>
        {full && (
          <button
            className="textAction"
            onClick={() => ctx.showSource(t.meeting_id)}
          >
            <FileText size={14} />
            {who?.name} · {event?.title}
          </button>
        )}
      </div>
      {full && (
        <button
          type="button"
          className="textAction"
          disabled={busy}
          onClick={() => mark(t.status === "pending" ? "cancelled" : "pending")}
        >
          {t.status === "pending" ? "Cancel" : "Reopen"}
        </button>
      )}
    </div>
  );
}
export function Sources({ rows, ctx }) {
  return rows.map((row) => (
    <button
      className="source"
      key={row.id}
      onClick={() => ctx.showSource(row.id)}
    >
      <FileText size={19} />
      <span className="grow">
        <strong>{row.title}</strong>
        <small>
          {shortDay(row.date || row.starts)}
          {row.match ? " · " + row.match.split(" | ")[0] : ""}
        </small>
      </span>
      <ChevronRight size={17} />
    </button>
  ));
}
export function Empty({ text, action, label }) {
  return (
    <div className="empty">
      <p>{text}</p>
      {action && (
        <button className="link" onClick={action}>
          {label}
          <ArrowRight size={16} />
        </button>
      )}
    </div>
  );
}
