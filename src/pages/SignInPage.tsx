import { createSignal, Show } from "solid-js";
import { loginWithKey, loginWithPassword } from "../lib/clearml";
import { goConnection, goProjects } from "../lib/router";

interface Props {
  serverUrl: string;
  serverName: string;
}

type Tab = "key" | "password";

export default function SignInPage(props: Props) {
  const [tab, setTab] = createSignal<Tab>("key");
  const [accessKey, setAccessKey] = createSignal("");
  const [secretKey, setSecretKey] = createSignal("");
  const [username, setUsername] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  async function handleSubmit(e?: Event) {
    e?.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (tab() === "key") {
        if (!accessKey().trim() || !secretKey().trim()) {
          setError("Enter both access key and secret key.");
          return;
        }
        await loginWithKey(
          props.serverUrl,
          accessKey().trim(),
          secretKey().trim(),
        );
      } else {
        if (!username().trim() || !password()) {
          setError("Enter both username and password.");
          return;
        }
        await loginWithPassword(props.serverUrl, username().trim(), password());
      }
      goProjects(props.serverUrl, props.serverName);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div class="auth-page w-full max-w-[100dvw] overflow-x-hidden">
      <div class="auth-content">
        <div class="auth-logo">
          <div class="auth-logo-icon">C</div>
          <h1>Sign in to ClearML</h1>
          <p>Connect with your API credentials or password</p>
        </div>

        <form class="auth-card" onSubmit={handleSubmit}>
          <div class="auth-server-chip">
            <div class="auth-server-chip-dot" />
            <div class="auth-server-chip-info">
              <div class="auth-server-chip-name">{props.serverName}</div>
              <div class="auth-server-chip-url">{props.serverUrl}</div>
            </div>
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              onClick={() => goConnection()}
            >
              Change
            </button>
          </div>

          <div class="tabs">
            <button
              type="button"
              class={`tab ${tab() === "key" ? "active" : ""}`}
              onClick={() => setTab("key")}
            >
              API credentials
            </button>
            <button
              type="button"
              class={`tab ${tab() === "password" ? "active" : ""}`}
              onClick={() => setTab("password")}
            >
              Username & password
            </button>
          </div>

          <Show when={tab() === "key"}>
            <div class="input-group">
              <label class="input-label">Access key</label>
              <input
                class="input"
                type="text"
                autocapitalize="off"
                autocomplete="off"
                spellcheck={false}
                placeholder="ABC123..."
                value={accessKey()}
                onInput={(e) => setAccessKey(e.currentTarget.value)}
              />
            </div>
            <div class="input-group">
              <label class="input-label">Secret key</label>
              <input
                class="input"
                type="password"
                autocomplete="off"
                placeholder="..."
                value={secretKey()}
                onInput={(e) => setSecretKey(e.currentTarget.value)}
              />
            </div>
          </Show>

          <Show when={tab() === "password"}>
            <div class="input-group">
              <label class="input-label">Username</label>
              <input
                class="input"
                type="text"
                autocapitalize="off"
                autocomplete="username"
                placeholder="your.user"
                value={username()}
                onInput={(e) => setUsername(e.currentTarget.value)}
              />
            </div>
            <div class="input-group">
              <label class="input-label">Password</label>
              <input
                class="input"
                type="password"
                autocomplete="current-password"
                placeholder="..."
                value={password()}
                onInput={(e) => setPassword(e.currentTarget.value)}
              />
            </div>
          </Show>

          <Show when={error()}>
            <div class="banner banner-error">{error()}</div>
          </Show>

          <button
            type="submit"
            class="btn btn-primary btn-block"
            disabled={loading()}
          >
            {loading() ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
