import Icon from "./Icon.jsx";

const NAV = [
  ["dashboard", "Dashboard", "grid"],
  ["compose", "Compose", "send"],
  ["accounts", "Accounts", "user"],
];

export default function Layout({ route, onNavigate, user, onLogout, children }) {
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark"><Icon name="mail" size={20} /></span>
          <div>
            <strong>Email Tracker</strong>
            <small>Send. Track. Learn.</small>
          </div>
        </div>
        <nav className="nav">
          {NAV.map(([key, label, icon]) => (
            <button key={key} className={`nav-item ${route === key ? "active" : ""}`} onClick={() => onNavigate(key)}>
              <Icon name={icon} /> {label}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <span className="muted-light">Signed in as <b>{user}</b></span>
          <button className="nav-item" onClick={onLogout}><Icon name="logout" /> Sign out</button>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
