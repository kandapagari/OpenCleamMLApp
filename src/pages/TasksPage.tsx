import {
  createSignal,
  createEffect,
  For,
  Show,
  onMount,
  onCleanup,
} from "solid-js";
import {
  listTasks,
  resolveUsers,
  type Task,
} from "../lib/clearml";
import { formatDuration, relativeTime, statusClass } from "../lib/format";
import { goExperiment, goProjects, goSignIn } from "../lib/router";
import Toolbar, {
  BackIcon,
  BeakerIcon,
  RefreshIcon,
} from "../components/Toolbar";
import Avatar from "../components/Avatar";
import StatusBadge from "../components/StatusBadge";
import Skeleton from "../components/Skeleton";
import EmptyState from "../components/EmptyState";

interface Props {
  serverUrl: string;
  serverName: string;
  projectId: string;
  projectName: string;
}

const STATUS_FILTERS: { key: string; label: string; values: string[] }[] = [
  { key: "running", label: "Running", values: ["in_progress"] },
  { key: "completed", label: "Completed", values: ["completed"] },
  { key: "failed", label: "Failed", values: ["failed"] },
  { key: "stopped", label: "Stopped", values: ["stopped"] },
  { key: "queued", label: "Queued", values: ["queued"] },
  { key: "created", label: "Created", values: ["created"] },
];

export default function TasksPage(props: Props) {
  const [tasks, setTasks] = createSignal<Task[]>([]);
  const [userNames, setUserNames] = createSignal<Record<string, string>>({});
  const [loading, setLoading] = createSignal(true);
  const [loadingMore, setLoadingMore] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [search, setSearch] = createSignal("");
  const [activeFilter, setActiveFilter] = createSignal<string | null>(null);
  const [scrollId, setScrollId] = createSignal<string | null>(null);
  const [hasMore, setHasMore] = createSignal(true);
  let sentinelEl: HTMLDivElement | undefined;
  let observer: IntersectionObserver | undefined;
  let searchTimer: ReturnType<typeof setTimeout> | undefined;

  function selectedStatuses(): string[] {
    const key = activeFilter();
    if (!key) return [];
    return STATUS_FILTERS.find((f) => f.key === key)?.values ?? [];
  }

  async function load(reset = false) {
    if (reset) {
      setLoading(true);
      setTasks([]);
      setScrollId(null);
      setHasMore(true);
    } else {
      setLoadingMore(true);
    }
    setError(null);
    try {
      const page = await listTasks({
        serverUrl: props.serverUrl,
        projectId: props.projectId,
        search: search().trim() || undefined,
        statusFilters: selectedStatuses(),
        pageSize: 40,
        scrollId: reset ? null : scrollId(),
      });
      const newItems = page.tasks ?? [];
      const combined = reset ? newItems : [...tasks(), ...newItems];
      setTasks(combined);
      setScrollId(page.scroll_id ?? null);
      setHasMore(newItems.length > 0 && !!page.scroll_id);

      // Resolve user names for any new user IDs
      const unknownIds = Array.from(
        new Set(
          newItems
            .map((t) => t.user)
            .filter((id): id is string => !!id && !(id in userNames())),
        ),
      );
      if (unknownIds.length > 0) {
        try {
          const resolved = await resolveUsers(props.serverUrl, unknownIds);
          setUserNames({ ...userNames(), ...resolved });
        } catch {
          /* non-fatal: user ids just show as generic */
        }
      }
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

  onMount(() => load(true));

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

  onCleanup(() => observer?.disconnect());

  function onSearchInput(v: string) {
    setSearch(v);
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => load(true), 300);
  }

  function setFilter(key: string | null) {
    setActiveFilter(key);
    load(true);
  }

  return (
    <div class="page max-w-[100dvw]">
      <Toolbar
        leading={
          <button
            class="icon-btn"
            title="Back"
            onClick={() => goProjects(props.serverUrl, props.serverName)}
          >
            <BackIcon />
          </button>
        }
        title={props.projectName}
        subtitle="Experiments"
        actions={
          <button
            class="icon-btn"
            title="Refresh"
            onClick={() => load(true)}
          >
            <RefreshIcon />
          </button>
        }
      />

      <div class="border-b border-[var(--border)] bg-[var(--bg)] px-3 py-2 pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] sm:px-5 sm:py-3">
        <div class="search-input">
          <input
            type="search"
            placeholder="Search experiments..."
            value={search()}
            onInput={(e) => onSearchInput(e.currentTarget.value)}
          />
        </div>
      </div>

      <div class="filter-bar">
        <button
          class={`chip ${activeFilter() === null ? "active" : ""}`}
          onClick={() => setFilter(null)}
        >
          All
        </button>
        <For each={STATUS_FILTERS}>
          {(f) => (
            <button
              class={`chip ${activeFilter() === f.key ? "active" : ""}`}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
            </button>
          )}
        </For>
      </div>

      <div class="page-scroll">
        <Show when={error()}>
          <div style={{ padding: "var(--space-4)" }}>
            <div class="banner banner-error">{error()}</div>
          </div>
        </Show>

        <Show when={loading()}>
          <div class="tasks-list">
            <div class="list">
              <For each={Array(8).fill(0)}>
                {() => (
                  <div class="list-row">
                    <div class="list-row-rail" style={{ background: "var(--border)" }} />
                    <div class="list-row-main">
                      <Skeleton width="60%" height="16px" />
                      <div style={{ display: "flex", gap: "8px", "margin-top": "6px" }}>
                        <Skeleton width="80px" height="12px" />
                        <Skeleton width="60px" height="12px" />
                        <Skeleton width="50px" height="12px" />
                      </div>
                    </div>
                    <Skeleton width="70px" height="20px" />
                  </div>
                )}
              </For>
            </div>
          </div>
        </Show>

        <Show when={!loading() && tasks().length === 0 && !error()}>
          <EmptyState
            icon={<BeakerIcon />}
            title="No experiments"
            description={
              search().trim() || activeFilter()
                ? "No experiments match your filters."
                : "Run a ClearML task in this project to see it here."
            }
          />
        </Show>

        <Show when={!loading() && tasks().length > 0}>
          <div class="tasks-list">
            <div class="list">
              <For each={tasks()}>
                {(t) => (
                  <div
                    class={`list-row status-${statusClass(t.status)}`}
                    role="button"
                    tabIndex={0}
                    onClick={() =>
                      goExperiment(
                        props.serverUrl,
                        props.serverName,
                        props.projectId,
                        props.projectName,
                        t.id,
                        t.name,
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        goExperiment(
                          props.serverUrl,
                          props.serverName,
                          props.projectId,
                          props.projectName,
                          t.id,
                          t.name,
                        );
                      }
                    }}
                  >
                    <div class="list-row-rail" />
                    <div class="list-row-main">
                      <div class="list-row-title">{t.name}</div>
                      <div class="list-row-meta">
                        <Show when={t.type}>
                          <span class="list-row-meta-item">{t.type}</span>
                        </Show>
                        <Show when={t.user}>
                          <span class="list-row-meta-item">
                            <Avatar
                              id={t.user}
                              name={userNames()[t.user!] || ""}
                              size="sm"
                            />
                            {userNames()[t.user!] || "user"}
                          </span>
                        </Show>
                        <Show when={t.active_duration}>
                          <span class="list-row-meta-item">
                            {formatDuration(t.active_duration)}
                          </span>
                        </Show>
                        <Show when={t.last_iteration}>
                          <span class="list-row-meta-item">
                            iter {t.last_iteration}
                          </span>
                        </Show>
                        <span class="list-row-meta-item">
                          {relativeTime(t.last_update)}
                        </span>
                      </div>
                    </div>
                    <div class="list-row-aside">
                      <StatusBadge status={t.status} />
                    </div>
                  </div>
                )}
              </For>
            </div>
          </div>

          <div ref={sentinelEl} class="sentinel" />

          <Show when={loadingMore()}>
            <div class="list-footer">Loading more...</div>
          </Show>
          <Show when={!loadingMore() && !hasMore() && tasks().length > 0}>
            <div class="list-footer">End of list</div>
          </Show>
        </Show>
      </div>
    </div>
  );
}
