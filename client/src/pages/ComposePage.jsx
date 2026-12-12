import { useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import EmailPreview from "../components/EmailPreview.jsx";
import Icon from "../components/Icon.jsx";
import { useToast } from "../components/Toast.jsx";
import TrackingBanner from "../components/TrackingBanner.jsx";

const EMPTY = { accountId: "", to: "", subject: "", body: "", isHtml: false };
const SAMPLE = "Hi,\n\nI recently updated my portfolio. Please take a look when you have a moment:\n\nhttps://yash025.vercel.app\n\nThanks!";

export default function ComposePage({ tracking }) {
  const toast = useToast();
  const [accounts, setAccounts] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [preview, setPreview] = useState({ loading: false, data: null, error: "" });
  const [sending, setSending] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.accounts()
      .then(({ accounts: list }) => {
        setAccounts(list);
        if (list[0]) setForm((f) => ({ ...f, accountId: String(list[0].id) }));
      })
      .catch((err) => setError(err.message));
  }, []);

  // Live preview: rebuilt shortly after the person stops typing.
  useEffect(() => {
    if (!form.body.trim()) {
      setPreview({ loading: false, data: null, error: "" });
      return undefined;
    }
    setPreview((p) => ({ ...p, loading: true }));
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await api.preview({ body: form.body, isHtml: form.isHtml }, controller.signal);
        setPreview({ loading: false, data, error: "" });
      } catch (err) {
        if (err.name !== "AbortError") setPreview({ loading: false, data: null, error: err.message });
      }
    }, 450);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [form.body, form.isHtml]);

  const set = (key) => (event) => setForm({ ...form, [key]: event.target.type === "checkbox" ? event.target.checked : event.target.value });
  const account = useMemo(() => accounts.find((a) => String(a.id) === form.accountId), [accounts, form.accountId]);
  const canSend = Boolean(form.accountId && form.to.trim() && form.subject.trim() && form.body.trim()) && !sending;

  async function submit(event) {
    event.preventDefault();
    setSending(true);
    setError("");
    setResults(null);
    try {
      const data = await api.sendEmail(form);
      setResults(data.results);
      const failed = data.results.filter((r) => r.status !== "sent").length;
      if (failed === 0) {
        toast.success(`Sent ${data.results.length} email${data.results.length > 1 ? "s" : ""}.`);
        setForm((f) => ({ ...f, to: "", subject: "", body: "" }));
      } else {
        toast.error(`${failed} email${failed > 1 ? "s" : ""} failed. See details below.`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Compose</h1>
          <p className="muted">Write an email and check exactly how it will look and which links are tracked before you send.</p>
        </div>
      </header>
      <TrackingBanner status={tracking.status} loading={tracking.loading} onRecheck={tracking.recheck} />

      <div className="compose-grid">
        <form className="card" onSubmit={submit}>
          {accounts.length === 0 && <div className="alert alert-info">Connect an email account first on the Accounts page.</div>}
          <div className="field">
            <label htmlFor="from">Send from</label>
            <select id="from" value={form.accountId} onChange={set("accountId")} required>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.from_name} ({a.email})</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="to">To <span className="hint">separate several addresses with commas (up to 20)</span></label>
            <input id="to" value={form.to} onChange={set("to")} placeholder="friend@example.com" required />
          </div>
          <div className="field">
            <label htmlFor="subject">Subject</label>
            <input id="subject" maxLength={200} value={form.subject} onChange={set("subject")} required />
          </div>
          <div className="field">
            <label htmlFor="body">Message
              <button type="button" className="link-btn" onClick={() => setForm({ ...form, body: SAMPLE, isHtml: false })}>Use sample text</button>
            </label>
            <textarea id="body" value={form.body} onChange={set("body")} placeholder={form.isHtml ? '<p>Hello! Visit <a href="https://example.com">our site</a>.</p>' : "Write your message. Any link starting with https:// is tracked automatically."} required />
          </div>
          <label className="check"><input type="checkbox" checked={form.isHtml} onChange={set("isHtml")} /> Send as HTML</label>

          {error && <div className="alert alert-error">{error}</div>}
          {results && results.map((r) => (
            <div key={r.emailId} className={`alert ${r.status === "sent" ? "alert-success" : "alert-error"}`}>
              <b>{r.to}</b>: {r.status === "sent" ? `sent (${r.links} tracked link${r.links === 1 ? "" : "s"})` : `failed. ${r.error}`}
            </div>
          ))}
          <button className="btn btn-primary btn-block" disabled={!canSend}><Icon name="send" /> {sending ? "Sending..." : "Send email"}</button>
        </form>

        <EmailPreview
          preview={preview}
          from={account ? `${account.from_name} <${account.email}>` : ""}
          to={form.to}
          subject={form.subject}
        />
      </div>
    </>
  );
}
