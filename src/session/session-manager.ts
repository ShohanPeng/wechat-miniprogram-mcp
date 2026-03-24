import { randomUUID } from "node:crypto";
import {
  connectToMiniProgram,
  type MiniProgram,
  type MiniProgramElement,
  type MiniProgramPage,
} from "../adapters/automator.js";
import type { ConnectionOptions, SessionInfo } from "../types/connection.js";

interface SessionRecord extends SessionInfo {
  app: MiniProgram;
}

interface ElementRecord {
  sessionId: string;
  element: MiniProgramElement;
  selector?: string;
  parentElementId?: string;
}

export class SessionManager {
  private readonly sessions = new Map<string, SessionRecord>();
  private readonly elements = new Map<string, ElementRecord>();
  private readonly defaultIdleTimeoutMs: number;

  constructor(defaultIdleTimeoutMs = this.readIdleTimeout()) {
    this.defaultIdleTimeoutMs = defaultIdleTimeoutMs;
  }

  private readIdleTimeout(): number {
    const raw = process.env.WEAPP_MCP_SESSION_IDLE_TIMEOUT_MS;
    if (!raw) return 15 * 60 * 1000;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : 15 * 60 * 1000;
  }

  async ensureConnection(options?: ConnectionOptions): Promise<SessionInfo> {
    this.cleanupIdleSessions();
    const connection: ConnectionOptions = { mode: "auto", ...options };

    if (connection.sessionId && this.sessions.has(connection.sessionId)) {
      this.touch(connection.sessionId);
      return this.toSessionInfo(this.sessions.get(connection.sessionId)!);
    }

    const app = await connectToMiniProgram(connection);
    const id = connection.sessionId ?? randomUUID();
    const now = Date.now();
    const record: SessionRecord = {
      id,
      mode: connection.mode ?? "auto",
      createdAt: now,
      updatedAt: now,
      projectPath: connection.projectPath,
      wsEndpoint: connection.wsEndpoint,
      app,
    };
    this.sessions.set(id, record);
    return this.toSessionInfo(record);
  }

  listSessions(): SessionInfo[] {
    this.cleanupIdleSessions();
    return [...this.sessions.values()].map((session) => this.toSessionInfo(session));
  }

  async closeSession(sessionId: string): Promise<boolean> {
    const session = this.sessions.get(sessionId);
    if (!session) return false;
    if (typeof session.app?.close === "function") {
      await session.app.close();
    }
    this.sessions.delete(sessionId);
    for (const [id, record] of this.elements.entries()) {
      if (record.sessionId === sessionId) this.elements.delete(id);
    }
    return true;
  }

  async closeAll(): Promise<void> {
    const ids = [...this.sessions.keys()];
    for (const id of ids) {
      await this.closeSession(id);
    }
  }

  getSession(sessionId: string): SessionRecord {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error(`session not found: ${sessionId}`);
    this.touch(sessionId);
    return session;
  }

  async getCurrentPage(connection?: ConnectionOptions): Promise<{ sessionId: string; page: MiniProgramPage }> {
    const session = await this.resolveSession(connection);
    if (typeof session.app.currentPage !== "function") {
      throw new Error("currentPage is unavailable on this automator version");
    }
    const page = await session.app.currentPage();
    if (!page) throw new Error("no active page");
    return { sessionId: session.id, page };
  }

  registerElement(
    sessionId: string,
    element: MiniProgramElement,
    meta?: { selector?: string; parentElementId?: string },
  ): string {
    const id = randomUUID();
    this.elements.set(id, {
      sessionId,
      element,
      selector: meta?.selector,
      parentElementId: meta?.parentElementId,
    });
    return id;
  }

  getElement(elementId: string): {
    sessionId: string;
    element: MiniProgramElement;
    selector?: string;
    parentElementId?: string;
  } {
    const record = this.elements.get(elementId);
    if (!record) throw new Error(`element not found: ${elementId}`);
    this.touch(record.sessionId);
    return record;
  }

  private async resolveSession(connection?: ConnectionOptions): Promise<SessionRecord> {
    if (connection?.sessionId && this.sessions.has(connection.sessionId)) {
      return this.getSession(connection.sessionId);
    }
    const info = await this.ensureConnection(connection);
    return this.getSession(info.id);
  }

  private touch(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.updatedAt = Date.now();
    }
  }

  private cleanupIdleSessions(): void {
    if (this.defaultIdleTimeoutMs <= 0) return;
    const now = Date.now();
    for (const session of this.sessions.values()) {
      if (now - session.updatedAt > this.defaultIdleTimeoutMs) {
        this.closeSession(session.id).catch(() => undefined);
      }
    }
  }

  private toSessionInfo(session: SessionRecord): SessionInfo {
    return {
      id: session.id,
      mode: session.mode,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      projectPath: session.projectPath,
      wsEndpoint: session.wsEndpoint,
    };
  }
}
