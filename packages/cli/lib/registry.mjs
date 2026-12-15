import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { listPluginDirs, walkFiles } from "./validate.mjs";

function sha256(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

export function buildRegistry(pluginsRoot) {
  const plugins = [];
  for (const id of listPluginDirs(pluginsRoot)) {
    const dir = join(pluginsRoot, id);
    const manifest = JSON.parse(readFileSync(join(dir, "plugin.json"), "utf8"));
    const files = {};
    for (const rel of walkFiles(dir)) {
      files[rel] = sha256(join(dir, rel));
    }
    plugins.push({
      id: manifest.id,
      name: manifest.name,
      description: manifest.description,
      author: manifest.author,
      version: manifest.version,
      hoshi: manifest.hoshi,
      path: `plugins/${id}`,
      permissions: manifest.permissions,
      contributes: {
        tools: (manifest.contributes?.tools ?? []).map((tool) => tool.id),
        ui: (manifest.contributes?.ui ?? []).map((item) => ({ id: item.id, slot: item.slot, title: item.title })),
        events: manifest.contributes?.events ?? []
      },
      files
    });
  }
  return { schemaVersion: 1, plugins };
}

export function registryUpdatedAt(previousRaw) {
  try {
    const previous = JSON.parse(previousRaw);
    if (previous && typeof previous.generatedAt === "string") return previous.generatedAt;
  } catch {
    // ignore
  }
  return new Date().toISOString();
}
