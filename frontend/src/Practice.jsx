import React, { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  RotateCcw,
  BookOpen,
  ListChecks,
} from "lucide-react";
import { deadline, shortDay } from "./lib";
import { Empty, Heading } from "./ui";
import "./practice.css";

const keyFor = (id) => "prelude.practice." + id;
function priority(id) {
  try {
    const topics = JSON.parse(localStorage.getItem(keyFor(id)) || "[]");
    return Array.isArray(topics) ? topics : [];
  } catch {
    return [];
  }
}

function Reference({ row, ctx, earlier = false }) {
  if (!row) return null;
  return (
    <button className="textAction" onClick={() => ctx.showSource(row.id)}>
      {earlier ? "Earlier" : "Source"} · {row.title} ·{" "}
      {shortDay(row.date).replace(" ", "\u00a0")} <ArrowUpRight size={14} />
    </button>
  );
}

export default function Practice({ b, ctx }) {
  const { person } = ctx;
  const [focus] = useState(() => priority(person.id));
  const [round, setRound] = useState(() =>
    [...(b.practice || [])].sort(
      (a, c) =>
        Number(focus.includes(c.topic)) - Number(focus.includes(a.topic)),
    ),
  );
  const [shown, setShown] = useState(false);
  const [marks, setMarks] = useState([]);
  const card = round[marks.length];
  const retry = round.filter((_, i) => marks[i] === "again");
  const source = (id) => b.sources.find((row) => row.id === id);
  const task = card?.task && b.tasks.find((t) => t.id === card.task);
  const name = person.name.split(" ")[0];
  function rate(mark) {
    const saved = new Set(priority(person.id));
    if (mark === "again") saved.add(card.topic);
    else saved.delete(card.topic);
    try {
      localStorage.setItem(keyFor(person.id), JSON.stringify([...saved]));
    } catch {
      ctx.notice("Practice will last for this round only.");
    }
    setShown(false);
    setMarks((old) => [...old, mark]);
  }
  function restart() {
    setRound(retry.length ? retry : b.practice);
    setMarks([]);
    setShown(false);
  }
  if (!round.length)
    return (
      <Empty
        text={
          ctx.memory
            ? "A practice round needs an earlier meeting in the brief. Check the contact’s history."
            : "Turn on memory to practice with earlier meetings."
        }
        label={ctx.memory ? "Open history" : "Back to brief"}
        action={() => ctx.setTab(ctx.memory ? "History" : "Brief")}
      />
    );
  return (
    <div className="practice">
      <section className="prompt" aria-live="polite">
        {card ? (
          <React.Fragment key={card.topic}>
            <div className="eyeline">
              Question {marks.length + 1} of {round.length} · {card.topic}
            </div>
            <h2>{card.question}</h2>
            {shown ? (
              <>
                <div className="response">
                  <p>{card.answer}</p>
                  {task && (
                    <strong>
                      {task.owner} · {deadline(task, ctx.data.today)}
                      {task.due ? " · " + shortDay(task.due) : ""}
                    </strong>
                  )}
                  <Reference ctx={ctx} row={source(card.source)} />
                  {card.earlier && (
                    <Reference ctx={ctx} earlier row={source(card.earlier)} />
                  )}
                </div>
                <div className="actions">
                  <button className="btn" onClick={() => rate("again")}>
                    <RotateCcw size={16} />
                    Review again
                  </button>
                  <button className="btn dark" onClick={() => rate("ready")}>
                    <Check size={16} />
                    Got it
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="explain">
                  Think of your answer before checking the record.
                </p>
                <button className="btn primary" onClick={() => setShown(true)}>
                  Reveal answer <ArrowRight size={17} />
                </button>
              </>
            )}
          </React.Fragment>
        ) : (
          <>
            <div className="eyeline">Round complete</div>
            <h2>
              {retry.length
                ? retry.length + " to review before the meeting"
                : "Ready to meet " + name}
            </h2>
            <p className="explain">
              You marked {round.length - retry.length} of {round.length} as
              ready.{" "}
              {retry.length
                ? "The topics you flagged will come first next time."
                : "You can revisit any source in the brief."}
            </p>
            <div className="actions">
              <button className="btn" onClick={restart}>
                <RotateCcw size={16} />
                {retry.length ? "Review flagged topics" : "Practice again"}
              </button>
              <button className="btn dark" onClick={() => ctx.setTab("Brief")}>
                Back to brief <ArrowRight size={16} />
              </button>
            </div>
          </>
        )}
      </section>
      <aside className="roundList">
        <Heading icon={ListChecks}>Practice with {name}</Heading>
        {round.map((item, i) => (
          <div
            key={item.topic}
            className={
              "roundRow " + (marks[i] || (i === marks.length ? "current" : ""))
            }
          >
            <b>
              {marks[i] === "ready" ? (
                <Check size={15} />
              ) : marks[i] === "again" ? (
                <RotateCcw size={15} />
              ) : (
                i + 1
              )}
            </b>
            {item.topic}
            <small>
              {marks[i] === "ready"
                ? "Ready"
                : marks[i] === "again"
                  ? "Review"
                  : i === marks.length
                    ? "Now"
                    : "Next"}
            </small>
          </div>
        ))}
        <p className="explain">
          <BookOpen size={15} />{" "}
          {b.provider === "Hindsight"
            ? "Based on Hindsight recall."
            : "Based on local history."}{" "}
          Only your flagged topics are saved on this device. No audio is
          recorded.
        </p>
      </aside>
    </div>
  );
}
