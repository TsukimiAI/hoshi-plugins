"use strict";

module.exports = {
  async execute(toolId, args) {
    if (toolId !== "say") throw new Error(`未知工具：${toolId}`);
    const text = typeof args.text === "string" ? args.text : "";
    return `回声：${text}`;
  }
};
