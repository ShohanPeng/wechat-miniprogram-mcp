import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./server/create-server.js";

async function main() {
  const { server, sessionManager } = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);

  const shutdown = async () => {
    await sessionManager.closeAll();
    await server.close();
    process.exit(0);
  };

  process.on("SIGINT", () => {
    shutdown().catch(() => process.exit(1));
  });
  process.on("SIGTERM", () => {
    shutdown().catch(() => process.exit(1));
  });
}

main().catch((error) => {
  process.stderr.write(`Failed to start MCP server: ${String(error)}\n`);
  process.exit(1);
});
