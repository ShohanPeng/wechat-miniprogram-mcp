export type ConnectionMode = "auto" | "connect" | "launch";

export interface ConnectionOptions {
  mode?: ConnectionMode;
  sessionId?: string;
  account?: string;
  ticket?: string;
  wsEndpoint?: string;
  projectPath?: string;
  cwd?: string;
  cliPath?: string;
  args?: string[];
  port?: number;
  timeout?: number;
  autoClose?: boolean;
  trustProject?: boolean;
}

export interface EnsureConnectionInput {
  connection?: ConnectionOptions;
}

export interface SessionInfo {
  id: string;
  mode: ConnectionMode;
  createdAt: number;
  updatedAt: number;
  projectPath?: string;
  wsEndpoint?: string;
}
