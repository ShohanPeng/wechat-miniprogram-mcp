import { createServer } from "../src/server/create-server.js";

async function run() {
  const { server, sessionManager } = createServer();
  try {
    const tools = (server as unknown as { _registeredTools?: Map<string, unknown> })._registeredTools;
    console.log(
      JSON.stringify(
        {
          ok: true,
          toolCount: tools?.size ?? "unknown",
          tools: tools ? [...tools.keys()] : [],
        },
        null,
        2,
      ),
    );
  } finally {
    await sessionManager.closeAll();
    await server.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
