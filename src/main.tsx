import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

if (window.location.pathname.startsWith("/webcontainer/connect/")) {
  // Official WebContainer multi-tab preview handshake endpoint
  const root = document.getElementById("root");
  if (root) {
    root.innerHTML = `<div style="font-family:Inter,system-ui,sans-serif;background:#0b0d12;color:#e2e8f0;height:100vh;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:8px;"><div style="font-size:14px;font-weight:600;">Connecting to Code0 Sandbox...</div><div style="font-size:12px;color:#94a3b8;">This tab will close automatically once connected.</div></div>`;
  }
  import("@webcontainer/api/connect")
    .then(({ setupConnect }) => {
      try {
        setupConnect();
      } catch (err) {
        if (root) {
          root.innerHTML = `<div style="font-family:Inter,system-ui,sans-serif;background:#0b0d12;color:#e2e8f0;height:100vh;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:10px;padding:24px;text-align:center;"><div style="font-size:15px;font-weight:600;">Could not attach to sandbox session</div><div style="font-size:12.5px;color:#94a3b8;max-width:420px;">${
            err instanceof Error ? err.message : String(err)
          }</div><a href="/" style="margin-top:8px;padding:8px 16px;border-radius:8px;background:#6366f1;color:#fff;text-decoration:none;font-size:13px;">Return to Code0</a></div>`;
        }
      }
    })
    .catch(() => {
      // Ignore load error
    });
} else {
  Promise.all([
    import("./services/monacoSetup"),
    import("./index.css"),
    import("./App"),
  ]).then(([{ initMonacoLocally }, , { default: App }]) => {
    initMonacoLocally();
    createRoot(document.getElementById("root")!).render(
      <StrictMode>
        <App />
      </StrictMode>
    );
  });
}
