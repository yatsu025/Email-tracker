import { useEffect, useState } from "react";
import { api } from "../api.js";
import { describeClient, formatDate } from "../utils/format.js";
import Icon from "./Icon.jsx";

const LABELS = {
  open: ["Opened", "eye"],
  click: ["Clicked a link", "click"],
  reply: ["Replied", "reply"],
  bounce: ["Bounced", "alert"],
};

function buildTimeline({ email, events }) {
  const items = [];
  if (email.sent_at) items.push({ key: "sent", type: "sent", title: "Email sent", icon: "send", when: email.sent_at, note: `From ${email.from_email} to ${email.to_addr}` });
  if (email.status === "failed") items.push({ key: "failed", type: "bounce", title: "Failed to send", icon: "alert", when: email.created_at, note: email.error });
  for (const ev of events) {
    const [title, icon] = LABELS[ev.type];
    const note = ev.type === "click" ? ev.original_url : ev.type === "open" ? describeClient(ev.user_agent) : (ev.data || "").slice(0, 400);
    items.push({ key: ev.id, type: ev.type, title, icon, when: ev.created_at, note, ip: ev.type === "open" || ev.type === "click" ? ev.ip : null });
  }
  return items;
}

export default function EmailDrawer({ id, onClose }) {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setDetail(null);
    const load = async () => {
      try {
        const data = await api.email(id);
        if (active) setDetail(data);
      } catch (err) {
        if (active) setError(err.message);
      }
    };
    load();
    const timer = setInterval(load, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [id]);

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-label="Email details">
        <div className="drawer-head">
          <h2>Email details</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </div>
        {error && <div className="alert alert-error">{error}</div>}
        {!detail && !error && <p className="muted">Loading...</p>}
        {detail && (
          <>
            <div className="meta">
              <h3>{detail.email.subject}</h3>
              <p>To <b>{detail.email.to_addr}</b></p>
              <p className="muted">Status: {detail.email.status}{detail.email.error ? ` (${detail.email.error})` : ""}</p>
            </div>
            <h4>Tracked links in this email</h4>
            {detail.links.length === 0 ? <p className="muted">This email had no links to track.</p> : (
              <ul className="link-list">{detail.links.map((l) => <li key={l.id}><Icon name="link" size={14} /> {l.original_url}</li>)}</ul>
            )}
            <h4>Timeline</h4>
            <ol className="timeline">
              {buildTimeline(detail).map((item) => (
                <li key={item.key} className={`tl-${item.type}`}>
                  <span className="tl-dot"><Icon name={item.icon} size={14} /></span>
                  <div>
                    <strong>{item.title}</strong> <span className="muted">{formatDate(item.when)}</span>
                    {item.note && <div className="tl-note">{item.note}</div>}
                    {item.ip && <div className="muted">IP {item.ip}</div>}
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}
      </aside>
    </>
  );
}
