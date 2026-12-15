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

  var list = document.getElementById("list");
  var empty = document.getElementById("empty");
  var title = document.getElementById("title");
  var refresh = document.getElementById("refresh");

  async function load() {
    try {
      var results = await Promise.all([
        request("storage.get", { key: "items" }),
        request("config.get", {})
      ]);
      var raw = results[0];
      var config = results[1] || {};
      if (config.greeting) title.textContent = config.greeting;
      var items = [];
      if (typeof raw === "string" && raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) items = parsed;
      }
      list.textContent = "";
      for (var i = items.length - 1; i >= 0; i--) {
        var item = items[i];
        var li = document.createElement("li");
        li.textContent = typeof item === "string" ? item : String(item && item.text ? item.text : "");
        list.appendChild(li);
      }
      empty.style.display = items.length === 0 ? "block" : "none";
    } catch (error) {
      empty.textContent = error.message || "加载失败";
      empty.style.display = "block";
    }
  }

  refresh.addEventListener("click", load);
  load();
})();
