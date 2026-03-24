import { describe, expect, it } from "vitest";
import { OperationLog } from "../src/recording/operation-log.js";

describe("OperationLog", () => {
  it("appends and lists events", () => {
    const log = new OperationLog();
    log.start();
    log.append({
      timestamp: Date.now(),
      tool: "mp_ensureConnection",
      sessionId: "s1",
      payload: { mode: "auto" },
    });

    const events = log.list();
    expect(events).toHaveLength(1);
    expect(events[0]?.tool).toBe("mp_ensureConnection");
  });

  it("clears events", () => {
    const log = new OperationLog();
    log.start();
    log.append({
      timestamp: Date.now(),
      tool: "x",
      payload: {},
    });
    log.clear();
    expect(log.list()).toHaveLength(0);
  });

  it("does not append while recording is off", () => {
    const log = new OperationLog();
    log.append({ timestamp: Date.now(), tool: "x", payload: {} });
    expect(log.list()).toHaveLength(0);
  });

  it("replaces and appends many events", () => {
    const log = new OperationLog();
    log.replace([{ timestamp: 1, tool: "a", payload: {} }]);
    expect(log.list()).toHaveLength(1);
    log.appendMany([{ timestamp: 2, tool: "b", payload: {} }]);
    expect(log.list()).toHaveLength(2);
  });
});
