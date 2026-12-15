import type { PluginEventName } from "./index";

type Pending = {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
};

export interface PluginUiClient {
  configGet<T = Record<string, string>>(): Promise<T>;
  storageGet<T = string | null>(key: string): Promise<T>;
  storageSet(key: string, value: unknown): Promise<null>;
  notify(title: string, body?: string): Promise<null>;
  invokeTool<T = string>(toolId: string, args?: Record<string, unknown>): Promise<T>;
  subscribe(events: PluginEventName[], handler: (event: PluginEventName, payload: unknown) => void): Promise<PluginEventName[]>;
  dispose(): void;
}

export function connectHost(): PluginUiClient {
  const pending = new Map<string, Pending>();
  let seq = 0;
  const listeners = new Map<string, (payload: unknown) => void>();

  const onMessage = (event: MessageEvent): void => {
    const data = event.data as
      | { type?: string; id?: string; ok?: boolean; result?: unknown; error?: string; event?: string; payload?: unknown }
      | null;
    if (!data || typeof data !== "object") return;
    if (data.type === "hoshi:response" && typeof data.id === "string") {
      const entry = pending.get(data.id);
      if (!entry) return;
      pending.delete(data.id);
      if (data.ok) entry.resolve(data.result);
      else entry.reject(new Error(data.error || "插件请求失败"));
      return;
    }
    if (data.type === "hoshi:event" && typeof data.event === "string") {
      listeners.get(data.event)?.(data.payload);
    }
  };

  window.addEventListener("message", onMessage);

  const request = <T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T> => {
    const id = `req-${Date.now()}-${seq++}`;
    return new Promise<T>((resolve, reject) => {
      pending.set(id, { resolve: resolve as (value: unknown) => void, reject });
      window.parent.postMessage({ type: "hoshi:request", id, method, params }, "*");
    });
  };

  return {
    configGet: () => request("config.get"),
    storageGet: (key) => request("storage.get", { key }),
    storageSet: (key, value) => request("storage.set", { key, value }),
    notify: (title, body) => request("notify", { title, body }),
    invokeTool: (toolId, args = {}) => request("tools.invoke", { toolId, args }),
    subscribe: async (events, handler) => {
      for (const event of events) listeners.set(event, handler);
      const allowed = await request<PluginEventName[]>("events.subscribe", { events });
      const allowedSet = new Set(allowed);
      for (const event of events) {
        if (!allowedSet.has(event)) listeners.delete(event);
      }
      return allowed;
    },
    dispose: () => {
      window.removeEventListener("message", onMessage);
      pending.clear();
      listeners.clear();
    }
  };
}
