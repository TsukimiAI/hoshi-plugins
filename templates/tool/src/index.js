"use strict";

module.exports = {
  async execute(toolId, args) {
    if (toolId !== "run") throw new Error(`未知工具：${toolId}`);
    return `收到：${typeof args.text === "string" ? args.text : ""}`;
  }
};
