#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { checkPlugin, listPluginDirs, readManifest } from "../lib/validate.mjs";
import { buildRegistry, registryUpdatedAt } from "../lib/registry.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const pluginsRoot = join(root, "plugins");
const templatesRoot = join(root, "templates");

function parseArgs(argv) {
  const args = { _: [], flags: new Set(), values: {} };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const [key, inline] = token.slice(2).split("=");
      const needsValue = ["type", "name", "base"].includes(key);
      if (needsValue) {
        args.values[key] = inline ?? argv[++i];
      } else {
        args.flags.add(key);
      }
    } else {
      args._.push(token);
    }
  }
  return args;
}

function compareSemver(a, b) {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

function cmdValidate(args) {
  const targets = args.flags.has("all") || args._.length === 0 ? listPluginDirs(pluginsRoot) : args._;
  const errors = [];
  if (targets.length === 0) errors.push("没有找到插件");
  for (const id of targets) errors.push(...checkPlugin(pluginsRoot, id));
  const base = args.values.base;
  if (base) {
    const diff = spawnSync("git", ["diff", "--name-only", `${base}...HEAD`, "--", "plugins"], {
      cwd: root,
      encoding: "utf8"
    });
    if (diff.status !== 0) errors.push(`无法对比基线 ${base}：${(diff.stderr || "").trim()}`);
    const changedIds = new Set(
      (diff.stdout || "")
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.startsWith("plugins/"))
        .map((line) => line.split("/")[1])
        .filter(Boolean)
    );
    for (const id of targets) {
      if (!changedIds.has(id)) continue;
      const current = readManifest(join(pluginsRoot, id));
      if (!current.manifest) continue;
      const shown = spawnSync("git", ["show", `${base}:plugins/${id}/plugin.json`], {
        cwd: root,
        encoding: "utf8"
      });
      if (shown.status !== 0) continue;
      let previous;
      try {
        previous = JSON.parse(shown.stdout);
      } catch {
        continue;
      }
      if (typeof previous.version !== "string") continue;
      if (compareSemver(String(current.manifest.version), previous.version) <= 0) {
        errors.push(`${id}: 修改插件必须递增 version（当前 ${current.manifest.version}，基线 ${previous.version}）`);
      }
    }
  }
  if (errors.length > 0) {
    for (const error of errors) console.error(`✗ ${error}`);
    process.exitCode = 1;
    return;
  }
  console.log(`✓ 校验通过：${targets.join(", ")}`);
}

function esbuildAvailable() {
  const result = spawnSync("node", ["-e", "import('esbuild').then(()=>process.exit(0),()=>process.exit(1))"], {
    cwd: root,
    stdio: "ignore"
  });
  return result.status === 0;
}

function buildPlugin(id) {
  const dir = join(pluginsRoot, id);
  const tsEntry = ["src/index.ts", "src/index.mjs"].map((p) => join(dir, p)).find((p) => existsSync(p));
  if (tsEntry) {
    if (!esbuildAvailable()) {
      throw new Error(`${id}: 源码为 ${tsEntry.slice(dir.length + 1)}，需要安装 esbuild 后构建：npm install --no-save esbuild@0.24.0`);
    }
    const out = join(dir, "dist", "index.js");
    mkdirSync(dirname(out), { recursive: true });
    const result = spawnSync(
      "node",
      [
        "-e",
        `import('esbuild').then(({build})=>build({entryPoints:['${tsEntry.replaceAll("'", "\\'")}'],outfile:'${out.replaceAll("'", "\\'")}',bundle:true,platform:'node',format:'cjs',target:'node20',logLevel:'silent'}))`
      ],
      { cwd: root, encoding: "utf8" }
    );
    if (result.status !== 0) throw new Error(`${id}: esbuild 构建失败：${(result.stderr || result.stdout || "").trim()}`);
    const built = readFileSync(out, "utf8").replace(/\r\n/g, "\n");
    const body = built.replace(/^(?:"use strict";\n)+/, "");
    writeFileSync(out, `"use strict";\n${body}`);
    return;
  }
  const source = join(dir, "src", "index.js");
  if (existsSync(source)) {
    const out = join(dir, "dist", "index.js");
    mkdirSync(dirname(out), { recursive: true });
    const content = readFileSync(source, "utf8").replace(/\r\n/g, "\n");
    writeFileSync(out, content.endsWith("\n") ? content : `${content}\n`);
    return;
  }
  const { manifest } = readManifest(dir);
  if (manifest?.entry && !existsSync(join(dir, manifest.entry))) {
    throw new Error(`${id}: 缺少入口文件 ${manifest.entry}`);
  }
}

function cmdBuild(args) {
  const targets = args.flags.has("all") || args._.length === 0 ? listPluginDirs(pluginsRoot) : args._;
  for (const id of targets) buildPlugin(id);
  console.log(`✓ 构建完成：${targets.join(", ")}`);
}

function cmdCreate(args) {
  const [id] = args._;
  const type = args.values.type ?? "tool";
  if (!id || !/^(?!mcp_)[a-z0-9][a-z0-9_-]{0,47}$/.test(id)) {
    console.error("用法：hoshi-plugin create <id> --type tool|ui|event");
    process.exitCode = 1;
    return;
  }
  const templateDir = join(templatesRoot, type);
  if (!existsSync(templateDir)) {
    console.error(`未知模板类型：${type}`);
    process.exitCode = 1;
    return;
  }
  const target = join(pluginsRoot, id);
  if (existsSync(target)) {
    console.error(`插件已存在：plugins/${id}`);
    process.exitCode = 1;
    return;
  }
  cpSync(templateDir, target, { recursive: true });
  const manifestPath = join(target, "plugin.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  manifest.id = id;
  manifest.name = args.values.name ?? manifest.name;
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`✓ 已创建 plugins/${id}`);
}

function cmdRegistry() {
  const registryPath = join(root, "registry.json");
  const built = buildRegistry(pluginsRoot);
  const previousRaw = existsSync(registryPath) ? readFileSync(registryPath, "utf8") : "";
  const next = {
    schemaVersion: 1,
    generatedAt: registryUpdatedAt(previousRaw),
    plugins: built.plugins
  };
  const nextRaw = `${JSON.stringify(next, null, 2)}\n`;
  if (previousRaw === nextRaw) {
    console.log("registry.json 无变化");
    return;
  }
  writeFileSync(registryPath, nextRaw);
  console.log(`✓ 已更新 registry.json（${built.plugins.length} 个插件）`);
}

const args = parseArgs(process.argv.slice(2));
const command = args._.shift() ?? "validate";
try {
  if (command === "validate") cmdValidate(args);
  else if (command === "build") cmdBuild(args);
  else if (command === "create") cmdCreate(args);
  else if (command === "registry") cmdRegistry();
  else {
    console.error(`未知命令：${command}`);
    process.exitCode = 1;
  }
} catch (error) {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
