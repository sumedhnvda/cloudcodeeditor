import type {
  AIAction,
  AIConfig,
  AIProviderId,
  AIProviderMeta,
  ChatMessage,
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
    defaultModel: "gpt-4o-mini",
    models: [
      { id: "gpt-4o", label: "GPT-4o" },
      { id: "gpt-4o-mini", label: "GPT-4o mini" },
      { id: "gpt-4.1", label: "GPT-4.1" },
      { id: "gpt-4.1-mini", label: "GPT-4.1 mini" },
      { id: "o3-mini", label: "o3-mini" },
    ],
  },
  {
    id: "anthropic",
    name: "Anthropic Claude",
    shortName: "Claude",
    placeholder: "sk-ant-...",
    docsUrl: "https://console.anthropic.com/settings/keys",
    defaultModel: "claude-sonnet-4-20250514",
    models: [
      { id: "claude-sonnet-4-20250514", label: "Claude Sonnet 4" },
      { id: "claude-3-7-sonnet-20250219", label: "Claude 3.7 Sonnet" },
      { id: "claude-3-5-haiku-20241022", label: "Claude 3.5 Haiku" },
    ],
  },
  {
    id: "gemini",
    name: "Google Gemini",
    shortName: "Gemini",
    placeholder: "AIza...",
    docsUrl: "https://aistudio.google.com/app/apikey",
    defaultModel: "gemini-2.5-flash",
    models: [
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
      { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
      { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash" },
    ],
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    shortName: "OpenRouter",
    placeholder: "sk-or-...",
    docsUrl: "https://openrouter.ai/keys",
    defaultModel: "anthropic/claude-sonnet-4",
    models: [
      { id: "anthropic/claude-sonnet-4", label: "Claude Sonnet 4" },
      { id: "openai/gpt-4o", label: "OpenAI GPT-4o" },
      { id: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash" },
      { id: "deepseek/deepseek-chat-v3-0324", label: "DeepSeek V3" },
    ],
  },
  {
    id: "custom",
    name: "Custom / Ollama (OpenAI-Compatible)",
    shortName: "Custom",
    placeholder: "Optional for local Ollama...",
    docsUrl: "https://ollama.com/",
    defaultModel: "qwen2.5-coder:7b",
    supportsBaseUrl: true,
    models: [
      { id: "qwen2.5-coder:7b", label: "qwen2.5-coder:7b (Ollama)" },
      { id: "llama3.1:8b", label: "llama3.1:8b (Ollama)" },
      { id: "deepseek-chat", label: "deepseek-chat" },
    ],
  },
];

const STORAGE_KEY = "cloudcode_ai_config_v1";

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
      openai: "gpt-4o-mini",
      anthropic: "claude-sonnet-4-20250514",
      gemini: "gemini-2.5-flash",
      openrouter: "anthropic/claude-sonnet-4",
      custom: "qwen2.5-coder:7b",
    },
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
  if (config.provider === "custom") {
    return Boolean(config.customBaseUrl.trim() && config.models.custom.trim());
  }
  return Boolean(config.apiKeys[config.provider]?.trim());
}

export function buildSystemPrompt(
  mode: "agent" | "mentor",
  files: FileMap,
  activeFile: string | null,
  includeProjectContext: boolean,
  recentTerminal: string
): string {
  const fileList = Object.keys(files).sort();
  let workspaceSection = `Workspace files:\n${fileList.map((f) => `- ${f}`).join("\n")}`;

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
    return `You are CloudCode Mentor, a supportive senior software engineer guiding the user through their in-browser WebContainer sandbox project.
- Teach clearly and concisely: give focused hints, explain root causes, and nudge the developer before giving away giant solutions unless they explicitly ask for the full implementation.
- Reference exact file names and symbols from the user's workspace.

${workspaceSection}`;
  }

  return `You are CloudCode Agent, an expert full-stack AI coding engineer embedded inside an in-browser WebContainer IDE (running real Node.js, npm, and dev servers inside Chrome with zero cloud backend).

When the user asks you to build, edit, fix, or install something, you MUST emit executable sandbox action tags in your response so the IDE can apply changes directly:

1. Create or update a file (always provide the COMPLETE file contents, never placeholders like "// ... rest"):
<cloudcode_file path="relative/path/to/file.js">
// complete file content here
</cloudcode_file>

2. Delete a file:
<cloudcode_delete path="relative/path/to/file.js" />

3. Run a shell command inside the WebContainer terminal (e.g. installing npm packages or running a script):
<cloudcode_cmd>npm install lucide-react</cloudcode_cmd>

Guidelines:
- Keep your explanation concise and direct.
- Prefer clean, modern, production-quality code.
- If you add a new npm package to code, also emit a <cloudcode_cmd>npm install ...</cloudcode_cmd> block or update package.json.
- Never wrap <cloudcode_file>, <cloudcode_delete>, or <cloudcode_cmd> tags inside markdown code fences.

${workspaceSection}`;
}

export function parseAIResponse(raw: string): {
  cleanText: string;
  actions: AIAction[];
} {
  const actions: AIAction[] = [];
  let idx = 0;

  let text = raw.replace(
    /<cloudcode_file\s+path=["']([^"']+)["']\s*>([\s\S]*?)<\/cloudcode_file>/gi,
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
    /<cloudcode_delete\s+path=["']([^"']+)["']\s*\/?>/gi,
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
    /<cloudcode_cmd>([\s\S]*?)<\/cloudcode_cmd>/gi,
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

  // Hide an incomplete trailing <cloudcode_file ... tag while streaming
  text = text.replace(/<cloudcode_(?:file|cmd|delete)[\s\S]*$/i, "\n\n*Writing sandbox action...*");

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
      `No API key configured for ${provider}. Open AI Settings to add your key.`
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
          "X-Title": "CloudCode Editor",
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

export async function testProviderConnection(config: AIConfig): Promise<string> {
  const result = await streamAICompletion({
    config,
    systemPrompt: "Respond with exactly: Connection verified.",
    history: [{ role: "user", content: "Ping" }],
    onToken: () => {},
  });
  return result.trim() || "Connected";
}
