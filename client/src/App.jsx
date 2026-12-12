import { useCallback, useEffect, useState } from "react";
import { api, setUnauthorizedHandler } from "./api.js";
import Layout from "./components/Layout.jsx";
import { ToastProvider } from "./components/Toast.jsx";
import useTrackingStatus from "./hooks/useTrackingStatus.js";
import AccountsPage from "./pages/AccountsPage.jsx";
import ComposePage from "./pages/ComposePage.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";

const ROUTES = ["dashboard", "compose", "accounts"];
const readRoute = () => {
  const name = window.location.hash.replace(/^#\/?/, "");
  return ROUTES.includes(name) ? name : "dashboard";
};

function Shell({ user, onLogout }) {
  const [route, setRoute] = useState(readRoute);
  const tracking = useTrackingStatus();

  useEffect(() => {
    const onHash = () => setRoute(readRoute());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const navigate = (name) => {
    window.location.hash = `/${name}`;
  };

  return (
    <Layout route={route} onNavigate={navigate} user={user} onLogout={onLogout}>
      {route === "dashboard" && <DashboardPage tracking={tracking} />}
      {route === "compose" && <ComposePage tracking={tracking} />}
      {route === "accounts" && <AccountsPage />}
    </Layout>
  );
}

export default function App() {
  const [session, setSession] = useState({ status: "loading", user: "" });

  useEffect(() => {
    setUnauthorizedHandler(() => setSession({ status: "anonymous", user: "" }));
    api.me()
      .then((data) => setSession({ status: "authenticated", user: data.user }))
      .catch(() => setSession({ status: "anonymous", user: "" }));
  }, []);

  const logout = useCallback(async () => {
    await api.logout().catch(() => {});
    setSession({ status: "anonymous", user: "" });
  }, []);

  if (session.status === "loading") return <div className="splash">Loading...</div>;

  return (
    <ToastProvider>
      {session.status === "authenticated" ? (
        <Shell user={session.user} onLogout={logout} />
      ) : (
        <LoginPage onSuccess={(user) => setSession({ status: "authenticated", user })} />
      )}
    </ToastProvider>
  );
}
