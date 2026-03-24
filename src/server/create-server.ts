import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { OperationLog } from "../recording/operation-log.js";
import { SessionManager } from "../session/session-manager.js";
import { registerTools } from "../tools/register-tools.js";

export function createServer() {
  const server = new McpServer({
    name: "wechat-miniprogram-mcp",
    version: "0.1.0",
  });

  const sessionManager = new SessionManager();
  const operationLog = new OperationLog();
  registerTools(server, sessionManager, operationLog);

  return {
    server,
    sessionManager,
    operationLog,
  };
}
