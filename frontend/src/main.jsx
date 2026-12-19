import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import {
  Calendar,
  Users,
  SquareCheck,
  Settings,
  Menu,
  Plus,
  Database,
  PanelLeftClose,
  Clock,
  ChevronRight,
  X,
} from "lucide-react";
import { api, humanDay, time } from "./lib";
import { Avatar, Loading, ErrorBox, IconButton, Empty } from "./ui";
import Meeting from "./Meeting";
import { Contacts, FollowUps, History } from "./Directory";
import Dialogs from "./Dialogs";
import "./styles.css";

const views = [
  ["Meetings", Calendar],
  ["Contacts", Users],
  ["Follow-ups", SquareCheck],
];
function Sidebar({ ctx }) {
  const { data, view, go, select, mid, open } = ctx;
  const openTasks = data.tasks.filter((t) => t.status === "pending").length;
  const planned = data.meetings.filter((m) => !m.notes);
  return (
    <aside className="rail" aria-label="Workspace">
      <div className="brand">
        <img src="/mark.svg" alt="" />
        Prelude
        <div className="hideWide">
          <IconButton
            label="Close navigation"
            icon={X}
            onClick={ctx.collapse}
          />
        </div>
      </div>
      <nav>
        {views.map(([v, Icon]) => (
          <button
            key={v}
            onClick={() => go(v)}
            className={view === v ? "active" : ""}
          >
            <Icon size={21} />
            {v}
            {v === "Follow-ups" && openTasks > 0 && (
              <span className="count">{openTasks}</span>
            )}
          </button>
        ))}
      </nav>
      <div className="queue">
        <div className="eyeline">Upcoming</div>
        {planned.length === 0 && (
          <button className="textAction" onClick={() => open("event")}>
            Schedule a meeting <Plus size={15} />
          </button>
        )}
        {planned.map((m, i) => {
          const person = data.contacts.find((c) => c.id === m.contact_id);
          const newDay =
            m.starts.slice(0, 10) !== planned[i - 1]?.starts.slice(0, 10);
          return (
            <React.Fragment key={m.id}>
              {newDay && (
                <div className="dayLabel">{humanDay(m.starts, data.today)}</div>
              )}
              <button
                className={
                  "queueItem " +
                  (mid === m.id && view === "Meetings" ? "selected" : "")
                }
                onClick={() => select(m.id)}
              >
                <strong>{m.title}</strong>
                <small>
                  {time(m.starts)} · {person.name}
                </small>
              </button>
            </React.Fragment>
          );
        })}
        <button className="allMeetings" onClick={() => go("All meetings")}>
          <Clock size={16} />
          All meetings
          <ChevronRight size={15} />
        </button>
      </div>
      <div className="railEnd">
        <button className="storage" onClick={() => open("settings")}>
          <Database size={17} />
          {ctx.live
            ? "Hindsight"
            : ctx.health.hosted
              ? "Hosted history"
              : "Local memory"}
          <i className={"dot " + (ctx.live ? "online" : "")} />
        </button>
        <button
          className="profile"
          onClick={() => open("settings")}
          aria-label="Settings"
        >
          <Avatar name={ctx.user} />
          <span>{ctx.user}</span>
          <Settings size={19} />
        </button>
      </div>
    </aside>
  );
}
function snapshot() {
  return Promise.all([api("workspace"), api("health")]);
}

function initialMeeting(workspace) {
  const requested = new URLSearchParams(window.location.search).get("meeting");
  return (
    workspace.meetings.find((m) => m.id === requested) ||
    workspace.meetings.find((m) => !m.notes && m.starts >= workspace.today) ||
    workspace.meetings.find((m) => !m.notes) ||
    workspace.meetings.at(-1)
  )?.id;
}

function App({ workspace, services }) {
  const [data, setData] = useState(workspace),
    [health, setHealth] = useState(services);
  const [view, setView] = useState("Meetings"),
    [mid, setMid] = useState(() => initialMeeting(workspace)),
    [tab, setTab] = useState("Brief");
  const [memory, setMemory] = useState(true),
    [live, setLive] = useState(
      () =>
        services.hindsight &&
        sessionStorage.getItem("prelude.mode") !== "local",
    ),
    [style, setStyle] = useState(workspace.style);
  const [dialog, setDialog] = useState(null),
    [toast, setToast] = useState(""),
    [user, setUser] = useState(
      localStorage.getItem("prelude.user") || "Alex Morgan",
    );
  const [mobile, setMobile] = useState(window.innerWidth < 860),
    [hidden, setHidden] = useState(window.innerWidth < 860);
  const [revision, setRevision] = useState(0),
    [scope, setScope] = useState("all");
  const toastTimer = useRef(null);
  function notice(message) {
    clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(""), 4600);
  }
  function close() {
    setDialog(null);
  }
  function open(type, payload) {
    setDialog({ type, payload });
    if (mobile) setHidden(true);
  }
  function collapse() {
    setHidden(true);
  }
  function go(v, contact = "all") {
    setView(v);
    setScope(contact);
    if (mobile) collapse();
    window.scrollTo(0, 0);
  }
  function select(id, nextTab = "Brief") {
    const url = new URL(window.location.href);
    url.searchParams.set("meeting", id);
    window.history.replaceState(null, "", url);
    setMid(id);
    setTab(nextTab);
    go("Meetings");
    close();
  }
  function changeMode(connected) {
    sessionStorage.setItem("prelude.mode", connected ? "cloud" : "local");
    setLive(connected);
  }
  async function load() {
    const [next, available] = await snapshot();
    setData(next);
    setHealth(available);
    setRevision((n) => n + 1);
  }
  useEffect(() => {
    const mq = window.matchMedia("(max-width:859px)");
    const resized = (e) => {
      setMobile(e.matches);
      setHidden(e.matches);
    };
    const esc = (e) => {
      if (e.key === "Escape" && mq.matches) setHidden(true);
    };
    mq.addEventListener("change", resized);
    window.addEventListener("keydown", esc);
    return () => {
      mq.removeEventListener("change", resized);
      window.removeEventListener("keydown", esc);
    };
  }, []);
  async function updateTask(id, status) {
    try {
      await api("commitments/" + id, { status }, "PATCH");
      await load();
      notice(
        status === "completed"
          ? "Completed. Future briefs will reflect this."
          : "Follow-up updated.",
      );
    } catch (e) {
      notice(e.message);
    }
  }
  async function chooseStyle(value) {
    try {
      const saved = await api("preferences", { style: value });
      setStyle(value);
      setData((old) => ({
        ...old,
        style: saved.style,
        choices: old.choices + 1,
      }));
    } catch (e) {
      notice(e.message);
    }
  }
  const m = data.meetings.find((x) => x.id === mid),
    person = data.contacts.find((x) => x.id === m?.contact_id);
  const ctx = {
    data,
    view,
    go,
    select,
    mid,
    open,
    close,
    toast,
    notice,
    dialog,
    updateTask,
    load,
    health,
    revision,
    collapse,
    live,
    changeMode,
    memory,
    tab,
    setTab,
    user,
    setUser,
    style,
    chooseStyle,
    m,
    person,
    scope,
    setScope,
    setStyle,
    showSource: (id) => open("source", id),
  };
  return (
    <div className={"app " + (hidden ? "collapsed" : "")}>
      {!hidden && <Sidebar ctx={ctx} />}
      {!hidden && mobile && (
        <button
          className="backdrop"
          aria-label="Dismiss navigation"
          onClick={collapse}
        />
      )}
      <div className="main">
        <header className="toolbar">
          <IconButton
            label="Toggle navigation"
            icon={hidden ? Menu : PanelLeftClose}
            onClick={() => setHidden((v) => !v)}
          />
          <div className="crumbs">
            <span>{view}</span>
            {view === "Meetings" && (
              <>
                <span>/</span>
                <strong>Meeting brief</strong>
              </>
            )}
          </div>
          <div className="tools">
            <button
              className="switch"
              role="switch"
              aria-label="Use meeting memory"
              aria-checked={memory}
              onClick={() => {
                setMemory((v) => !v);
                if (tab === "Compare") setTab("Brief");
              }}
            >
              Memory {memory ? "on" : "off"}
              <i />
            </button>
            <button className="btn dark" onClick={() => open("event")}>
              <Plus size={18} />
              New meeting
            </button>
          </div>
        </header>
        <main>
          {view === "Meetings" &&
            (m ? (
              <Meeting
                key={JSON.stringify([
                  m.id,
                  m.sample,
                  m.title,
                  m.contact_id,
                  m.starts,
                  m.objective,
                ])}
                ctx={ctx}
              />
            ) : (
              <Empty
                text="Schedule your first review or record a past meeting."
                label="New meeting"
                action={() => open("event")}
              />
            ))}
          {view === "Contacts" && <Contacts ctx={ctx} />}
          {view === "Follow-ups" && <FollowUps ctx={ctx} />}
          {view === "All meetings" && <History ctx={ctx} all />}
        </main>
      </div>
      {dialog && (
        <Dialogs
          key={dialog.type + String(dialog.payload?.id || "")}
          ctx={ctx}
        />
      )}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </div>
  );
}
const root = createRoot(document.getElementById("root"));
async function start() {
  root.render(<Loading>Opening Prelude…</Loading>);
  try {
    if (window.location.pathname === "/demo") {
      const { default: Guest } = await import("./Guest");
      root.render(<Guest />);
      return;
    }
    const [workspace, services] = await snapshot();
    root.render(<App workspace={workspace} services={services} />);
  } catch (e) {
    root.render(<ErrorBox message={e.message} onRetry={start} />);
  }
}
start();
