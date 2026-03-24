import { describe, expect, it } from "vitest";
import { createServer } from "../src/server/create-server.js";

describe("createServer", () => {
  it("registers tool surface", async () => {
    const { server, sessionManager } = createServer();
    try {
      const tools = (server as any)._registeredTools;
      expect(tools).toBeDefined();
      const names = Array.isArray(tools)
        ? tools.map((it: any) => it?.name).filter(Boolean)
        : tools instanceof Map
          ? [...tools.keys()]
          : Object.keys(tools ?? {});
      expect(names).toContain("mp_ensureConnection");
      expect(names).toContain("page_getElement");
      expect(names).toContain("element_tap");
      expect(names).toContain("record_listOperations");
      expect(names).toContain("record_start");
      expect(names).toContain("record_stop");
      expect(names).toContain("replay_run");
      expect(names).toContain("record_export");
      expect(names).toContain("record_import");
    } finally {
      await sessionManager.closeAll();
      await server.close();
    }
  });
});
