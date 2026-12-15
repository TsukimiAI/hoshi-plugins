# hoshi-plugins 作者约束

- 插件清单必须是 `schemaVersion: 1`，字段以 `protocol/plugin.schema.json` 为准，不接受旧版清单。
- 目录名必须等于 `plugin.json` 的 `id`：小写字母、数字、`_`、`-`，且不得以 `mcp_` 开头。
- `contributes` 至少声明 `tools`、`ui`、`events` 之一；声明 `ui` 必须含 `ui` 权限，声明 `events` 必须含 `events` 权限；声明工具或事件必须提供 `entry`。
- 工具全名为 `<插件id>__<工具id>`，禁止与内置前缀 `canvas_`、`web_`、`mcp_`、`wechat_` 及内置工具名冲突。
- `entry` 与界面 `entry` 必须是插件目录内的相对路径；入口文件必须提交在 `dist/` 或插件目录内，用户安装时不运行构建脚本。
- 权限按最小化声明：`storage`、`notify`、`openExternal`、`pickFiles`、`listApps`、`events`、`ui`、`network`。未声明权限的宿主调用会被拒绝并返回 `permission_denied`。
- 事件钩子只读：`onEvent(event, payload, ctx)`，单事件 3 秒超时，失败只记日志，不影响主流程。
- 界面 iframe 只能通过 `postMessage` 调用宿主方法：`config.get`、`storage.get/set`、`notify`、`tools.invoke`、`events.subscribe`。禁止在界面里内联脚本（CSP 为 `script-src 'self'`），请使用独立 `.js` 文件。
- 插件主入口导出（CommonJS）：
  - `execute(toolId, args, ctx)`：工具插件调用，返回字符串。
  - `onEvent(event, payload, ctx)`：事件插件调用。
- `ctx` 提供 `config`、`storage.get/set`、`notify`、`openExternal`、`listApps`、`pick`；文件写入仅允许在插件自身目录内，网络隔离不是 OS 沙箱，请勿把插件当作安全边界。
- CI 不执行插件代码，只做静态校验、构建一致性与 registry 生成；禁止在插件中依赖仓库外的安装脚本。
- 修改插件后必须递增 `version`（`x.y.z`），并在 PR 中运行 `node packages/cli/bin/hoshi-plugin.mjs validate` 与 `build`。
