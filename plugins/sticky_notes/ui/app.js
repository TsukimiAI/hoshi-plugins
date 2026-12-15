"use strict";

(function () {
  var pending = new Map();
  var seq = 0;

  function request(method, params) {
    return new Promise(function (resolve, reject) {
      var id = "req-" + Date.now() + "-" + seq++;
      pending.set(id, { resolve: resolve, reject: reject });
      window.parent.postMessage({ type: "hoshi:request", id: id, method: method, params: params || {} }, "*");
    });
  }

  window.addEventListener("message", function (event) {
    var data = event.data;
    if (!data || data.type !== "hoshi:response" || typeof data.id !== "string") return;
    var entry = pending.get(data.id);
    if (!entry) return;
    pending.delete(data.id);
    if (data.ok) entry.resolve(data.result);
    else entry.reject(new Error(data.error || "请求失败"));
  });

  var textarea = document.getElementById("note");
  var status = document.getElementById("status");
  var saveButton = document.getElementById("save");

  async function init() {
    try {
      var results = await Promise.all([
        request("storage.get", { key: "note" }),
        request("config.get", {})
      ]);
      var note = results[0];
      var config = results[1] || {};
      textarea.value = typeof note === "string" ? note : "";
      textarea.placeholder = config.placeholder || "写点什么…";
    } catch (error) {
      status.textContent = error.message || "加载失败";
    }
  }

  saveButton.addEventListener("click", async function () {
    status.textContent = "保存中…";
    try {
      await request("storage.set", { key: "note", value: textarea.value });
      status.textContent = "已保存";
    } catch (error) {
      status.textContent = error.message || "保存失败";
    }
  });

  init();
})();
