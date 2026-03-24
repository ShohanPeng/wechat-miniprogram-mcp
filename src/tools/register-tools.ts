import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { callElementMethod, callPageMethod } from "../adapters/automator.js";
import { OperationLog } from "../recording/operation-log.js";
import { SessionManager } from "../session/session-manager.js";
import { asToolContent, toErrorMessage } from "./helpers.js";

const connectionSchema = z
  .object({
    mode: z.enum(["auto", "connect", "launch"]).optional(),
    sessionId: z.string().optional(),
    account: z.string().optional(),
    ticket: z.string().optional(),
    wsEndpoint: z.string().optional(),
    projectPath: z.string().optional(),
    cwd: z.string().optional(),
    cliPath: z.string().optional(),
    args: z.array(z.string()).optional(),
    port: z.number().optional(),
    timeout: z.number().optional(),
    autoClose: z.boolean().optional(),
    trustProject: z.boolean().optional(),
  })
  .optional();

function withSafeHandler(handler: (args: any) => Promise<unknown>) {
  return async (args: any) => {
    try {
      return asToolContent(await handler(args));
    } catch (error) {
      return {
        isError: true,
        content: [{ type: "text" as const, text: toErrorMessage(error) }],
      };
    }
  };
}

export function registerTools(
  server: McpServer,
  sessionManager: SessionManager,
  operationLog: OperationLog,
): void {
  const appendEvent = (
    tool: string,
    sessionId: string | undefined,
    payload: Record<string, unknown>,
  ) => {
    operationLog.append({ timestamp: Date.now(), tool, sessionId, payload });
  };

  server.registerTool(
    "mp_ensureConnection",
    {
      description: "Ensure a WeChat DevTools automation session exists.",
      inputSchema: { connection: connectionSchema },
    },
    withSafeHandler(async ({ connection }) => {
      const session = await sessionManager.ensureConnection(connection);
      appendEvent("mp_ensureConnection", session.id, { connection });
      return { ok: true, session };
    }),
  );

  server.registerTool(
    "mp_listSessions",
    { description: "List cached automation sessions." },
    withSafeHandler(async () => ({ ok: true, sessions: sessionManager.listSessions() })),
  );

  server.registerTool(
    "mp_closeSession",
    { description: "Close one session.", inputSchema: { sessionId: z.string() } },
    withSafeHandler(async ({ sessionId }) => ({
      ok: await sessionManager.closeSession(sessionId),
      sessionId,
    })),
  );

  server.registerTool(
    "mp_navigate",
    {
      description: "Navigate mini program page to a URL.",
      inputSchema: { connection: connectionSchema, url: z.string() },
    },
    withSafeHandler(async ({ connection, url }) => {
      const { sessionId, page } = await sessionManager.getCurrentPage(connection);
      const result = await callPageMethod(page, "goto", [url]);
      appendEvent("mp_navigate", sessionId, { connection, url });
      return { ok: true, sessionId, result };
    }),
  );

  server.registerTool(
    "mp_currentPage",
    { description: "Get current page metadata.", inputSchema: { connection: connectionSchema } },
    withSafeHandler(async ({ connection }) => {
      const { sessionId, page } = await sessionManager.getCurrentPage(connection);
      const path = await callPageMethod(page, "path");
      return { ok: true, sessionId, path };
    }),
  );

  server.registerTool(
    "mp_getLogs",
    { description: "Read console logs from current session.", inputSchema: { connection: connectionSchema } },
    withSafeHandler(async ({ connection }) => {
      const { sessionId, page } = await sessionManager.getCurrentPage(connection);
      const logs = await callPageMethod(page, "getConsoleLogs", []);
      return { ok: true, sessionId, logs };
    }),
  );

  server.registerTool(
    "mp_screenshot",
    {
      description: "Capture screenshot from current page.",
      inputSchema: {
        connection: connectionSchema,
        path: z.string().optional(),
        fullPage: z.boolean().optional(),
      },
    },
    withSafeHandler(async ({ connection, path, fullPage }) => {
      const { sessionId, page } = await sessionManager.getCurrentPage(connection);
      const result = await callPageMethod(page, "screenshot", [{ path, fullPage }]);
      appendEvent("mp_screenshot", sessionId, { connection, path, fullPage });
      return { ok: true, sessionId, result };
    }),
  );

  server.registerTool(
    "mp_callWx",
    {
      description: "Call wx API in mini program context.",
      inputSchema: { connection: connectionSchema, method: z.string(), args: z.array(z.unknown()).optional() },
    },
    withSafeHandler(async ({ connection, method, args }) => {
      const { sessionId, page } = await sessionManager.getCurrentPage(connection);
      const result = await callPageMethod(page, "callWxMethod", [method, ...(args ?? [])]);
      appendEvent("mp_callWx", sessionId, { connection, method, args });
      return { ok: true, sessionId, result };
    }),
  );

  server.registerTool(
    "page_callMethod",
    {
      description: "Call an arbitrary page method.",
      inputSchema: { connection: connectionSchema, method: z.string(), args: z.array(z.unknown()).optional() },
    },
    withSafeHandler(async ({ connection, method, args }) => {
      const { sessionId, page } = await sessionManager.getCurrentPage(connection);
      const result = await callPageMethod(page, method, args ?? []);
      appendEvent("page_callMethod", sessionId, { connection, method, args });
      return { ok: true, sessionId, result };
    }),
  );

  server.registerTool(
    "page_getData",
    { description: "Get page data.", inputSchema: { connection: connectionSchema, path: z.string().optional() } },
    withSafeHandler(async ({ connection, path }) => {
      const { sessionId, page } = await sessionManager.getCurrentPage(connection);
      const data = path ? await callPageMethod(page, "data", [path]) : await callPageMethod(page, "data", []);
      return { ok: true, sessionId, data };
    }),
  );

  server.registerTool(
    "page_setData",
    {
      description: "Set page data.",
      inputSchema: { connection: connectionSchema, data: z.record(z.string(), z.unknown()) },
    },
    withSafeHandler(async ({ connection, data }) => {
      const { sessionId, page } = await sessionManager.getCurrentPage(connection);
      const result = await callPageMethod(page, "setData", [data]);
      appendEvent("page_setData", sessionId, { connection, data });
      return { ok: true, sessionId, result };
    }),
  );

  server.registerTool(
    "page_getElement",
    {
      description: "Query one element from current page.",
      inputSchema: { connection: connectionSchema, selector: z.string(), withWxml: z.boolean().optional() },
    },
    withSafeHandler(async ({ connection, selector, withWxml }) => {
      const { sessionId, page } = await sessionManager.getCurrentPage(connection);
      const element = await callPageMethod(page, "$", [selector]);
      if (!element) throw new Error(`element not found: ${selector}`);
      const elementId = sessionManager.registerElement(sessionId, element, { selector });
      const wxml = withWxml ? await callElementMethod(element, "wxml") : undefined;
      appendEvent("page_getElement", sessionId, {
        connection,
        selector,
        withWxml,
        elementId,
      });
      return { ok: true, sessionId, elementId, selector, wxml };
    }),
  );

  server.registerTool(
    "page_getElements",
    {
      description: "Query multiple elements from current page.",
      inputSchema: { connection: connectionSchema, selector: z.string() },
    },
    withSafeHandler(async ({ connection, selector }) => {
      const { sessionId, page } = await sessionManager.getCurrentPage(connection);
      const elements = (await callPageMethod(page, "$$", [selector])) as unknown[];
      const ids = elements.map((element) =>
        sessionManager.registerElement(sessionId, element, { selector }),
      );
      appendEvent("page_getElements", sessionId, {
        connection,
        selector,
        count: ids.length,
        elementIds: ids,
      });
      return { ok: true, sessionId, selector, elementIds: ids };
    }),
  );

  server.registerTool(
    "page_waitElement",
    {
      description: "Wait for one element to appear.",
      inputSchema: { connection: connectionSchema, selector: z.string(), timeout: z.number().optional() },
    },
    withSafeHandler(async ({ connection, selector, timeout }) => {
      const { sessionId, page } = await sessionManager.getCurrentPage(connection);
      const element = await callPageMethod(page, "waitFor", [selector, timeout]);
      const elementId = sessionManager.registerElement(sessionId, element, { selector });
      appendEvent("page_waitElement", sessionId, {
        connection,
        selector,
        timeout,
        elementId,
      });
      return { ok: true, sessionId, selector, elementId };
    }),
  );

  server.registerTool(
    "page_waitTimeout",
    {
      description: "Wait by timeout in current page context.",
      inputSchema: { connection: connectionSchema, timeout: z.number() },
    },
    withSafeHandler(async ({ connection, timeout }) => {
      const { sessionId, page } = await sessionManager.getCurrentPage(connection);
      await callPageMethod(page, "waitForTimeout", [timeout]);
      appendEvent("page_waitTimeout", sessionId, { connection, timeout });
      return { ok: true, sessionId, timeout };
    }),
  );

  server.registerTool(
    "element_callMethod",
    {
      description: "Call arbitrary element method.",
      inputSchema: { connection: connectionSchema, elementId: z.string(), method: z.string(), args: z.array(z.unknown()).optional() },
    },
    withSafeHandler(async ({ elementId, method, args }) => {
      const { sessionId, element, selector, parentElementId } = sessionManager.getElement(elementId);
      const result = await callElementMethod(element, method, args ?? []);
      appendEvent("element_callMethod", sessionId, {
        elementId,
        selector,
        parentElementId,
        method,
        args,
      });
      return { ok: true, sessionId, result };
    }),
  );

  const registerElementReadTool = (name: string, method: string) => {
    server.registerTool(
      name,
      {
        description: `${method} from element.`,
        inputSchema: { connection: connectionSchema, elementId: z.string() },
      },
      withSafeHandler(async ({ elementId }) => {
        const { sessionId, element } = sessionManager.getElement(elementId);
        const result = await callElementMethod(element, method, []);
        return { ok: true, sessionId, result };
      }),
    );
  };

  registerElementReadTool("element_getAttributes", "attributes");
  registerElementReadTool("element_getBoundingClientRect", "boundingClientRect");
  registerElementReadTool("element_getData", "data");
  registerElementReadTool("element_getStyles", "styles");
  registerElementReadTool("element_getWxml", "wxml");

  server.registerTool(
    "element_getInnerElement",
    {
      description: "Query one inner element.",
      inputSchema: { connection: connectionSchema, elementId: z.string(), selector: z.string() },
    },
    withSafeHandler(async ({ elementId, selector }) => {
      const { sessionId, element } = sessionManager.getElement(elementId);
      const inner = await callElementMethod(element, "$", [selector]);
      const innerId = sessionManager.registerElement(sessionId, inner, {
        selector,
        parentElementId: elementId,
      });
      appendEvent("element_getInnerElement", sessionId, {
        elementId,
        selector,
        innerElementId: innerId,
      });
      return { ok: true, sessionId, elementId: innerId, selector };
    }),
  );

  server.registerTool(
    "element_getInnerElements",
    {
      description: "Query all inner elements.",
      inputSchema: { connection: connectionSchema, elementId: z.string(), selector: z.string() },
    },
    withSafeHandler(async ({ elementId, selector }) => {
      const { sessionId, element } = sessionManager.getElement(elementId);
      const inners = (await callElementMethod(element, "$$", [selector])) as unknown[];
      const elementIds = inners.map((inner) =>
        sessionManager.registerElement(sessionId, inner, {
          selector,
          parentElementId: elementId,
        }),
      );
      appendEvent("element_getInnerElements", sessionId, {
        elementId,
        selector,
        elementIds,
      });
      return { ok: true, sessionId, elementIds, selector };
    }),
  );

  server.registerTool(
    "element_input",
    {
      description: "Input text into element.",
      inputSchema: { connection: connectionSchema, elementId: z.string(), value: z.string() },
    },
    withSafeHandler(async ({ elementId, value }) => {
      const { sessionId, element, selector, parentElementId } = sessionManager.getElement(elementId);
      const result = await callElementMethod(element, "input", [value]);
      appendEvent("element_input", sessionId, {
        elementId,
        selector,
        parentElementId,
        value,
      });
      return { ok: true, sessionId, result };
    }),
  );

  server.registerTool(
    "element_scrollTo",
    {
      description: "Scroll element to top.",
      inputSchema: {
        connection: connectionSchema,
        elementId: z.string(),
        scrollTop: z.number(),
        duration: z.number().optional(),
      },
    },
    withSafeHandler(async ({ elementId, scrollTop, duration }) => {
      const { sessionId, element, selector, parentElementId } = sessionManager.getElement(elementId);
      const result = await callElementMethod(element, "scrollTo", [scrollTop, duration]);
      appendEvent("element_scrollTo", sessionId, {
        elementId,
        selector,
        parentElementId,
        scrollTop,
        duration,
      });
      return { ok: true, sessionId, result };
    }),
  );

  server.registerTool(
    "element_setData",
    {
      description: "Set element data.",
      inputSchema: { connection: connectionSchema, elementId: z.string(), data: z.record(z.string(), z.unknown()) },
    },
    withSafeHandler(async ({ elementId, data }) => {
      const { sessionId, element, selector, parentElementId } = sessionManager.getElement(elementId);
      const result = await callElementMethod(element, "setData", [data]);
      appendEvent("element_setData", sessionId, {
        elementId,
        selector,
        parentElementId,
        data,
      });
      return { ok: true, sessionId, result };
    }),
  );

  server.registerTool(
    "element_tap",
    {
      description: "Tap on element.",
      inputSchema: { connection: connectionSchema, elementId: z.string() },
    },
    withSafeHandler(async ({ elementId }) => {
      const { sessionId, element, selector, parentElementId } = sessionManager.getElement(elementId);
      const result = await callElementMethod(element, "tap", []);
      appendEvent("element_tap", sessionId, { elementId, selector, parentElementId });
      return { ok: true, sessionId, result };
    }),
  );

  server.registerTool(
    "record_start",
    {
      description: "Start recording operation events.",
      inputSchema: { clearBeforeStart: z.boolean().optional() },
    },
    withSafeHandler(async ({ clearBeforeStart }) => {
      operationLog.start(clearBeforeStart ?? true);
      return { ok: true, recording: operationLog.isRecording() };
    }),
  );

  server.registerTool(
    "record_stop",
    { description: "Stop recording and return captured events." },
    withSafeHandler(async () => {
      const events = operationLog.stop();
      return { ok: true, recording: operationLog.isRecording(), count: events.length, events };
    }),
  );

  server.registerTool(
    "record_listOperations",
    { description: "List collected operation logs for future replay." },
    withSafeHandler(async () => ({ ok: true, events: operationLog.list() })),
  );

  server.registerTool(
    "record_export",
    { description: "Export recorded events in a portable JSON payload." },
    withSafeHandler(async () => {
      const events = operationLog.list();
      return {
        ok: true,
        format: "weapp-mcp-recording/v1",
        count: events.length,
        exportedAt: Date.now(),
        events,
      };
    }),
  );

  server.registerTool(
    "record_import",
    {
      description: "Import recorded events (replace or append).",
      inputSchema: {
        events: z.array(
          z.object({
            timestamp: z.number(),
            tool: z.string(),
            sessionId: z.string().optional(),
            payload: z.record(z.string(), z.unknown()),
          }),
        ),
        mode: z.enum(["replace", "append"]).optional(),
      },
    },
    withSafeHandler(async ({ events, mode }) => {
      if ((mode ?? "replace") === "append") {
        operationLog.appendMany(events);
      } else {
        operationLog.replace(events);
      }
      return {
        ok: true,
        mode: mode ?? "replace",
        count: operationLog.list().length,
      };
    }),
  );

  server.registerTool(
    "replay_run",
    {
      description: "Replay previously recorded operations.",
      inputSchema: {
        events: z
          .array(
            z.object({
              timestamp: z.number(),
              tool: z.string(),
              sessionId: z.string().optional(),
              payload: z.record(z.string(), z.unknown()),
            }),
          )
          .optional(),
      },
    },
    withSafeHandler(async ({ events }) => {
      const sourceEvents = events ?? operationLog.list();
      const results: Array<Record<string, unknown>> = [];
      const elementSelectorMap = new Map<string, string>();
      const elementParentMap = new Map<string, string>();

      const resolveElementFromPayload = async (payload: Record<string, any>) => {
        const sourceElementId = String(payload.elementId ?? "");
        const selector = payload.selector ?? elementSelectorMap.get(sourceElementId);
        if (!selector) {
          throw new Error(`unable to resolve selector for elementId: ${sourceElementId}`);
        }
        const parentElementId = payload.parentElementId ?? elementParentMap.get(sourceElementId);
        const { page } = await sessionManager.getCurrentPage(payload.connection);
        let element: unknown;
        if (parentElementId) {
          const parentSelector = elementSelectorMap.get(String(parentElementId));
          if (!parentSelector) {
            throw new Error(
              `unable to resolve parent selector for elementId: ${sourceElementId}`,
            );
          }
          const parentElement = await callPageMethod(page, "$", [parentSelector]);
          if (!parentElement) {
            throw new Error(`parent element not found during replay: ${parentSelector}`);
          }
          element = await callElementMethod(parentElement, "$", [selector]);
        } else {
          element = await callPageMethod(page, "$", [selector]);
        }
        if (!element) {
          throw new Error(`element not found during replay: ${selector}`);
        }
        return { element, selector, sourceElementId };
      };

      for (const event of sourceEvents) {
        const payload = event.payload as Record<string, any>;
        try {
          if (event.tool === "mp_navigate") {
            const { page } = await sessionManager.getCurrentPage(payload.connection);
            await callPageMethod(page, "goto", [payload.url]);
            results.push({ tool: event.tool, ok: true });
            continue;
          }
          if (event.tool === "page_setData") {
            const { page } = await sessionManager.getCurrentPage(payload.connection);
            await callPageMethod(page, "setData", [payload.data ?? {}]);
            results.push({ tool: event.tool, ok: true });
            continue;
          }
          if (event.tool === "page_waitTimeout") {
            const { page } = await sessionManager.getCurrentPage(payload.connection);
            await callPageMethod(page, "waitForTimeout", [payload.timeout ?? 0]);
            results.push({ tool: event.tool, ok: true });
            continue;
          }
          if (event.tool === "mp_callWx") {
            const { page } = await sessionManager.getCurrentPage(payload.connection);
            await callPageMethod(page, "callWxMethod", [
              payload.method,
              ...((payload.args as unknown[]) ?? []),
            ]);
            results.push({ tool: event.tool, ok: true });
            continue;
          }
          if (event.tool === "page_callMethod") {
            const { page } = await sessionManager.getCurrentPage(payload.connection);
            await callPageMethod(page, payload.method, (payload.args as unknown[]) ?? []);
            results.push({ tool: event.tool, ok: true });
            continue;
          }
          if (event.tool === "page_getElement") {
            const { page } = await sessionManager.getCurrentPage(payload.connection);
            const selector = String(payload.selector ?? "");
            const element = await callPageMethod(page, "$", [selector]);
            if (!element) {
              throw new Error(`element not found during replay: ${selector}`);
            }
            const sourceElementId = String(payload.elementId ?? "");
            if (sourceElementId) {
              elementSelectorMap.set(sourceElementId, selector);
            }
            results.push({ tool: event.tool, ok: true, selector });
            continue;
          }
          if (event.tool === "page_waitElement") {
            const { page } = await sessionManager.getCurrentPage(payload.connection);
            const selector = String(payload.selector ?? "");
            await callPageMethod(page, "waitFor", [selector, payload.timeout]);
            const sourceElementId = String(payload.elementId ?? "");
            if (sourceElementId) {
              elementSelectorMap.set(sourceElementId, selector);
            }
            results.push({ tool: event.tool, ok: true, selector });
            continue;
          }
          if (event.tool === "element_getInnerElement") {
            const sourceElementId = String(payload.innerElementId ?? payload.elementId ?? "");
            const parentId = String(payload.elementId ?? "");
            const selector = String(payload.selector ?? "");
            if (sourceElementId) {
              elementSelectorMap.set(sourceElementId, selector);
            }
            if (sourceElementId && parentId) {
              elementParentMap.set(sourceElementId, parentId);
            }
            results.push({ tool: event.tool, ok: true, selector, parentElementId: parentId });
            continue;
          }
          if (event.tool === "element_getInnerElements") {
            const selector = String(payload.selector ?? "");
            const parentId = String(payload.elementId ?? "");
            const childIds = Array.isArray(payload.elementIds) ? payload.elementIds : [];
            for (const childId of childIds) {
              const id = String(childId);
              elementSelectorMap.set(id, selector);
              if (parentId) {
                elementParentMap.set(id, parentId);
              }
            }
            results.push({
              tool: event.tool,
              ok: true,
              selector,
              count: childIds.length,
              parentElementId: parentId,
            });
            continue;
          }

          if (event.tool === "element_tap") {
            const { element, selector } = await resolveElementFromPayload(payload);
            await callElementMethod(element, "tap", []);
            results.push({ tool: event.tool, ok: true, selector });
            continue;
          }
          if (event.tool === "element_input") {
            const { element, selector } = await resolveElementFromPayload(payload);
            await callElementMethod(element, "input", [payload.value ?? ""]);
            results.push({ tool: event.tool, ok: true, selector });
            continue;
          }
          if (event.tool === "element_setData") {
            const { element, selector } = await resolveElementFromPayload(payload);
            await callElementMethod(element, "setData", [payload.data ?? {}]);
            results.push({ tool: event.tool, ok: true, selector });
            continue;
          }
          if (event.tool === "element_scrollTo") {
            const { element, selector } = await resolveElementFromPayload(payload);
            await callElementMethod(element, "scrollTo", [
              payload.scrollTop ?? 0,
              payload.duration,
            ]);
            results.push({ tool: event.tool, ok: true, selector });
            continue;
          }
          if (event.tool === "element_callMethod") {
            const { element, selector } = await resolveElementFromPayload(payload);
            await callElementMethod(
              element,
              String(payload.method ?? ""),
              (payload.args as unknown[]) ?? [],
            );
            results.push({ tool: event.tool, ok: true, selector });
            continue;
          }

          results.push({
            tool: event.tool,
            ok: false,
            skipped: true,
            reason: "tool not yet replayable in v1",
          });
        } catch (error) {
          results.push({ tool: event.tool, ok: false, error: toErrorMessage(error) });
        }
      }

      return {
        ok: true,
        total: sourceEvents.length,
        replayed: results.filter((item) => item.ok === true).length,
        results,
      };
    }),
  );
}
