export type PluginPermission =
  | "storage"
  | "notify"
  | "openExternal"
  | "pickFiles"
  | "listApps"
  | "events"
  | "ui"
  | "network";

export type PluginEventName = "app.ready" | "chat.user_message" | "chat.assistant_reply" | "memory.written";

export type PluginUiSlot = "workbench.rail" | "pet.dock";

export interface PluginToolContrib {
  id: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface PluginUiContrib {
  id: string;
  slot: PluginUiSlot;
  title: string;
  entry: string;
  icon?: string;
  width?: number;
  height?: number;
}

export interface PluginSettingField {
  key: string;
  label: string;
  type: "text" | "password" | "textarea";
  placeholder?: string;
  default?: string;
  required?: boolean;
  secret?: boolean;
}

export interface PluginManifest {
  schemaVersion: 1;
  id: string;
  name: string;
  description: string;
  version: string;
  author?: string;
  hoshi?: string;
  entry?: string;
  permissions: PluginPermission[];
  contributes: {
    tools: PluginToolContrib[];
    ui: PluginUiContrib[];
    events: PluginEventName[];
  };
  settings: PluginSettingField[];
}

export interface PluginContext {
  readonly config: Record<string, string>;
  readonly storage: {
    get(key: string): Promise<string | null>;
    set(key: string, value: unknown): Promise<unknown>;
  };
  notify(title: string, body?: string): Promise<unknown>;
  openExternal(target: string): Promise<string>;
  listApps(): Promise<Array<{ name: string; path: string; names: string[] }>>;
  pick(opts?: {
    multiple?: boolean;
    directories?: boolean;
    filters?: Array<{ name: string; extensions: string[] }>;
  }): Promise<string[]>;
}

export interface PluginModule {
  execute?(toolId: string, args: Record<string, unknown>, ctx: PluginContext): Promise<string> | string;
  onEvent?(event: PluginEventName | string, payload: unknown, ctx: PluginContext): Promise<void> | void;
}

export function definePlugin<T extends PluginModule>(plugin: T): T {
  return plugin;
}

export function createMockCtx(overrides: Partial<PluginContext> & { config?: Record<string, string> } = {}): PluginContext {
  const store = new Map<string, string>();
  return {
    config: overrides.config ?? {},
    storage: overrides.storage ?? {
      async get(key: string) {
        return store.get(key) ?? null;
      },
      async set(key: string, value: unknown) {
        store.set(key, typeof value === "string" ? value : JSON.stringify(value));
        return null;
      }
    },
    notify: overrides.notify ?? (async () => null),
    openExternal: overrides.openExternal ?? (async (target) => target),
    listApps: overrides.listApps ?? (async () => []),
    pick: overrides.pick ?? (async () => [])
  };
}
