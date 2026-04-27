import { createSignal, onMount, For, Show } from "solid-js";
import {
  type Server,
  listServers,
  saveServer,
  deleteServer,
} from "../lib/commands";
import { isSignedIn } from "../lib/clearml";
import { goProjects, goSignIn } from "../lib/router";
import { GlobeIcon } from "../components/Toolbar";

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
      /* first launch */
    }
  });

  async function handleConnect(serverUrl?: string, serverName?: string) {
    const rawTarget = (serverUrl || url().trim()).replace(/\/$/, "");
    if (!rawTarget) return;

    setLoading(true);
    setError(null);

    try {
      let parsed: URL;
      try {
        parsed = new URL(rawTarget);
      } catch {
        setError("Invalid URL. Include the protocol (e.g. http://).");
        setLoading(false);
        return;
      }

      const resolvedName =
        serverName?.trim() || name().trim() || parsed.hostname;
      await saveServer(resolvedName, rawTarget);
      setServers(await listServers());

      // If a session already exists for this server, skip sign-in
      const signedIn = await isSignedIn(rawTarget);
      if (signedIn) {
        goProjects(rawTarget, resolvedName);
      } else {
        goSignIn(rawTarget, resolvedName);
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  function openWebUI(serverUrl: string) {
    window.location.href = serverUrl.replace(/\/$/, "");
  }

  async function handleDelete(serverUrl: string) {
    await deleteServer(serverUrl);
    setServers(await listServers());
  }

  return (
    <div class="auth-page w-full max-w-[100dvw] overflow-x-hidden">
      <div class="auth-content">
        <div class="auth-logo">
          <div class="auth-logo-icon">C</div>
          <h1>OpenClearML</h1>
          <p>Connect to your ClearML server</p>
        </div>

        <form
          class="auth-card"
          onSubmit={(e) => {
            e.preventDefault();
            handleConnect();
          }}
        >
          <div class="input-group">
            <label class="input-label">Server URL</label>
            <input
              class="input"
              type="url"
              placeholder="http://192.168.1.100:8080"
              value={url()}
              onInput={(e) => setUrl(e.currentTarget.value)}
            />
          </div>

          <div class="input-group">
            <label class="input-label">Name (optional)</label>
            <input
              class="input"
              type="text"
              placeholder="My ClearML Server"
              value={name()}
              onInput={(e) => setName(e.currentTarget.value)}
            />
          </div>

          <button
            type="submit"
            class="btn btn-primary btn-block"
            disabled={loading() || !url().trim()}
          >
            {loading() ? "Connecting..." : "Connect"}
          </button>

          <Show when={error()}>
            <div class="banner banner-error">{error()}</div>
          </Show>
        </form>

        <Show when={servers().length > 0}>
          <div class="server-list-section">
            <h2>Saved servers</h2>
            <div class="server-list">
              <For each={servers()}>
                {(server) => (
                  <div class="server-card">
                    <div
                      class="server-card-main"
                      onClick={() => handleConnect(server.url, server.name)}
                    >
                      <div class="server-card-indicator" />
                      <div class="server-card-info">
                        <div class="server-card-name">{server.name}</div>
                        <div class="server-card-url">{server.url}</div>
                      </div>
                    </div>
                    <div class="server-card-actions">
                      <button
                        class="icon-btn"
                        onClick={() => openWebUI(server.url)}
                        title="Open web UI"
                      >
                        <GlobeIcon />
                      </button>
                      <button
                        class="icon-btn"
                        onClick={() => handleDelete(server.url)}
                        title="Remove"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="2"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        >
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6l-2 14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L5 6" />
                          <path d="M10 11v6" />
                          <path d="M14 11v6" />
                          <path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
                        </svg>
                      </button>
                    </div>
                  </div>
                )}
              </For>
            </div>
          </div>
        </Show>
      </div>
    </div>
  );
}
