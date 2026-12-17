import React, { useState } from "react";
import { CalendarPlus } from "lucide-react";
import { api, shortDay, time } from "./lib";
import { ErrorBox } from "./ui";

export default function Invite({ onSelect }) {
  const [events, setEvents] = useState([]);
  const [index, setIndex] = useState(0);
  const [skipped, setSkipped] = useState(0);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  async function read(event) {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = "";
    setError("");
    if (!/\.ics$/i.test(file.name) || file.size > 120000)
      return setError("Choose an .ics invitation up to 120 KB.");
    setReading(true);
    try {
      const result = await api("calendar/preview", {
        content: await file.text(),
      });
      setEvents(result.events);
      setSkipped(result.skipped);
      setIndex(0);
      onSelect(result.events[0]);
    } catch (e) {
      setError(e.message);
    } finally {
      setReading(false);
    }
  }
  const selected = events[index];
  return (
    <section className="invite">
      <label className="filePick">
        <CalendarPlus size={18} />
        {reading ? "Reading invitation…" : "Import calendar invite (.ics)"}
        <input
          type="file"
          aria-label="Import calendar invite"
          accept=".ics,text/calendar"
          disabled={reading}
          onChange={read}
        />
      </label>
      {error && <ErrorBox message={error} />}
      {events.length > 1 && (
        <label>
          Calendar event
          <select
            value={index}
            onChange={(e) => {
              const i = Number(e.target.value);
              setIndex(i);
              onSelect(events[i]);
            }}
          >
            {events.map((row, i) => (
              <option key={i} value={i}>
                {shortDay(row.starts)} · {time(row.starts)} · {row.title}
              </option>
            ))}
          </select>
        </label>
      )}
      {selected && (
        <small>
          {selected.attendees.length
            ? "Guests include " + selected.attendees.join(", ") + ". "
            : ""}
          Check the local time and choose the contact.{" "}
          {skipped > 0 &&
            skipped + " duplicate or unsupported event(s) skipped."}
        </small>
      )}
    </section>
  );
}
