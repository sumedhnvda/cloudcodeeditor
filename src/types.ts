export interface FileNode {
  name: string;
  path: string;
  type: "file" | "directory";
  children?: FileNode[];
}

export type FileMap = Record<string, string>;

export type SandboxStatus =
  | "idle"
  | "booting"
  | "mounting"
  | "ready"
  | "unsupported"
  | "error";

export interface RunningServer {
  port: number;
  url: string;
}

export interface StarterTemplate {
  id: string;
  name: string;
  description: string;
  badge: string;
  defaultOpenFile: string;
  installRequired?: boolean;
  startCommand?: string;
  files: FileMap;
}

export type AIProviderId =
  | "openai"
  | "anthropic"
  | "gemini"
  | "openrouter"
  | "custom";

export interface DiscoveredModel {
  id: string;
  label: string;
  contextLength?: number;
  codingPriority?: number;
}

export interface AIProviderMeta {
  id: AIProviderId;
  name: string;
  shortName: string;
  placeholder: string;
  docsUrl: string;
  supportsBaseUrl?: boolean;
}

export interface AIConfig {
  provider: AIProviderId;
  apiKeys: Record<AIProviderId, string>;
  models: Record<AIProviderId, string>;
  discoveredModels: Partial<Record<AIProviderId, DiscoveredModel[]>>;
  customBaseUrl: string;
  mode: "agent" | "mentor";
  autoApply: boolean;
  includeProjectContext: boolean;
}

export type AIAction =
  | {
      id: string;
      type: "write_file";
      path: string;
      content: string;
      applied?: boolean;
    }
  | {
      id: string;
      type: "delete_file";
      path: string;
      applied?: boolean;
    }
  | {
      id: string;
      type: "run_command";
      command: string;
      executed?: boolean;
      running?: boolean;
    };

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  actions?: AIAction[];
  isStreaming?: boolean;
  error?: string;
}

export interface EditorCursor {
  line: number;
  column: number;
}
