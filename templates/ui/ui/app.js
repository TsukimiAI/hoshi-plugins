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

  var hello = document.getElementById("hello");
  request("config.get", {})
    .then(function (config) {
      hello.textContent = Object.keys(config || {}).length > 0 ? "已读取配置" : "插件已加载";
    })
    .catch(function (error) {
      hello.textContent = error.message || "加载失败";
    });
})();
