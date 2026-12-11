import { useEffect, useState } from "react";
import { api } from "./api.js";

export default function Compose() {
  const [accounts, setAccounts] = useState([]);
  const [publicUrl, setPublicUrl] = useState("");
  const [form, setForm] = useState({ accountId: "", to: "", subject: "", body: "", isHtml: false });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const [acc, health] = await Promise.all([api.accounts(), api.health()]);
        setAccounts(acc.accounts);
        setPublicUrl(health.publicUrl);
        if (acc.accounts[0]) setForm((f) => ({ ...f, accountId: String(acc.accounts[0].id) }));
      } catch (err) {
        setError(err.message);
      }
    })();
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setSending(true);
    setError("");
    setResults(null);
    try {
      const data = await api.sendEmail(form);
      setResults(data.results);
      if (data.results.every((r) => r.status === "sent")) setForm((f) => ({ ...f, to: "", subject: "", body: "" }));
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  const local = /localhost|127\.0\.0\.1/i.test(publicUrl);

  return (
    <section className="card narrow">
      <h2>Compose email</h2>
      {local && (
        <div className="alert alert-info">
          PUBLIC_URL is <code>{publicUrl}</code>. Opens and clicks cannot be tracked until you use a public address (ngrok or cloudflared). See the README.
        </div>
      )}
      {accounts.length === 0 && !error && <div className="alert alert-info">Connect an email account first (Accounts tab).</div>}
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label>Send from</label>
          <select value={form.accountId} onChange={(e) => setForm({ ...form, accountId: e.target.value })} required>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.from_name} ({a.email})</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>To (separate several addresses with commas)</label>
          <input value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} placeholder="friend@example.com" required />
        </div>
        <div className="field">
          <label>Subject</label>
          <input value={form.subject} maxLength={200} onChange={(e) => setForm({ ...form, subject: e.target.value })} required />
        </div>
        <div className="field">
          <label>Message</label>
          <textarea value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} required
            placeholder={form.isHtml ? '<p>Hello! Visit <a href="https://example.com">our site</a>.</p>' : "Hello! Visit https://example.com"} />
        </div>
        <label className="check">
          <input type="checkbox" checked={form.isHtml} onChange={(e) => setForm({ ...form, isHtml: e.target.checked })} /> Send as HTML
        </label>
        {error && <div className="alert alert-error">{error}</div>}
        {results && results.map((r) => (
          <div key={r.to} className={`alert alert-${r.status === "sent" ? "success" : "error"}`}>
            {r.to}: {r.status === "sent" ? "sent" : `failed. ${r.error}`}
          </div>
        ))}
        <button className="btn" type="submit" disabled={sending || accounts.length === 0}>
          {sending ? "Sending..." : "Send email"}
        </button>
      </form>
    </section>
  );
}
