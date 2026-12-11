import { useEffect, useState } from "react";
import { api } from "./api.js";

const EMPTY = {
  fromName: "",
  email: "",
  smtpHost: "smtp.gmail.com",
  smtpPort: "587",
  smtpUser: "",
  smtpPass: "",
  imapHost: "imap.gmail.com",
  imapPort: "993",
  imapUser: "",
  imapPass: "",
};

export default function Accounts() {
  const [accounts, setAccounts] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState(null);

  async function load() {
    try {
      setAccounts((await api.accounts()).accounts);
    } catch (err) {
      setMessage({ type: "error", text: err.message });
    }
  }

  useEffect(() => {
    load();
  }, []);

  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  // If a username is left empty we use the email address (this is how Gmail works).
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
        setMessage({ type: "success", text: "Account saved. Passwords are stored encrypted." });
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
      await load();
    } catch (err) {
      setMessage({ type: "error", text: err.message });
    }
  }

  return (
    <div className="grid">
      <section className="card">
        <h2>Connect an email account</h2>
        <form onSubmit={(e) => { e.preventDefault(); run("save"); }}>
          <div className="two">
            <Field label="From name" value={form.fromName} onChange={set("fromName")} placeholder="Jane Doe" />
            <Field label="Email address" type="email" value={form.email} onChange={set("email")} placeholder="jane@gmail.com" />
          </div>
          <h3>Sending (SMTP)</h3>
          <div className="two">
            <Field label="SMTP host" value={form.smtpHost} onChange={set("smtpHost")} />
            <Field label="SMTP port" type="number" value={form.smtpPort} onChange={set("smtpPort")} />
            <Field label="SMTP username" value={form.smtpUser} onChange={set("smtpUser")} placeholder="Same as email if empty" required={false} />
            <Field label="SMTP password" type="password" value={form.smtpPass} onChange={set("smtpPass")} placeholder="Gmail App Password" />
          </div>
          <h3>Reading replies (IMAP)</h3>
          <div className="two">
            <Field label="IMAP host" value={form.imapHost} onChange={set("imapHost")} />
            <Field label="IMAP port" type="number" value={form.imapPort} onChange={set("imapPort")} />
            <Field label="IMAP username" value={form.imapUser} onChange={set("imapUser")} placeholder="Same as email if empty" required={false} />
            <Field label="IMAP password" type="password" value={form.imapPass} onChange={set("imapPass")} placeholder="Gmail App Password" />
          </div>
          {message && <div className={`alert alert-${message.type}`}>{message.text}</div>}
          <div className="row">
            <button type="button" className="btn btn-light" disabled={!!busy} onClick={() => run("test")}>
              {busy === "test" ? "Testing..." : "Test connection"}
            </button>
            <button type="submit" className="btn" disabled={!!busy}>
              {busy === "save" ? "Saving..." : "Save account"}
            </button>
          </div>
        </form>
      </section>

      <section className="card">
        <h2>Connected accounts</h2>
        {accounts.length === 0 && <p className="muted">No accounts yet. Add one on the left.</p>}
        {accounts.map((a) => (
          <div className="account" key={a.id}>
            <div>
              <strong>{a.from_name}</strong>
              <div className="muted">{a.email}</div>
              <div className="muted">SMTP {a.smtp_host}:{a.smtp_port} &middot; IMAP {a.imap_host}:{a.imap_port}</div>
            </div>
            <button className="btn btn-light btn-small" onClick={() => remove(a)}>Remove</button>
          </div>
        ))}
      </section>
    </div>
  );
}

function Field({ label, required = true, ...props }) {
  return (
    <div className="field">
      <label>{label}</label>
      <input required={required} {...props} />
    </div>
  );
}
