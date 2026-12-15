# 插件 API 参考（schemaVersion 1）

## 清单字段

- `schemaVersion`：固定为 `1`。
- `id`：插件唯一标识，`^[a-z0-9][a-z0-9_-]{0,47}$`，不得以 `mcp_` 开头，必须等于目录名。
- `name` / `description` / `version`（`x.y.z`）/ `author`。
- `hoshi`： semver 范围，如 `>=1.0.0`、`^1.2.0`。
- `entry`：入口文件相对路径；声明工具或事件时必填，通常是 `dist/index.js`。
- `permissions`：`storage`、`notify`、`openExternal`、`pickFiles`、`listApps`、`events`、`ui`、`network` 的子集。
- `contributes`：
  - `tools: [{ id, description, parameters }]`，`parameters` 为 JSON Schema 对象；工具全名 `<插件id>__<工具id>`。
  - `ui: [{ id, slot, title, entry, icon?, width?, height? }]`；`slot` 为 `workbench.rail` 或 `pet.dock`；`width` 240-640，`height` 200-720。
  - `events: ["app.ready", "chat.user_message", "chat.assistant_reply", "memory.written"]`。
- `settings: [{ key, label, type, placeholder?, default?, required?, secret? }]`；`type` 为 `text`、`password`、`textarea`；`password` 自动视为密钥。

## 主入口（CommonJS）

```js
module.exports = {
  async execute(toolId, args, ctx) {
    return "字符串结果";
  },
  async onEvent(event, payload, ctx) {
    // 3 秒超时；只读钩子
  }
};
```

`ctx.config` 为合并默认值后的字符串配置；`ctx.storage` 读写插件独立 KV：`await ctx.storage.get(key)` 返回字符串或 `null`，`await ctx.storage.set(key, value)` 保存字符串或 JSON 值。其余能力按权限提供：

- `ctx.notify(title, body?)`：系统通知（`notify`）。
- `ctx.openExternal(url)`：用外部应用打开（`openExternal`）。
- `ctx.listApps()`：列出已安装应用（`listApps`）。
- `ctx.pick({ multiple, directories, filters })`：选择文件或目录（`pickFiles`）。
- 权限未声明时调用会被拒绝。

## 界面 iframe 桥

界面由宿主以 `hoshi-plugin://<pluginId>/<entry>` 提供，CSP：`default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'`。

请求格式：`window.parent.postMessage({ type: "hoshi:request", id, method, params }, "*")`。
响应：`{ type: "hoshi:response", id, ok, result | error }`。
事件推送：`{ type: "hoshi:event", event, payload }`，需先订阅。

可用方法：

| method | params | 要求 | 返回 |
| --- | --- | --- | --- |
| `config.get` | 无 | `ui` | 不含密钥的配置对象 |
| `storage.get` | `{ key }` | `ui` + `storage` | 字符串或 null |
| `storage.set` | `{ key, value }` | `ui` + `storage` | null |
| `notify` | `{ title, body? }` | `ui` + `notify` | null |
| `tools.invoke` | `{ toolId, args? }` | `ui` | 本插件某工具全名或短名，仅限本插件工具 |
| `events.subscribe` | `{ events: [...] }` | `ui` + `events` | 已订阅事件列表 |

权限不足时返回 `permission_denied:<permission>`；插件未启用时返回 `plugin_disabled`。

## 安装与更新

- 分支/标签 URL 或 PR URL 由桌面端主进程解析并下载文件清单，逐文件校验并写入插件目录。
- `main` 安装核对 `registry.json` 内每个文件的 SHA-256；分支与 PR 标记为预览版，安装记录写入 `userData/plugin-workshop.json`，支持更新（保留配置与上一版本备份）、回滚与卸载。
- 清单校验与运行细节以宿主 `packages/shared/src/plugin.ts` 与 `packages/agent/src/plugins/` 为准。
