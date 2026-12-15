# hoshi-plugins

星奈（Hoshi）官方插件仓库。所有插件遵循 `schemaVersion: 1` 协议，支持三类插件：

- 工具插件：通过 `contributes.tools` 向桌面端模型注册工具。
- 界面插件：通过 `contributes.ui` 提供 `workbench.rail` 或 `pet.dock` 的 iframe 界面。
- 事件插件：通过 `contributes.events` 订阅 `app.ready`、`chat.user_message`、`chat.assistant_reply`、`memory.written`。

## 目录

- `protocol/plugin.schema.json`：协议唯一机器可读定义。
- `packages/sdk`：`definePlugin`、类型、模拟 ctx、界面桥接客户端。
- `packages/cli`：`create`、`build`、`validate`、`registry`。
- `plugins/<id>/`：官方示例插件。
- `templates/`：三类插件模板。
- `skills/hoshi-plugin-author/`：作者指引与 API 参考。
- `registry.json`：仅 `main` 分支生成，含插件摘要与每个文件的 SHA-256。

## 安装地址

桌面端设置 →「插件工坊」只接受本仓库地址：

- 分支或标签：`https://github.com/TsukimiAI/hoshi-plugins/tree/<branch-or-tag>/plugins/<id>`
- PR：`https://github.com/TsukimiAI/hoshi-plugins/pull/<number>`

`main` 分支安装为正式版，并核对 `registry.json` 中的文件哈希；其他分支与 PR 标记为「预览版」，安装时记录实际 commit SHA 和本地计算的哈希。安装器不会执行仓库里的任何构建或安装脚本，`dist/` 必须提交。

## 作者流程

```bash
node packages/cli/bin/hoshi-plugin.mjs create my_plugin --type tool
# 编辑 plugins/my_plugin
node packages/cli/bin/hoshi-plugin.mjs validate
node packages/cli/bin/hoshi-plugin.mjs build --all
```

详细规范见 [skills/hoshi-plugin-author/SKILL.md](skills/hoshi-plugin-author/SKILL.md) 与 [AGENTS.md](AGENTS.md)。
