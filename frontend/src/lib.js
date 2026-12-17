import { useEffect, useEffectEvent, useState } from "react";

export async function api(path, body, method, signal) {
  const res = await fetch("/api/v1/" + path, {
    method: method || (body ? "POST" : "GET"),
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data)
    throw new Error(
      data?.detail ||
        "Cannot reach Prelude. Check that the local API is running.",
    );
  return data;
}
export const styles = ["Concise", "Detailed", "Action-first"];
export const nextDay = (day) =>
  new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10);
export const initials = (name) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0])
    .join("")
    .toUpperCase();
export const humanDay = (iso, today) => {
  const day = iso.slice(0, 10),
    dt = new Date(day + "T12:00");
  const diff = (Date.parse(day) - Date.parse(today)) / 86400000;
  return diff === 0
    ? "Today"
    : diff === 1
      ? "Tomorrow"
      : diff === -1
        ? "Yesterday"
        : dt.toLocaleDateString("en-US", {
            weekday: "short",
            month: "short",
            day: "numeric",
          });
};
export const shortDay = (iso) =>
  new Date(iso.slice(0, 10) + "T12:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
export const time = (iso, mins = 0) =>
  new Date(new Date(iso).getTime() + mins * 60000).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
export function deadline(t, today) {
  if (t.status !== "pending")
    return t.status === "completed" ? "Completed" : "Cancelled";
  if (!t.due) return "No deadline";
  const delta = Math.round((Date.parse(t.due) - Date.parse(today)) / 86400000);
  if (delta < 0)
    return -delta + " day" + (delta === -1 ? "" : "s") + " overdue";
  return delta === 0
    ? "Due today"
    : delta === 1
      ? "Due tomorrow"
      : "Due " + shortDay(t.due);
}
export function useResult(make, keys) {
  const [state, setState] = useState({});
  const token = JSON.stringify(keys);
  const run = useEffectEvent(make);
  useEffect(() => {
    const ctrl = new AbortController();
    run(ctrl.signal)
      .then((data) => {
        if (!ctrl.signal.aborted) setState({ data, token });
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) setState({ error: e.message, token });
      });
    return () => ctrl.abort();
  }, [token]);
  return state.token === token ? state : {};
}
export async function copy(text, notice) {
  try {
    await navigator.clipboard.writeText(text);
    notice("Copied to clipboard.");
  } catch {
    notice("Clipboard unavailable. Select the text and copy it manually.");
  }
}
export function asText(m, b) {
  return [
    m.title,
    m.starts.replace("T", " "),
    b.summary,
    "Opening",
    b.opening,
    "Talking points",
    ...b.points.map((p, i) => i + 1 + ". " + p),
    "Questions",
    ...b.questions,
    ...b.tasks.map(
      (t) => t.owner + " — " + t.text + (t.due ? " · " + t.due : ""),
    ),
    ...b.preferences,
    ...b.sources.map((s) => s.date + " · " + s.title),
  ].join("\n");
}
