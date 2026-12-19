import React, { useState } from "react";
import {
  Check,
  Copy,
  Loader2,
  PlugZap,
  Server,
  ShieldCheck,
  Terminal,
  Unplug,
  X,
} from "lucide-react";
import {
  remoteCheckHealth,
  type RemoteServerConfig,
  type RemoteServerHealth,
} from "../services/remoteLinux";

interface RemoteServerModalProps {
  open: boolean;
  config: RemoteServerConfig;
  connectedHealth: RemoteServerHealth | null;
  onClose: () => void;
  onConnect: (cfg: RemoteServerConfig, health: RemoteServerHealth) => void;
  onDisconnect: () => void;
}

export const RemoteServerModal: React.FC<RemoteServerModalProps> = ({
  open,
  config,
  connectedHealth,
  onClose,
  onConnect,
  onDisconnect,
}) => {
  const [url, setUrl] = useState(config.url);
  const [token, setToken] = useState(config.token);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setUrl(config.url || "http://127.0.0.1:8787");
      setToken(config.token || "");
      setError(null);
    }
  }, [open, config]);

  if (!open) return null;

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://code.sumedhnavuda.com";

  const agentStartCmd = `curl -fsSL ${origin}/code0-agent.mjs -o code0-agent.mjs && node code0-agent.mjs --dir .`;
  const sshTunnelCmd = `ssh -L 8787:127.0.0.1:8787 user@your-linux-server`;

  const copyText = (id: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim() || !token.trim()) {
      setError("Enter both the Agent URL and Access Token.");
      return;
    }
    setConnecting(true);
    setError(null);
    try {
      const nextCfg = { url: url.trim(), token: token.trim() };
      const health = await remoteCheckHealth(nextCfg);
      onConnect(nextCfg, health);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not reach Code0 agent on that URL."
      );
    } finally {
      setConnecting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal w-full max-w-2xl bg-[#121622] border border-white/10 rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
              <Server className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Connect Remote Linux Server (BYO Server / SSH)
              </h2>
              <p className="text-xs text-slate-400">
                Code directly on your own VPS, EC2, homelab, or local Linux box
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/[0.07]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto">
          {connectedHealth && (
            <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-200">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  Connected to {connectedHealth.hostname} ({connectedHealth.platform}/
                  {connectedHealth.arch})
                </div>
                <p className="text-[11px] font-mono text-emerald-200/80 truncate">
                  {connectedHealth.cwd} • {connectedHealth.toolchains.slice(0, 8).join(", ")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onDisconnect();
                  onClose();
                }}
                className="ide-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-medium shrink-0"
              >
                <Unplug className="w-3.5 h-3.5" />
                Disconnect
              </button>
            </div>
          )}

          {/* Setup steps */}
          <div className="rounded-xl bg-[#0b0e16] border border-white/[0.07] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Terminal className="w-3.5 h-3.5 text-indigo-400" />
              2-Step Zero-Dependency SSH Setup (Runs on Any Linux Server)
            </div>

            <div className="space-y-1.5">
              <p className="text-[11.5px] text-slate-400">
                <span className="text-indigo-300 font-semibold">Step 1.</span>{" "}
                SSH into your Linux server with local port forwarding (keeps traffic 100% encrypted over SSH — no public ports needed):
              </p>
              <div className="flex items-center justify-between gap-2 bg-[#141824] border border-white/[0.06] rounded-lg px-3 py-2">
                <code className="text-[11.5px] font-mono text-cyan-300 overflow-x-auto">
                  {sshTunnelCmd}
                </code>
                <button
                  type="button"
                  onClick={() => copyText("ssh", sshTunnelCmd)}
                  className="ide-btn p-1 rounded text-slate-400 hover:text-slate-100 shrink-0"
                  title="Copy command"
                >
                  {copiedId === "ssh" ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11.5px] text-slate-400">
                <span className="text-indigo-300 font-semibold">Step 2.</span>{" "}
                Start the lightweight single-file Code0 agent in your project folder (requires only Node.js 18+):
              </p>
              <div className="flex items-center justify-between gap-2 bg-[#141824] border border-white/[0.06] rounded-lg px-3 py-2">
                <code className="text-[11.5px] font-mono text-emerald-300 overflow-x-auto">
                  {agentStartCmd}
                </code>
                <button
                  type="button"
                  onClick={() => copyText("agent", agentStartCmd)}
                  className="ide-btn p-1 rounded text-slate-400 hover:text-slate-100 shrink-0"
                  title="Copy command"
                >
                  {copiedId === "agent" ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-start gap-2 text-[11px] text-slate-400 pt-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                You can also connect directly via HTTPS / Tailscale / Cloudflare
                Tunnel (e.g.{" "}
                <code className="text-slate-300">
                  https://xxxx.trycloudflare.com
                </code>
                ). Code0 never relays your server traffic through any cloud.
              </span>
            </div>
          </div>

          {/* Connection form */}
          <form onSubmit={handleConnect} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11.5px] font-medium text-slate-400 mb-1.5">
                  Agent Endpoint URL
                </label>
                <input
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="http://127.0.0.1:8787"
                  className="w-full bg-[#0b0e16] border border-white/10 focus:border-indigo-500/70 rounded-lg px-3 py-2 text-xs font-mono text-slate-100 outline-none"
                />
              </div>

              <div>
                <label className="block text-[11.5px] font-medium text-slate-400 mb-1.5">
                  Access Token (printed by agent)
                </label>
                <input
                  type="password"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Paste agent token..."
                  autoComplete="off"
                  className="w-full bg-[#0b0e16] border border-white/10 focus:border-indigo-500/70 rounded-lg px-3 py-2 text-xs font-mono text-slate-100 outline-none"
                />
              </div>
            </div>

            {error && (
              <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-200">
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="ide-btn px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-white/[0.07]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={connecting}
                className="ide-btn inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-medium bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold disabled:opacity-50"
              >
                {connecting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <PlugZap className="w-3.5 h-3.5" />
                )}
                Connect to Linux Server
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
