import { useCallback, useEffect, useState } from "react";
import { api } from "./api.js";

const fmt = (date) => (date ? new Date(date).toLocaleString() : "-");
const STATUS = { sent: "ok", failed: "bad", bounced: "bad", queued: "warn" };

export default function Dashboard() {
  const [data, setData] = useState({ stats: null, emails: [] });
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [checking, setChecking] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api.emails());
      if (selected) setDetail(await api.email(selected));
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }, [selected]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [load]);

  async function checkReplies() {
    setChecking(true);
    setNotice("");
    try {
      await api.checkReplies();
      setNotice("Inbox check finished.");
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setChecking(false);
    }
  }

  const { stats, emails } = data;

  return (
    <>
      <div className="row between">
        <h2 className="page-title">Dashboard</h2>
        <div className="row">
          <button className="btn btn-light btn-small" onClick={load}>Refresh</button>
          <button className="btn btn-light btn-small" onClick={checkReplies} disabled={checking}>
            {checking ? "Checking..." : "Check replies now"}
          </button>
        </div>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {stats && (
        <div className="stats">
          <Stat value={stats.sent} label="Sent" />
          <Stat value={`${stats.openRate}%`} label={`Open rate (${stats.opened})`} />
          <Stat value={`${stats.clickRate}%`} label={`Click rate (${stats.clicked})`} />
          <Stat value={`${stats.replyRate}%`} label={`Reply rate (${stats.replied})`} />
          <Stat value={stats.bounced + stats.failed} label="Bounced / failed" />
        </div>
      )}

      <section className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Recipient</th><th>Subject</th><th>Sent</th><th>Status</th><th>Opens</th><th>Clicks</th><th>Replied</th></tr>
            </thead>
            <tbody>
              {emails.length === 0 && <tr><td colSpan="7">No emails yet. Send your first one from the Compose tab.</td></tr>}
              {emails.map((e) => (
                <tr key={e.id} className={`clickable ${selected === e.id ? "selected" : ""}`} onClick={() => setSelected(e.id)}>
                  <td>{e.to_addr}</td>
                  <td>{e.subject}</td>
                  <td>{fmt(e.sent_at)}</td>
                  <td><span className={`badge ${STATUS[e.status]}`}>{e.status}</span></td>
                  <td>{e.open_count}</td>
                  <td>{e.click_count}</td>
                  <td>{e.replied ? "Yes" : "No"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {detail && detail.email.id === selected && <Timeline detail={detail} />}
    </>
  );
}

function Stat({ value, label }) {
  return (
    <div className="card stat">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

function Timeline({ detail }) {
  const { email, events } = detail;
  const items = [];
  if (email.sent_at) items.push({ key: "sent", label: "Sent", when: email.sent_at, note: `From ${email.from_email} to ${email.to_addr}` });
  if (email.status === "failed") items.push({ key: "failed", label: "Failed to send", when: email.created_at, note: email.error });
  for (const ev of events) {
    const labels = { open: "Opened", click: "Clicked a link", reply: "Replied", bounce: "Bounced" };
    const note = ev.type === "click" ? ev.original_url : ev.type === "reply" || ev.type === "bounce" ? (ev.data || "").slice(0, 400) : ev.user_agent;
    items.push({ key: ev.id, label: labels[ev.type], type: ev.type, when: ev.created_at, note, ip: ev.ip });
  }
  return (
    <section className="card timeline">
      <h2>{email.subject}</h2>
      <p className="muted">To {email.to_addr} &middot; Status: {email.status}</p>
      <ol>
        {items.map((item) => (
          <li key={item.key} className={item.type || item.key}>
            <strong>{item.label}</strong> <span className="muted">{fmt(item.when)}</span>
            {item.note && <div className="note">{item.note}</div>}
            {item.ip && <div className="muted">IP {item.ip}</div>}
          </li>
        ))}
      </ol>
    </section>
  );
}
