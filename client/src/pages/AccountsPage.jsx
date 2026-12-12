import { useCallback, useEffect, useState } from "react";
import { api } from "../api.js";
import Icon from "../components/Icon.jsx";
import { useToast } from "../components/Toast.jsx";
import { formatDate } from "../utils/format.js";

const EMPTY = {
  fromName: "", email: "",
  smtpHost: "smtp.gmail.com", smtpPort: "587", smtpUser: "", smtpPass: "",
  imapHost: "imap.gmail.com", imapPort: "993", imapUser: "", imapPass: "",
};

function Field({ label, id, required = true, ...props }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} required={required} {...props} />
    </div>
  );
}

export default function AccountsPage() {
  const toast = useToast();
  const [accounts, setAccounts] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState(null);

  const load = useCallback(async () => {
    try {
      setAccounts((await api.accounts()).accounts);
    } catch (err) {
      toast.error(err.message);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });
  // An empty username means "same as the email address" (that is how Gmail works).
  const payload = () => ({ ...form, smtpUser: form.smtpUser || form.email, imapUser: form.imapUser || form.email });

  async function run(kind) {
    setBusy(kind);
    setMessage(null);
    try {
      if (kind === "test") {
        const result = await api.testAccount(payload());
        setMessage({ type: "success", text: result.message });
      } else {
        await api.addAccount(payload());
        setForm(EMPTY);
        toast.success("Account saved. Passwords are stored encrypted.");
        await load();
      }
    } catch (err) {
      setMessage({ type: "error", text: err.message });
    } finally {
      setBusy("");
    }
  }

  async function remove(account) {
    if (!window.confirm(`Remove ${account.email}? Its sent emails and tracking history will also be deleted.`)) return;
    try {
      await api.deleteAccount(account.id);
      toast.success("Account removed.");
      await load();
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Accounts</h1>
          <p className="muted">Connect the email account you want to send from. Replies are read through IMAP.</p>
        </div>
      </header>

      <div className="accounts-grid">
        <form className="card" onSubmit={(e) => { e.preventDefault(); run("save"); }}>
          <h2>Connect an account</h2>
          <div className="two">
            <Field id="fromName" label="From name" value={form.fromName} onChange={set("fromName")} placeholder="Jane Doe" />
            <Field id="email" label="Email address" type="email" value={form.email} onChange={set("email")} placeholder="jane@gmail.com" />
          </div>
          <h3>Sending (SMTP)</h3>
          <div className="two">
            <Field id="smtpHost" label="SMTP host" value={form.smtpHost} onChange={set("smtpHost")} />
            <Field id="smtpPort" label="SMTP port" type="number" value={form.smtpPort} onChange={set("smtpPort")} />
            <Field id="smtpUser" label="SMTP username" value={form.smtpUser} onChange={set("smtpUser")} placeholder="Same as email if empty" required={false} />
            <Field id="smtpPass" label="SMTP password" type="password" autoComplete="new-password" value={form.smtpPass} onChange={set("smtpPass")} placeholder="Gmail App Password" />
          </div>
          <h3>Reading replies (IMAP)</h3>
          <div className="two">
            <Field id="imapHost" label="IMAP host" value={form.imapHost} onChange={set("imapHost")} />
            <Field id="imapPort" label="IMAP port" type="number" value={form.imapPort} onChange={set("imapPort")} />
            <Field id="imapUser" label="IMAP username" value={form.imapUser} onChange={set("imapUser")} placeholder="Same as email if empty" required={false} />
            <Field id="imapPass" label="IMAP password" type="password" autoComplete="new-password" value={form.imapPass} onChange={set("imapPass")} placeholder="Gmail App Password" />
          </div>
          {message && <div className={`alert alert-${message.type}`}>{message.text}</div>}
          <div className="actions">
            <button type="button" className="btn btn-secondary" disabled={!!busy} onClick={() => run("test")}>{busy === "test" ? "Testing..." : "Test connection"}</button>
            <button className="btn btn-primary" disabled={!!busy}>{busy === "save" ? "Saving..." : "Save account"}</button>
          </div>
        </form>

        <section className="card">
          <h2>Connected accounts</h2>
          {accounts.length === 0 && <p className="muted">No accounts yet. Add one using the form.</p>}
          {accounts.map((a) => (
            <div className="account" key={a.id}>
              <span className="avatar">{a.from_name.slice(0, 1).toUpperCase()}</span>
              <div className="account-info">
                <strong>{a.from_name}</strong>
                <span>{a.email}</span>
                <small>SMTP {a.smtp_host}:{a.smtp_port} &middot; IMAP {a.imap_host}:{a.imap_port} &middot; added {formatDate(a.created_at)}</small>
              </div>
              <button className="icon-btn danger" onClick={() => remove(a)} aria-label={`Remove ${a.email}`}><Icon name="trash" /></button>
            </div>
          ))}
          <div className="alert alert-info tips">
            <b>Gmail tips:</b> turn on 2-Step Verification, then create an App Password at myaccount.google.com/apppasswords and use it as the password. Also make sure IMAP is enabled in Gmail settings.
          </div>
        </section>
      </div>
    </>
  );
}
