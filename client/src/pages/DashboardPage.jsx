import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import EmailDrawer from "../components/EmailDrawer.jsx";
import Icon from "../components/Icon.jsx";
import { useToast } from "../components/Toast.jsx";
import TrackingBanner from "../components/TrackingBanner.jsx";
import { formatDate, timeAgo } from "../utils/format.js";

const STATUS_CLASS = { sent: "badge-ok", failed: "badge-bad", bounced: "badge-bad", queued: "badge-warn" };

function StatCard({ icon, tone, value, label, hint }) {
  return (
    <div className="stat">
      <span className={`stat-icon tone-${tone}`}><Icon name={icon} /></span>
      <div>
        <strong>{value}</strong>
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </div>
    </div>
  );
}

export default function DashboardPage({ tracking }) {
  const toast = useToast();
  const [data, setData] = useState({ stats: null, emails: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(null);
  const [checking, setChecking] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api.emails());
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [load]);

  async function refresh() {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }

  async function checkReplies() {
    setChecking(true);
    try {
      await api.checkReplies();
      await load();
      toast.success("Inbox check finished.");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setChecking(false);
    }
  }

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return data.emails.filter((e) => {
      if (filter === "opened" && e.open_count === 0) return false;
      if (filter === "clicked" && e.click_count === 0) return false;
      if (filter === "replied" && !e.replied) return false;
      if (filter === "problems" && !["failed", "bounced"].includes(e.status)) return false;
      return !term || e.to_addr.toLowerCase().includes(term) || e.subject.toLowerCase().includes(term);
    });
  }, [data.emails, search, filter]);

  const { stats } = data;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">See what happens to every email you send.</p>
        </div>
        <div className="actions">
          <button className="btn btn-secondary" onClick={refresh} disabled={refreshing}><Icon name="refresh" className={refreshing ? "spin" : undefined} /> {refreshing ? "Refreshing..." : "Refresh"}</button>
          <button className="btn btn-secondary" onClick={checkReplies} disabled={checking}><Icon name="reply" /> {checking ? "Checking..." : "Check replies now"}</button>
        </div>
      </header>

      <TrackingBanner status={tracking.status} loading={tracking.loading} onRecheck={tracking.recheck} />
      {error && <div className="alert alert-error">{error}</div>}

      {stats && (
        <section className="stats">
          <StatCard icon="send" tone="indigo" value={stats.sent} label="Emails sent" />
          <StatCard icon="eye" tone="sky" value={`${stats.openRate}%`} label="Open rate" hint={`${stats.opened} opened`} />
          <StatCard icon="click" tone="amber" value={`${stats.clickRate}%`} label="Click rate" hint={`${stats.clicked} clicked`} />
          <StatCard icon="reply" tone="green" value={`${stats.replyRate}%`} label="Reply rate" hint={`${stats.replied} replied`} />
          <StatCard icon="alert" tone="red" value={stats.bounced + stats.failed} label="Bounced / failed" />
        </section>
      )}

      <section className="card table-card">
        <div className="toolbar">
          <div className="search"><Icon name="search" size={16} /><input placeholder="Search by recipient or subject" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          <div className="chips">
            {[["all", "All"], ["opened", "Opened"], ["clicked", "Clicked"], ["replied", "Replied"], ["problems", "Problems"]].map(([key, label]) => (
              <button key={key} className={`chip ${filter === key ? "active" : ""}`} onClick={() => setFilter(key)}>{label}</button>
            ))}
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Recipient</th><th>Subject</th><th>Sent</th><th>Status</th><th className="num">Opens</th><th className="num">Clicks</th><th>Replied</th></tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan="7" className="empty">Loading...</td></tr>}
              {!loading && rows.length === 0 && (
                <tr><td colSpan="7" className="empty">{data.emails.length ? "No emails match your filters." : "No emails yet. Send your first one from the Compose page."}</td></tr>
              )}
              {rows.map((e) => (
                <tr key={e.id} className="row-click" onClick={() => setSelected(e.id)}>
                  <td className="strong">{e.to_addr}</td>
                  <td className="subject">{e.subject}</td>
                  <td title={formatDate(e.sent_at)}>{timeAgo(e.sent_at)}</td>
                  <td><span className={`badge ${STATUS_CLASS[e.status]}`}>{e.status}</span></td>
                  <td className="num">{e.open_count}</td>
                  <td className="num">{e.click_count}</td>
                  <td>{e.replied ? <span className="badge badge-ok">Yes</span> : <span className="muted">No</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {selected && <EmailDrawer id={selected} onClose={() => setSelected(null)} />}
    </>
  );
}
