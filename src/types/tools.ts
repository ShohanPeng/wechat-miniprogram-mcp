import type { ConnectionOptions } from "./connection.js";

export interface BaseToolInput {
  connection?: ConnectionOptions;
}

export interface NavigateInput extends BaseToolInput {
  url: string;
}

export interface CloseSessionInput {
  sessionId: string;
}

export interface CallInput extends BaseToolInput {
  method: string;
  args?: unknown[];
  data?: unknown;
}

export interface SelectorInput extends BaseToolInput {
  selector: string;
  withWxml?: boolean;
}

export interface WaitElementInput extends SelectorInput {
  timeout?: number;
}

export interface TimeoutInput extends BaseToolInput {
  timeout: number;
}

export interface DataInput extends BaseToolInput {
  path?: string;
  data?: Record<string, unknown>;
}

export interface ScreenshotInput extends BaseToolInput {
  path?: string;
  fullPage?: boolean;
}

export interface ElementMethodInput extends BaseToolInput {
  elementId: string;
  method: string;
  args?: unknown[];
}

export interface ElementDataInput extends BaseToolInput {
  elementId: string;
  data?: Record<string, unknown>;
}

export interface ElementQueryInput extends BaseToolInput {
  elementId: string;
  selector: string;
}

export interface ElementInputInput extends BaseToolInput {
  elementId: string;
  value: string;
}

export interface ElementScrollInput extends BaseToolInput {
  elementId: string;
  scrollTop: number;
  duration?: number;
}

