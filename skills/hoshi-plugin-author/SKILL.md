---
name: hoshi-plugin-author
description: 为星奈（Hoshi）插件工坊编写、校验并发布 schemaVersion 1 的插件，覆盖工具、界面与事件三类插件。用户要求新建插件、改插件清单、提交插件 PR 或排查插件安装失败时使用。
---

# 星奈插件作者

先读 `protocol/plugin.schema.json`、`AGENTS.md` 和 `references/api.md`。仓库只接受 `schemaVersion: 1`，旧格式一律拒绝。

## 流程

1. 选类型：工具插件、界面插件、事件插件，可组合。
2. 用 CLI 从模板创建：`node packages/cli/bin/hoshi-plugin.mjs create <id> --type tool|ui|event`。
3. 只改 `plugins/<id>/` 内文件；`id` 必须与目录名一致，小写字母/数字/`_`/`-`，不得以 `mcp_` 开头。
4. 实现：
   - 工具：`src/index.js` 导出 `execute(toolId, args, ctx)`，返回字符串。
   - 事件：`src/index.js` 导出 `onEvent(event, payload, ctx)`，3 秒内完成，错误只记日志。
   - 界面：`ui/index.html` 只引用同目录 `.js`/`.css`，通过 `window.parent.postMessage` 调宿主方法（参考 `plugins/sticky_notes/ui/app.js`）。
5. 校验并构建：`node packages/cli/bin/hoshi-plugin.mjs validate && node packages/cli/bin/hoshi-plugin.mjs build --all`。
6. 递增 `version`（`x.y.z`），提交 `src/`、`dist/` 与界面文件。`main` 的 `registry.json` 由 CI 生成，不要手改。
7. 向用户给出安装地址：
   - 分支：`https://github.com/TsukimiAI/hoshi-plugins/tree/<branch>/plugins/<id>`
   - PR：`https://github.com/TsukimiAI/hoshi-plugins/pull/<number>`

## 约束

- 权限最小化，实际用到的宿主能力才声明：`storage`、`notify`、`openExternal`、`pickFiles`、`listApps`、`events`、`ui`、`network`。未声明调用会被宿主拒绝，返回 `permission_denied:<permission>`。
- 声明 `ui` 贡献必须带 `ui` 权限；声明 `events` 贡献必须带 `events` 权限与 `entry`；声明工具必须带 `entry`。
- 工具全名 `<插件id>__<工具id>` 不能与内置冲突（`canvas_`、`web_`、`mcp_`、`wechat_` 前缀及内置工具名）。
- 清单不接受 `claude`、`plugins`、`tool`、`ui`、`commands` 等旧字段；不要为旧配置保留兼容分支。
- CI 不执行插件代码：不要在插件里写安装脚本，也不要在 CI 里执行 `dist`。
- 密钥类配置使用 `type: "password"` 或 `secret: true`，界面 `config.get` 不会返回密钥字段。
- 不编造宿主不存在的 API；需要新能力先改协议与桌面端桥接。
