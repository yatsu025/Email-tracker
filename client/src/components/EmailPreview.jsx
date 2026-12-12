import { useState } from "react";
import Icon from "./Icon.jsx";

const wrap = (html) =>
  `<!doctype html><html><head><meta charset="utf-8"><base target="_blank"><style>body{margin:16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1f2937;word-wrap:break-word}img{max-width:100%}</style></head><body>${html}</body></html>`;

export default function EmailPreview({ preview, from, to, subject }) {
  const [tab, setTab] = useState("preview");
  const [device, setDevice] = useState("desktop");
  const { loading, data, error } = preview;

  return (
    <section className="card preview-card">
      <div className="preview-head">
        <div className="tabs">
          <button className={`tab ${tab === "preview" ? "active" : ""}`} onClick={() => setTab("preview")}>Preview</button>
          <button className={`tab ${tab === "links" ? "active" : ""}`} onClick={() => setTab("links")}>
            Tracked links{data ? ` (${data.links.length})` : ""}
          </button>
        </div>
        {tab === "preview" && (
          <div className="segmented">
            <button className={device === "desktop" ? "active" : ""} onClick={() => setDevice("desktop")} aria-label="Desktop"><Icon name="monitor" size={16} /></button>
            <button className={device === "mobile" ? "active" : ""} onClick={() => setDevice("mobile")} aria-label="Mobile"><Icon name="phone" size={16} /></button>
          </div>
        )}
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {!data && !error && <div className="preview-empty">{loading ? "Building preview..." : "Start typing your message and a live preview will appear here."}</div>}

      {data && tab === "preview" && (
        <div className={`mail-frame ${device}`}>
          <div className="mail-meta">
            <div><span>From</span>{from || "-"}</div>
            <div><span>To</span>{to || "-"}</div>
            <div><span>Subject</span><b>{subject || "(no subject)"}</b></div>
          </div>
          <iframe title="Email preview" sandbox="" srcDoc={wrap(data.html)} />
          <p className="muted preview-note">Links and the open pixel are disabled in this preview, so looking at it never counts as an open or a click.</p>
        </div>
      )}

      {data && tab === "links" && (
        <div className="links-panel">
          {data.links.length === 0 ? (
            <div className="alert alert-info">No links found. Add a link starting with https:// to enable click tracking.</div>
          ) : (
            <>
              <p className="muted">Every link below will be replaced by a tracking link. Recipients still land on the original address.</p>
              {data.links.map((link, index) => (
                <div className="link-row" key={link.trackingUrl}>
                  <span className="link-index">{index + 1}</span>
                  <div>
                    <div className="link-label">Original link (where the person lands)</div>
                    <div className="link-url">{link.url}</div>
                    <div className="link-label">Tracked as</div>
                    <div className="link-url mono">{link.trackingUrl}</div>
                  </div>
                </div>
              ))}
            </>
          )}
          {data.skipped.length > 0 && <p className="muted">Not tracked: {data.skipped.join(", ")}</p>}
          <div className="alert alert-success">An invisible 1x1 image is added at the end so opens can be counted.</div>
        </div>
      )}
    </section>
  );
}
