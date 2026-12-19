import type {
  AIAction,
  AIConfig,
  AIProviderId,
  AIProviderMeta,
  ChatMessage,
  DiscoveredModel,
  FileMap,
} from "../types";
import { normalizePath } from "../utils/fileUtils";

export const AI_PROVIDERS: AIProviderMeta[] = [
  {
    id: "openai",
    name: "OpenAI",
    shortName: "OpenAI",
    placeholder: "sk-...",
    docsUrl: "https://platform.openai.com/api-keys",
  },
  {
    id: "anthropic",
    name: "Anthropic Claude",
    shortName: "Claude",
    placeholder: "sk-ant-...",
    docsUrl: "https://console.anthropic.com/settings/keys",
  },
  {
    id: "gemini",
    name: "Google Gemini",
    shortName: "Gemini",
    placeholder: "AIza...",
    docsUrl: "https://aistudio.google.com/app/apikey",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    shortName: "OpenRouter",
    placeholder: "sk-or-...",
    docsUrl: "https://openrouter.ai/keys",
  },
  {
    id: "custom",
    name: "Custom / Ollama (OpenAI-Compatible)",
    shortName: "Custom",
    placeholder: "Optional for local Ollama...",
    docsUrl: "https://ollama.com/",
    supportsBaseUrl: true,
  },
];

const STORAGE_KEY = "code0_ai_config_v2";

export function getDefaultAIConfig(): AIConfig {
  return {
    provider: "openai",
    apiKeys: {
      openai: "",
      anthropic: "",
      gemini: "",
      openrouter: "",
      custom: "",
    },
    models: {
      openai: "",
      anthropic: "",
      gemini: "",
      openrouter: "",
      custom: "",
    },
    discoveredModels: {},
    customBaseUrl: "http://localhost:11434/v1",
    mode: "agent",
    autoApply: false,
    includeProjectContext: true,
  };
}

export function loadAIConfig(): AIConfig {
  const defaults = getDefaultAIConfig();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AIConfig>;
    return {
      ...defaults,
      ...parsed,
      apiKeys: { ...defaults.apiKeys, ...(parsed.apiKeys ?? {}) },
      models: { ...defaults.models, ...(parsed.models ?? {}) },
      discoveredModels: parsed.discoveredModels ?? {},
    };
  } catch {
    return defaults;
  }
}

export function saveAIConfig(config: AIConfig): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

export function clearStoredAIKeys(): AIConfig {
  const clean = getDefaultAIConfig();
  localStorage.removeItem(STORAGE_KEY);
  return clean;
}

export function isProviderConfigured(config: AIConfig): boolean {
  const hasModel = Boolean(config.models[config.provider]?.trim());
  if (!hasModel) return false;
  if (config.provider === "custom") {
    return Boolean(config.customBaseUrl.trim());
  }
  return Boolean(config.apiKeys[config.provider]?.trim());
}

// ---------------------------------------------------------------------------
// Live API Key Verification & Model Discovery (Zero Hardcoded Model Lists)
// ---------------------------------------------------------------------------
const NON_CODING_PATTERNS = [
  /whisper/i,
  /\btts\b/i,
  /dall-e/i,
  /embedding/i,
  /moderation/i,
  /transcribe/i,
  /realtime/i,
  /\baudio\b/i,
  /\bimage\b/i,
  /imagen/i,
  /\bveo\b/i,
  /\bsora\b/i,
  /babbage/i,
  /davinci/i,
  /\baqa\b/i,
  /search-preview/i,
];

function scoreCodingRelevance(id: string): number {
  const lower = id.toLowerCase();
  if (/codex|coder|sonnet|opus|pro\b|gpt-5|gpt-4\.1|gpt-4o|o3|o4|deepseek-r1|deepseek-v3|qwen.*coder/.test(lower)) {
    return 3;
  }
  if (/claude|gemini|gpt-4|o1|deepseek|qwen|llama|mistral|devstral/.test(lower)) {
    return 2;
  }
  return 1;
}

function isChatOrCodingModel(id: string): boolean {
  return !NON_CODING_PATTERNS.some((re) => re.test(id));
}

export async function verifyAndFetchModels(
  provider: AIProviderId,
  apiKey: string,
  customBaseUrl = ""
): Promise<DiscoveredModel[]> {
  const trimmedKey = apiKey.trim();

  if (provider !== "custom" && !trimmedKey) {
    throw new Error("Please enter an API key first.");
  }

  if (provider === "openai") {
    const res = await fetch("https://api.openai.com/v1/models", {
      headers: { Authorization: `Bearer ${trimmedKey}` },
    });
    if (!res.ok) {
      const msg = await res.text().catch(() => res.statusText);
      throw new Error(`OpenAI verification failed (${res.status}): ${msg.slice(0, 220)}`);
    }
    const json = (await res.json()) as {
      data?: Array<{ id: string; created?: number }>;
    };
    const raw = json.data ?? [];
    const filtered = raw
      .filter((m) => m.id && isChatOrCodingModel(m.id))
      .map<DiscoveredModel>((m) => ({
        id: m.id,
        label: m.id,
        codingPriority: scoreCodingRelevance(m.id),
      }))
      .sort((a, b) => {
        const diff = (b.codingPriority ?? 0) - (a.codingPriority ?? 0);
        if (diff !== 0) return diff;
        return a.id.localeCompare(b.id);
      });
    if (filtered.length === 0) {
      throw new Error("Key verified, but no chat/coding models were returned.");
    }
    return filtered;
  }

  if (provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/models?limit=100", {
      headers: {
        "x-api-key": trimmedKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
    });
    if (!res.ok) {
      const msg = await res.text().catch(() => res.statusText);
      throw new Error(`Anthropic verification failed (${res.status}): ${msg.slice(0, 220)}`);
    }
    const json = (await res.json()) as {
      data?: Array<{ id: string; display_name?: string }>;
    };
    const list = (json.data ?? []).map<DiscoveredModel>((m) => ({
      id: m.id,
      label: m.display_name ? `${m.display_name} (${m.id})` : m.id,
      codingPriority: scoreCodingRelevance(m.id),
    }));
    if (list.length === 0) {
      throw new Error("Key verified, but Anthropic returned no models.");
    }
    return list;
  }

  if (provider === "gemini") {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
        trimmedKey
      )}&pageSize=100`
    );
    if (!res.ok) {
      const msg = await res.text().catch(() => res.statusText);
      throw new Error(`Gemini verification failed (${res.status}): ${msg.slice(0, 220)}`);
    }
    const json = (await res.json()) as {
      models?: Array<{
        name: string;
        displayName?: string;
        inputTokenLimit?: number;
        supportedGenerationMethods?: string[];
      }>;
    };
    const list = (json.models ?? [])
      .filter(
        (m) =>
          m.supportedGenerationMethods?.includes("generateContent") &&
          isChatOrCodingModel(m.name)
      )
      .map<DiscoveredModel>((m) => {
        const cleanId = m.name.replace(/^models\//, "");
        return {
          id: cleanId,
          label: m.displayName ? `${m.displayName} (${cleanId})` : cleanId,
          contextLength: m.inputTokenLimit,
          codingPriority: scoreCodingRelevance(cleanId),
        };
      })
      .sort((a, b) => {
        const diff = (b.codingPriority ?? 0) - (a.codingPriority ?? 0);
        if (diff !== 0) return diff;
        return b.id.localeCompare(a.id);
      });
    if (list.length === 0) {
      throw new Error("Key verified, but no Gemini generateContent models were found.");
    }
    return list;
  }

  if (provider === "openrouter") {
    // 1. Verify the key itself via OpenRouter auth/key
    const authRes = await fetch("https://openrouter.ai/api/v1/auth/key", {
      headers: { Authorization: `Bearer ${trimmedKey}` },
    });
    if (!authRes.ok) {
      const msg = await authRes.text().catch(() => authRes.statusText);
      throw new Error(`OpenRouter key invalid (${authRes.status}): ${msg.slice(0, 200)}`);
    }
    // 2. Fetch live catalog from OpenRouter
    const res = await fetch("https://openrouter.ai/api/v1/models", {
      headers: { Authorization: `Bearer ${trimmedKey}` },
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch OpenRouter models (${res.status})`);
    }
    const json = (await res.json()) as {
      data?: Array<{ id: string; name?: string; context_length?: number }>;
    };
    const list = (json.data ?? [])
      .filter((m) => m.id && isChatOrCodingModel(m.id))
      .map<DiscoveredModel>((m) => ({
        id: m.id,
        label: m.name ? `${m.name}` : m.id,
        contextLength: m.context_length,
        codingPriority: scoreCodingRelevance(m.id),
      }))
      .sort((a, b) => {
        const diff = (b.codingPriority ?? 0) - (a.codingPriority ?? 0);
        if (diff !== 0) return diff;
        return a.id.localeCompare(b.id);
      });
    if (list.length === 0) {
      throw new Error("Key verified, but OpenRouter returned no models.");
    }
    return list;
  }

  // Custom / Ollama OpenAI-compatible endpoint
  const base = customBaseUrl.trim().replace(/\/+$/, "");
  if (!base) {
    throw new Error("Please enter the Base URL (e.g. http://localhost:11434/v1).");
  }
  const headers: Record<string, string> = {};
  if (trimmedKey) headers.Authorization = `Bearer ${trimmedKey}`;

  const res = await fetch(`${base}/models`, { headers });
  if (!res.ok) {
    const msg = await res.text().catch(() => res.statusText);
    throw new Error(`Endpoint verification failed (${res.status}): ${msg.slice(0, 220)}`);
  }
  const json = (await res.json()) as {
    data?: Array<{ id: string }>;
    models?: Array<{ name?: string; id?: string }>;
  };

  const rawItems =
    json.data?.map((m) => m.id) ??
    json.models?.map((m) => m.id ?? m.name ?? "") ??
    [];

  const list = rawItems
    .filter((id): id is string => Boolean(id) && isChatOrCodingModel(id))
    .map<DiscoveredModel>((id) => ({
      id,
      label: id,
      codingPriority: scoreCodingRelevance(id),
    }))
    .sort((a, b) => (b.codingPriority ?? 0) - (a.codingPriority ?? 0));

  if (list.length === 0) {
    throw new Error("Connected to endpoint, but no models were listed at /models.");
  }
  return list;
}

export function buildSystemPrompt(
  mode: "agent" | "mentor",
  files: FileMap,
  activeFile: string | null,
  includeProjectContext: boolean,
  recentTerminal: string,
  runtimeContext = "Browser Sandbox (WebContainer Node.js v24 + Python 3.12 Pyodide + SQLite 3 + Ruby 3.3 + PHP 8 + Lua 5.4 WASM)"
): string {
  const fileList = Object.keys(files).sort();
  let workspaceSection = `Active runtime: ${runtimeContext}\nWorkspace files:\n${fileList
    .map((f) => `- ${f}`)
    .join("\n")}`;

  if (includeProjectContext) {
    let budget = 28000;
    const ordered = activeFile
      ? [activeFile, ...fileList.filter((f) => f !== activeFile)]
      : fileList;

    const snippets: string[] = [];
    for (const filePath of ordered) {
      const content = files[filePath] ?? "";
      if (content.length + 100 > budget) continue;
      budget -= content.length + 100;
      snippets.push(`### File: ${filePath}\n\`\`\`\n${content}\n\`\`\``);
    }
    workspaceSection += `\n\nCurrent file contents:\n${snippets.join("\n\n")}`;
  } else if (activeFile && files[activeFile] !== undefined) {
    workspaceSection += `\n\nActive file (${activeFile}):\n\`\`\`\n${files[activeFile].slice(0, 12000)}\n\`\`\``;
  }

  if (recentTerminal.trim()) {
    workspaceSection += `\n\nRecent terminal output:\n\`\`\`\n${recentTerminal.slice(-2500)}\n\`\`\``;
  }

  if (mode === "mentor") {
    return `You are Code0 Mentor, a supportive senior software engineer guiding the user through their Code0 workspace.
- Teach clearly and concisely: give focused hints, explain root causes, and nudge the developer before giving away giant solutions unless they explicitly ask for the full implementation.
- Reference exact file names and symbols from the user's workspace.

${workspaceSection}`;
  }

  return `You are Code0 Agent, an expert full-stack AI coding engineer embedded inside Code0 IDE.

When the user asks you to build, edit, fix, or install something, you MUST emit executable action tags in your response so Code0 can apply changes directly:

1. Create or update a file (always provide the COMPLETE file contents, never placeholders like "// ... rest"):
<code0_file path="relative/path/to/file.js">
// complete file content here
</code0_file>

2. Delete a file:
<code0_delete path="relative/path/to/file.js" />

3. Run a shell command in the active terminal (or "pip install <pkg>" for Python WASM):
<code0_cmd>npm install lucide-react</code0_cmd>

Guidelines:
- Keep your explanation concise and direct.
- Prefer clean, modern, production-quality code.
- Never wrap <code0_file>, <code0_delete>, or <code0_cmd> tags inside markdown code fences.

${workspaceSection}`;
}

export function parseAIResponse(raw: string): {
  cleanText: string;
  actions: AIAction[];
} {
  const actions: AIAction[] = [];
  let idx = 0;

  let text = raw.replace(
    /<(?:code0|cloudcode)_file\s+path=["']([^"']+)["']\s*>([\s\S]*?)<\/(?:code0|cloudcode)_file>/gi,
    (_match, path: string, content: string) => {
      const normalized = normalizePath(path);
      const cleanedContent = content.replace(/^\r?\n/, "").replace(/\r?\n$/, "");
      actions.push({
        id: `act-file-${idx++}-${normalized}`,
        type: "write_file",
        path: normalized,
        content: cleanedContent,
      });
      return "";
    }
  );

  text = text.replace(
    /<(?:code0|cloudcode)_delete\s+path=["']([^"']+)["']\s*\/?>/gi,
    (_match, path: string) => {
      const normalized = normalizePath(path);
      actions.push({
        id: `act-del-${idx++}-${normalized}`,
        type: "delete_file",
        path: normalized,
      });
      return "";
    }
  );

  text = text.replace(
    /<(?:code0|cloudcode)_cmd>([\s\S]*?)<\/(?:code0|cloudcode)_cmd>/gi,
    (_match, cmd: string) => {
      const trimmed = cmd.trim();
      if (trimmed) {
        actions.push({
          id: `act-cmd-${idx++}`,
          type: "run_command",
          command: trimmed,
        });
      }
      return "";
    }
  );

  text = text.replace(
    /<(?:code0|cloudcode)_(?:file|cmd|delete)[\s\S]*$/i,
    "\n\n*Writing workspace action...*"
  );

  return {
    cleanText: text.replace(/\n{3,}/g, "\n\n").trim(),
    actions,
  };
}

interface StreamOptions {
  config: AIConfig;
  systemPrompt: string;
  history: Pick<ChatMessage, "role" | "content">[];
  onToken: (fullText: string) => void;
  signal?: AbortSignal;
}

export async function streamAICompletion({
  config,
  systemPrompt,
  history,
  onToken,
  signal,
}: StreamOptions): Promise<string> {
  const provider: AIProviderId = config.provider;
  const apiKey = config.apiKeys[provider]?.trim() ?? "";
  const model = config.models[provider]?.trim() ?? "";

  if (provider !== "custom" && !apiKey) {
    throw new Error(
      `No API key configured for ${provider}. Open AI Settings to add and verify your key.`
    );
  }
  if (!model) {
    throw new Error(
      `No model selected for ${provider}. Open AI Settings, verify your key, and pick a model.`
    );
  }

  if (provider === "anthropic") {
    return streamAnthropic({ apiKey, model, systemPrompt, history, onToken, signal });
  }

  if (provider === "gemini") {
    return streamGemini({ apiKey, model, systemPrompt, history, onToken, signal });
  }

  const baseUrl =
    provider === "openai"
      ? "https://api.openai.com/v1"
      : provider === "openrouter"
      ? "https://openrouter.ai/api/v1"
      : config.customBaseUrl.replace(/\/+$/, "");

  const extraHeaders: Record<string, string> =
    provider === "openrouter"
      ? {
          "HTTP-Referer": window.location.origin,
          "X-Title": "Code0 IDE",
        }
      : {};

  return streamOpenAICompatible({
    baseUrl,
    apiKey,
    model,
    systemPrompt,
    history,
    extraHeaders,
    onToken,
    signal,
  });
}

async function streamOpenAICompatible({
  baseUrl,
  apiKey,
  model,
  systemPrompt,
  history,
  extraHeaders,
  onToken,
  signal,
}: {
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  history: Pick<ChatMessage, "role" | "content">[];
  extraHeaders?: Record<string, string>;
  onToken: (fullText: string) => void;
  signal?: AbortSignal;
}): Promise<string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(extraHeaders ?? {}),
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers,
    signal,
    body: JSON.stringify({
      model,
      stream: true,
      messages: [
        { role: "system", content: systemPrompt },
        ...history.map((m) => ({ role: m.role, content: m.content })),
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(`API error (${res.status}): ${errText.slice(0, 280)}`);
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error("Response stream unavailable");

  const decoder = new TextDecoder();
  let buffer = "";
  let accumulated = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (payload === "[DONE]") continue;
      try {
        const json = JSON.parse(payload);
        const delta = json.choices?.[0]?.delta?.content;
        if (typeof delta === "string") {
          accumulated += delta;
          onToken(accumulated);
        }
      } catch {
        // Ignore partial chunk
      }
    }
  }

  return accumulated;
}

async function streamAnthropic({
  apiKey,
  model,
  systemPrompt,
  history,
  onToken,
  signal,
}: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  history: Pick<ChatMessage, "role" | "content">[];
  onToken: (fullText: string) => void;
  signal?: AbortSignal;
}): Promise<string> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      stream: true,
      system: systemPrompt,
      messages: history.map((m) => ({ role: m.role, content: m.content })),
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(`Anthropic error (${res.status}): ${errText.slice(0, 280)}`);
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error("Response stream unavailable");

  const decoder = new TextDecoder();
  let buffer = "";
  let accumulated = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      try {
        const json = JSON.parse(payload);
        if (json.type === "content_block_delta" && json.delta?.text) {
          accumulated += json.delta.text;
          onToken(accumulated);
        }
      } catch {
        // Ignore non-JSON lines
      }
    }
  }

  return accumulated;
}

async function streamGemini({
  apiKey,
  model,
  systemPrompt,
  history,
  onToken,
  signal,
}: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  history: Pick<ChatMessage, "role" | "content">[];
  onToken: (fullText: string) => void;
  signal?: AbortSignal;
}): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: history.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(`Gemini error (${res.status}): ${errText.slice(0, 280)}`);
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error("Response stream unavailable");

  const decoder = new TextDecoder();
  let buffer = "";
  let accumulated = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      try {
        const json = JSON.parse(payload);
        const parts = json.candidates?.[0]?.content?.parts ?? [];
        for (const p of parts) {
          if (typeof p.text === "string") {
            accumulated += p.text;
            onToken(accumulated);
          }
        }
      } catch {
        // Ignore partial chunk
      }
    }
  }

  return accumulated;
}
