import Icon from "./Icon.jsx";

export default function TrackingBanner({ status, loading, onRecheck }) {
  if (!status && loading) return <div className="banner banner-info"><Icon name="refresh" /><span>Checking your tracking address...</span></div>;
  if (!status) return null;
  const ok = status.ok;
  return (
    <div className={`banner ${ok ? "banner-ok" : "banner-warn"}`}>
      <Icon name={ok ? "check" : "alert"} />
      <div className="banner-text">
        <strong>{ok ? "Tracking is ready" : "Opens and clicks may not be recorded"}</strong>
        <span>{status.message}</span>
        <code>{status.publicUrl}</code>
      </div>
      <button className="btn btn-secondary btn-sm" onClick={onRecheck} disabled={loading}>{loading ? "Checking..." : "Re-check"}</button>
    </div>
  );
}
