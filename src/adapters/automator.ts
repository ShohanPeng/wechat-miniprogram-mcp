import automator from "miniprogram-automator";
import type { ConnectionOptions } from "../types/connection.js";

export type MiniProgram = any;
export type MiniProgramPage = any;
export type MiniProgramElement = any;

function normalizeWsEndpoint(options: ConnectionOptions): string | undefined {
  if (options.wsEndpoint) {
    return options.wsEndpoint;
  }
  if (typeof options.port === "number") {
    return `ws://127.0.0.1:${options.port}`;
  }
  return undefined;
}

export async function connectToMiniProgram(
  options: ConnectionOptions,
): Promise<MiniProgram> {
  const wsEndpoint = normalizeWsEndpoint(options);

  if (options.mode === "connect") {
    if (!wsEndpoint) {
      throw new Error("connect mode requires wsEndpoint or port");
    }
    return automator.connect({ wsEndpoint } as any);
  }

  if (options.mode === "launch") {
    if (!options.projectPath) {
      throw new Error("launch mode requires projectPath");
    }
    return automator.launch({
      projectPath: options.projectPath,
      cliPath: options.cliPath,
      cwd: options.cwd,
      args: options.args,
    } as any);
  }

  if (wsEndpoint) {
    return automator.connect({ wsEndpoint } as any);
  }

  if (options.projectPath) {
    return automator.launch({
      projectPath: options.projectPath,
      cliPath: options.cliPath,
      cwd: options.cwd,
      args: options.args,
    } as any);
  }

  throw new Error(
    "auto mode requires an existing session, wsEndpoint/port, or projectPath",
  );
}

export async function callPageMethod(
  page: MiniProgramPage,
  method: string,
  args: unknown[] = [],
): Promise<unknown> {
  const target = (page as Record<string, unknown>)[method];
  if (typeof target !== "function") {
    throw new Error(`page method not found: ${method}`);
  }
  return Reflect.apply(target, page, args);
}

export async function callElementMethod(
  element: MiniProgramElement,
  method: string,
  args: unknown[] = [],
): Promise<unknown> {
  const target = (element as Record<string, unknown>)[method];
  if (typeof target !== "function") {
    throw new Error(`element method not found: ${method}`);
  }
  return Reflect.apply(target, element, args);
}
