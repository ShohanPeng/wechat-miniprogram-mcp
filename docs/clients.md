# MCP 客户端配置示例

## Cursor

在 MCP 配置中添加：

```json
{
  "mcpServers": {
    "wechat-miniprogram-mcp": {
      "command": "node",
      "args": ["/absolute/path/to/wechat-miniprogram-mcp/dist/index.js"]
    }
  }
}
```

开发阶段可直接使用 `tsx`：

```json
{
  "mcpServers": {
    "wechat-miniprogram-mcp": {
      "command": "npx",
      "args": ["tsx", "/absolute/path/to/wechat-miniprogram-mcp/src/index.ts"]
    }
  }
}
```

## Codex / 其他 stdio MCP 客户端

只要支持 stdio 方式，指向同一个入口文件即可：

```bash
node /absolute/path/to/wechat-miniprogram-mcp/dist/index.js
```

## 调试建议

- 先调用 `mp_ensureConnection` 建立会话
- 再调用 `mp_listSessions` 确认会话可复用
- 页面元素操作前可用 `page_waitElement` 提高稳定性
