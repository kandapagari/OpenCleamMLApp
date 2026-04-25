import { createSignal, onMount, For, Show } from "solid-js";
import {
  type Server,
  listServers,
  saveServer,
  deleteServer,
} from "../lib/commands";
import ServerCard from "../components/ServerCard";

export default function ConnectionPage() {
  const [servers, setServers] = createSignal<Server[]>([]);
  const [url, setUrl] = createSignal("");
  const [name, setName] = createSignal("");
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  onMount(async () => {
    try {
      setServers(await listServers());
    } catch (_) {
      /* first launch, no servers yet */
    }
  });

  async function handleConnect(serverUrl?: string) {
    const target = serverUrl || url().trim();
    if (!target) return;

    setLoading(true);
    setError(null);

    try {
      let parsed: URL;
      try {
        parsed = new URL(target);
      } catch {
        setError("Invalid URL. Include the protocol (e.g. http://).");
        setLoading(false);
        return;
      }

      const serverName = name().trim() || parsed.hostname;
      saveServer(serverName, target).catch(() => {});
      window.location.href = target.replace(/\/$/, "");
    } catch (e) {
      setError(String(e));
      setLoading(false);
    }
  }

  async function handleDelete(serverUrl: string) {
    await deleteServer(serverUrl);
    setServers(await listServers());
  }

  return (
    <div class="connection-page">
      <div class="connection-content">
        <div class="logo-section">
          <div class="logo-icon">C</div>
          <h1>OpenClearML</h1>
          <p>Connect to your ClearML server</p>
        </div>

        <div class="connect-form">
          <div class="input-group">
            <label>Server URL</label>
            <input
              type="url"
              placeholder="http://192.168.1.100:8080"
              value={url()}
              onInput={(e) => setUrl(e.currentTarget.value)}
              onKeyDown={(e) => e.key === "Enter" && handleConnect()}
            />
          </div>

          <div class="input-group">
            <label>Name (optional)</label>
            <input
              type="text"
              placeholder="My ClearML Server"
              value={name()}
              onInput={(e) => setName(e.currentTarget.value)}
              onKeyDown={(e) => e.key === "Enter" && handleConnect()}
            />
          </div>

          <button
            class="btn btn-primary"
            onClick={() => handleConnect()}
            disabled={loading() || !url().trim()}
          >
            {loading() ? "Connecting..." : "Connect"}
          </button>

          <Show when={error()}>
            <p class="error-msg">{error()}</p>
          </Show>
        </div>

        <Show when={servers().length > 0}>
          <div class="server-list-section">
            <h2>Saved Servers</h2>
            <div class="server-list">
              <For each={servers()}>
                {(server) => (
                  <ServerCard
                    server={server}
                    onConnect={() => handleConnect(server.url)}
                    onDelete={() => handleDelete(server.url)}
                  />
                )}
              </For>
            </div>
          </div>
        </Show>

        <Show when={servers().length === 0}>
          <div class="empty-state">
            No saved servers yet. Enter a URL above to get started.
          </div>
        </Show>
      </div>
    </div>
  );
}
