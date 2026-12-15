"use strict";

const STORAGE_KEY = "items";

function maxItems(ctx) {
  const parsed = Number.parseInt(ctx.config.maxItems || "10", 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 10;
  return Math.min(parsed, 50);
}

async function readItems(ctx) {
  const raw = await ctx.storage.get(STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

module.exports = {
  async execute(toolId, args, ctx) {
    if (toolId !== "add") throw new Error(`未知工具：${toolId}`);
    const text = typeof args.text === "string" ? args.text.trim() : "";
    if (!text) throw new Error("待办内容不能为空");
    const items = await readItems(ctx);
    items.push({ text, at: Date.now() });
    const trimmed = items.slice(-maxItems(ctx));
    await ctx.storage.set(STORAGE_KEY, JSON.stringify(trimmed));
    const greeting = (ctx.config.greeting || "").trim() || "已记录待办";
    await ctx.notify(greeting, text);
    return `已添加待办：${text}（共 ${trimmed.length} 条）`;
  }
};
