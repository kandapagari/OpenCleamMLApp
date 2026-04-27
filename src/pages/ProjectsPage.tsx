import { createSignal, createEffect, For, Show, onMount, onCleanup } from "solid-js";
import { listProjects, logout, type Project } from "../lib/clearml";
import { relativeTime } from "../lib/format";
import { goConnection, goSignIn, goTasks } from "../lib/router";
import Toolbar, { LogoutIcon, RefreshIcon, FolderIcon } from "../components/Toolbar";
import Skeleton from "../components/Skeleton";
import EmptyState from "../components/EmptyState";

interface Props {
  serverUrl: string;
  serverName: string;
}

export default function ProjectsPage(props: Props) {
  const [projects, setProjects] = createSignal<Project[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [loadingMore, setLoadingMore] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [search, setSearch] = createSignal("");
  const [scrollId, setScrollId] = createSignal<string | null>(null);
  const [hasMore, setHasMore] = createSignal(true);
  let sentinelEl: HTMLDivElement | undefined;
  let observer: IntersectionObserver | undefined;
  let searchTimer: ReturnType<typeof setTimeout> | undefined;

  async function load(reset = false) {
    if (reset) {
      setLoading(true);
      setProjects([]);
      setScrollId(null);
      setHasMore(true);
    } else {
      setLoadingMore(true);
    }
    setError(null);
    try {
      const page = await listProjects({
        serverUrl: props.serverUrl,
        search: search().trim() || undefined,
        pageSize: 30,
        scrollId: reset ? null : scrollId(),
      });
      const newItems = page.projects ?? [];
      if (reset) {
        setProjects(newItems);
      } else {
        setProjects([...projects(), ...newItems]);
      }
      setScrollId(page.scroll_id ?? null);
      setHasMore(newItems.length > 0 && !!page.scroll_id);
    } catch (e) {
      const msg = String(e);
      setError(msg);
      if (/not signed in|401|unauthor/i.test(msg)) {
        goSignIn(props.serverUrl, props.serverName);
      }
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }

  onMount(() => {
    load(true);
  });

  createEffect(() => {
    if (sentinelEl && !observer) {
      observer = new IntersectionObserver((entries) => {
        if (
          entries[0].isIntersecting &&
          !loading() &&
          !loadingMore() &&
          hasMore()
        ) {
          load(false);
        }
      });
      observer.observe(sentinelEl);
    }
  });

  onCleanup(() => {
    observer?.disconnect();
  });

  function onSearchInput(v: string) {
    setSearch(v);
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => load(true), 300);
  }

  async function handleSignOut() {
    try {
      await logout(props.serverUrl);
    } catch {}
    goConnection();
  }

  function taskCount(p: Project): number {
    const stats: any = p.stats ?? {};
    const active = stats?.active?.total_tasks ?? 0;
    const archived = stats?.archived?.total_tasks ?? 0;
    return (Number(active) || 0) + (Number(archived) || 0);
  }

  return (
    <div class="page max-w-[100dvw]">
      <Toolbar
        title="Projects"
        subtitle={props.serverName}
        actions={
          <>
            <button
              class="icon-btn"
              onClick={() => load(true)}
              title="Refresh"
            >
              <RefreshIcon />
            </button>
            <button
              class="icon-btn"
              onClick={handleSignOut}
              title="Sign out"
            >
              <LogoutIcon />
            </button>
          </>
        }
      />

      <div class="border-b border-[var(--border)] bg-[var(--bg)] px-3 py-2 pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] sm:px-5 sm:py-3">
        <div class="search-input">
          <input
            type="search"
            placeholder="Search projects..."
            value={search()}
            onInput={(e) => onSearchInput(e.currentTarget.value)}
          />
        </div>
      </div>

      <div class="page-scroll">
        <Show when={error()}>
          <div style={{ padding: "var(--space-4)" }}>
            <div class="banner banner-error">{error()}</div>
          </div>
        </Show>

        <Show when={loading()}>
          <div class="project-grid">
            <For each={Array(6).fill(0)}>
              {() => (
                <div class="card">
                  <div class="card-body stack">
                    <Skeleton width="60%" height="18px" />
                    <Skeleton width="100%" height="14px" />
                    <Skeleton width="80%" height="14px" />
                    <div style={{ "margin-top": "12px" }}>
                      <Skeleton width="40%" height="12px" />
                    </div>
                  </div>
                </div>
              )}
            </For>
          </div>
        </Show>

        <Show when={!loading() && projects().length === 0 && !error()}>
          <EmptyState
            icon={<FolderIcon />}
            title="No projects yet"
            description={
              search().trim()
                ? "No projects match your search."
                : "Create a project in ClearML to see it here."
            }
          />
        </Show>

        <Show when={!loading() && projects().length > 0}>
          <div class="project-grid">
            <For each={projects()}>
              {(p) => (
                <div
                  class="card card-interactive project-card"
                  onClick={() =>
                    goTasks(props.serverUrl, props.serverName, p.id, p.basename || p.name)
                  }
                >
                  <div class="project-card-header">
                    <div class="project-card-name">{p.basename || p.name}</div>
                  </div>
                  <Show when={p.description?.trim()}>
                    <div class="project-card-desc">{p.description}</div>
                  </Show>
                  <Show when={p.tags && p.tags.length > 0}>
                    <div class="project-card-tags">
                      <For each={p.tags.slice(0, 4)}>
                        {(t) => <span class="tag">{t}</span>}
                      </For>
                      <Show when={p.tags.length > 4}>
                        <span class="tag">+{p.tags.length - 4}</span>
                      </Show>
                    </div>
                  </Show>
                  <div class="project-card-footer">
                    <div class="project-card-stats">
                      <Show when={taskCount(p) > 0}>
                        <span>{taskCount(p)} tasks</span>
                      </Show>
                    </div>
                    <span>{relativeTime(p.last_update)}</span>
                  </div>
                </div>
              )}
            </For>
          </div>

          <div ref={sentinelEl} class="sentinel" />

          <Show when={loadingMore()}>
            <div class="list-footer">Loading more...</div>
          </Show>
          <Show when={!loadingMore() && !hasMore() && projects().length > 0}>
            <div class="list-footer">End of list</div>
          </Show>
        </Show>
      </div>
    </div>
  );
}
