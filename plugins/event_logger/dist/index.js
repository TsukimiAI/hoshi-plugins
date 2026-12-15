"use strict";

const STORAGE_KEY = "recent";
const MAX_ITEMS = 20;

function summarize(payload) {
  if (!payload || typeof payload !== "object") return "";
  const record = payload;
  const text = record.text ?? record.content ?? record.message ?? "";
  if (typeof text === "string") return text.slice(0, 80);
  try {
    return JSON.stringify(payload).slice(0, 80);
  } catch {
    return "";
  }
}

async function readRecent(ctx) {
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
  async onEvent(event, payload, ctx) {
    const recent = await readRecent(ctx);
    recent.push({ event, at: Date.now(), summary: summarize(payload) });
    while (recent.length > MAX_ITEMS) recent.shift();
    await ctx.storage.set(STORAGE_KEY, JSON.stringify(recent));
    if (event === "app.ready") {
      await ctx.notify("事件记录器已就绪", `已保存 ${recent.length} 条事件记录`);
    }
  }
};
