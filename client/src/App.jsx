import { useState } from "react";
import Accounts from "./Accounts.jsx";
import Compose from "./Compose.jsx";
import Dashboard from "./Dashboard.jsx";

const TABS = [
  ["dashboard", "Dashboard"],
  ["compose", "Compose"],
  ["accounts", "Accounts"],
];

export default function App() {
  const [tab, setTab] = useState("dashboard");
  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <span className="logo">Email Tracker</span>
          <nav>
            {TABS.map(([key, label]) => (
              <button key={key} className={`tab ${tab === key ? "active" : ""}`} onClick={() => setTab(key)}>
                {label}
              </button>
            ))}
          </nav>
        </div>
      </header>
      <main className="container">
        {tab === "dashboard" && <Dashboard />}
        {tab === "compose" && <Compose />}
        {tab === "accounts" && <Accounts />}
      </main>
    </>
  );
}
