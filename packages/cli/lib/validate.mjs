import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { spawnSync } from "node:child_process";

export const PERMISSIONS = ["storage", "notify", "openExternal", "pickFiles", "listApps", "events", "ui", "network"];
export const EVENTS = ["app.ready", "chat.user_message", "chat.assistant_reply", "memory.written"];
export const SLOTS = ["workbench.rail", "pet.dock"];
export const RESERVED_TOOL_PREFIXES = ["canvas_", "web_", "mcp_", "wechat_"];
export const RESERVED_TOOL_NAMES = new Set([
  "search_memory",
  "save_memory",
  "list_memory",
  "search_knowledge",
  "get_current_time",
  "remember",
  "recall",
  "forget"
]);

const ID_RE = /^(?!mcp_)[a-z0-9][a-z0-9_-]{0,47}$/;
const TOOL_ID_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;
const VERSION_RE = /^\d+\.\d+\.\d+$/;
const SETTING_KEY_RE = /^[A-Za-z0-9._-]{1,48}$/;
const HOSHI_RE = /^(\^|~|>=|<=|>|<|=)?\d+\.\d+\.\d+(?: (?:<=|>=|\^|~|>|<|=)?\d+\.\d+\.\d+)*$/;

export function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isSafeRelPath(value) {
  if (typeof value !== "string" || value.length === 0) return false;
  if (value.startsWith("/") || value.includes("\\") || value.includes("..") || value.includes("\0")) return false;
  return value.split("/").every((part) => part.length > 0 && part !== ".");
}

export function validateManifest(manifest) {
  const errors = [];
  const fail = (message) => errors.push(message);
  if (!isPlainObject(manifest)) return ["清单必须是 JSON 对象"];
  if (manifest.schemaVersion !== 1) fail("schemaVersion 必须为 1");
  if (typeof manifest.id !== "string" || !ID_RE.test(manifest.id)) {
    fail("id 必须匹配 ^[a-z0-9][a-z0-9_-]{0,47}$ 且不得以 mcp_ 开头");
  }
  if (typeof manifest.name !== "string" || manifest.name.length === 0 || manifest.name.length > 60) {
    fail("name 必须为 1-60 字符字符串");
  }
  if (typeof manifest.description !== "string" || manifest.description.length > 400) {
    fail("description 必须为不超过 400 字符的字符串");
  }
  if (typeof manifest.version !== "string" || !VERSION_RE.test(manifest.version)) {
    fail("version 必须为 x.y.z");
  }
  if (manifest.author !== undefined && (typeof manifest.author !== "string" || manifest.author.length > 80)) {
    fail("author 必须为不超过 80 字符的字符串");
  }
  if (manifest.hoshi !== undefined && (typeof manifest.hoshi !== "string" || !HOSHI_RE.test(manifest.hoshi))) {
    fail("hoshi 必须是合法的 semver 范围");
  }
  if (manifest.entry !== undefined && !isSafeRelPath(manifest.entry)) {
    fail("entry 必须是插件目录内的安全相对路径");
  }
  if (!Array.isArray(manifest.permissions)) {
    fail("permissions 必须是数组");
  } else {
    const seen = new Set();
    for (const permission of manifest.permissions) {
      if (!PERMISSIONS.includes(permission)) fail(`未知权限：${String(permission)}`);
      if (seen.has(permission)) fail(`权限重复：${String(permission)}`);
      seen.add(permission);
    }
  }
  if (!isPlainObject(manifest.contributes)) {
    fail("contributes 必须是对象");
    return errors;
  }
  const contributes = manifest.contributes;
  const tools = Array.isArray(contributes.tools) ? contributes.tools : [];
  const ui = Array.isArray(contributes.ui) ? contributes.ui : [];
  const events = Array.isArray(contributes.events) ? contributes.events : [];
  if (contributes.tools !== undefined && !Array.isArray(contributes.tools)) fail("contributes.tools 必须是数组");
  if (contributes.ui !== undefined && !Array.isArray(contributes.ui)) fail("contributes.ui 必须是数组");
  if (contributes.events !== undefined && !Array.isArray(contributes.events)) fail("contributes.events 必须是数组");
  if (tools.length === 0 && ui.length === 0 && events.length === 0) {
    fail("contributes 至少声明 tools、ui、events 之一");
  }
  if (tools.length > 16) fail("contributes.tools 最多 16 个");
  if (ui.length > 8) fail("contributes.ui 最多 8 个");
  if (tools.length > 0 || events.length > 0) {
    if (typeof manifest.entry !== "string" || manifest.entry.length === 0) {
      fail("声明工具或事件插件必须提供 entry");
    }
  }
  if (ui.length > 0) {
    if (!Array.isArray(manifest.permissions) || !manifest.permissions.includes("ui")) {
      fail("声明 contributes.ui 必须包含 ui 权限");
    }
  }
  if (events.length > 0) {
    if (!Array.isArray(manifest.permissions) || !manifest.permissions.includes("events")) {
      fail("声明 contributes.events 必须包含 events 权限");
    }
  }

  const toolIds = new Set();
  for (const tool of tools) {
    if (!isPlainObject(tool)) {
      fail("tools 条目必须是对象");
      continue;
    }
    if (typeof tool.id !== "string" || !TOOL_ID_RE.test(tool.id)) fail("工具 id 非法");
    if (typeof tool.description !== "string" || tool.description.trim().length === 0) fail("工具 description 必填");
    if (!isPlainObject(tool.parameters)) fail(`工具 ${String(tool.id)} 的 parameters 必须是对象`);
    if (typeof tool.id === "string") {
      if (toolIds.has(tool.id)) fail(`工具 id 重复：${tool.id}`);
      toolIds.add(tool.id);
      if (typeof manifest.id === "string") {
        const fullName = `${manifest.id}__${tool.id}`;
        if (RESERVED_TOOL_NAMES.has(fullName) || RESERVED_TOOL_PREFIXES.some((prefix) => fullName.startsWith(prefix))) {
          fail(`工具名与内置冲突：${fullName}`);
        }
      }
    }
  }

  const uiIds = new Set();
  for (const item of ui) {
    if (!isPlainObject(item)) {
      fail("ui 条目必须是对象");
      continue;
    }
    if (typeof item.id !== "string" || !TOOL_ID_RE.test(item.id)) fail("ui id 非法");
    if (uiIds.has(item.id)) fail(`ui id 重复：${String(item.id)}`);
    if (typeof item.id === "string") uiIds.add(item.id);
    if (!SLOTS.includes(item.slot)) fail(`ui 槽位非法：${String(item.slot)}`);
    if (typeof item.title !== "string" || item.title.length === 0 || item.title.length > 24) fail("ui title 必须为 1-24 字符");
    if (
      typeof item.entry !== "string" ||
      !isSafeRelPath(item.entry) ||
      !item.entry.toLowerCase().endsWith(".html")
    ) {
      fail("ui entry 必须是插件目录内的 .html 相对路径");
    }
    if (item.icon !== undefined && !isSafeRelPath(item.icon)) fail("ui icon 路径非法");
    if (item.width !== undefined && (!Number.isInteger(item.width) || item.width < 240 || item.width > 640)) {
      fail("ui width 必须在 240-640 之间");
    }
    if (item.height !== undefined && (!Number.isInteger(item.height) || item.height < 200 || item.height > 720)) {
      fail("ui height 必须在 200-720 之间");
    }
  }

  const eventSet = new Set();
  for (const event of events) {
    if (!EVENTS.includes(event)) fail(`未知事件：${String(event)}`);
    if (eventSet.has(event)) fail(`事件重复：${String(event)}`);
    eventSet.add(event);
  }

  if (manifest.settings !== undefined) {
    if (!Array.isArray(manifest.settings)) {
      fail("settings 必须是数组");
    } else {
      const keys = new Set();
      for (const field of manifest.settings) {
        if (!isPlainObject(field)) {
          fail("settings 条目必须是对象");
          continue;
        }
        if (typeof field.key !== "string" || !SETTING_KEY_RE.test(field.key)) fail("settings.key 非法");
        if (keys.has(field.key)) fail(`settings.key 重复：${String(field.key)}`);
        if (typeof field.key === "string") keys.add(field.key);
        if (typeof field.label !== "string" || field.label.length === 0) fail("settings.label 必填");
        if (field.type !== undefined && !["text", "password", "textarea"].includes(field.type)) {
          fail(`settings.type 非法：${String(field.type)}`);
        }
        for (const key of ["placeholder", "default"]) {
          if (field[key] !== undefined && typeof field[key] !== "string") fail(`settings.${key} 必须是字符串`);
        }
        for (const key of ["required", "secret"]) {
          if (field[key] !== undefined && typeof field[key] !== "boolean") fail(`settings.${key} 必须是布尔值`);
        }
      }
    }
  }
  return errors;
}

export function listPluginDirs(pluginsRoot) {
  if (!existsSync(pluginsRoot)) return [];
  return readdirSync(pluginsRoot)
    .filter((name) => {
      const dir = join(pluginsRoot, name);
      return statSync(dir).isDirectory() && existsSync(join(dir, "plugin.json"));
    })
    .sort();
}

export function walkFiles(root, base = root) {
  const out = [];
  for (const name of readdirSync(root).sort()) {
    if (name === ".DS_Store") continue;
    const full = join(root, name);
    const stat = statSync(full);
    if (stat.isDirectory()) out.push(...walkFiles(full, base));
    else if (stat.isFile()) out.push(relative(base, full).split(sep).join("/"));
  }
  return out;
}

export function readManifest(pluginDir) {
  const path = join(pluginDir, "plugin.json");
  if (!existsSync(path)) return { error: "缺少 plugin.json" };
  try {
    return { manifest: JSON.parse(readFileSync(path, "utf8")) };
  } catch (error) {
    return { error: `plugin.json 解析失败：${error instanceof Error ? error.message : String(error)}` };
  }
}

export function checkPlugin(pluginsRoot, id) {
  const errors = [];
  const pluginDir = join(pluginsRoot, id);
  if (!ID_RE.test(id)) errors.push(`插件目录名非法：${id}`);
  const { manifest, error } = readManifest(pluginDir);
  if (error) return [`${id}: ${error}`];
  for (const message of validateManifest(manifest)) errors.push(`${id}: ${message}`);
  if (manifest.id !== id) errors.push(`${id}: 目录名必须等于清单 id（${String(manifest.id)}）`);
  const contributes = isPlainObject(manifest.contributes) ? manifest.contributes : {};
  if (typeof manifest.entry === "string" && isSafeRelPath(manifest.entry)) {
    const entryPath = join(pluginDir, manifest.entry);
    if (!existsSync(entryPath)) {
      errors.push(`${id}: entry 文件不存在：${manifest.entry}`);
    } else if (/\.(c|m)?js$/.test(manifest.entry)) {
      const check = spawnSync(process.execPath, ["--check", entryPath], { encoding: "utf8" });
      if (check.status !== 0) errors.push(`${id}: entry 语法错误：${(check.stderr || "").trim()}`);
    }
  }
  for (const item of Array.isArray(contributes.ui) ? contributes.ui : []) {
    if (isPlainObject(item) && typeof item.entry === "string" && isSafeRelPath(item.entry)) {
      if (!existsSync(join(pluginDir, item.entry))) errors.push(`${id}: 界面文件不存在：${item.entry}`);
      if (isPlainObject(item) && typeof item.icon === "string" && isSafeRelPath(item.icon)) {
        if (!existsSync(join(pluginDir, item.icon))) errors.push(`${id}: 图标不存在：${item.icon}`);
      }
    }
  }
  return errors;
}
