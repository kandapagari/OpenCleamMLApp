import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
} from "solid-js";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  fetchUrlBase64,
  getDebugImageSample,
  getScalarMetricsAndVariants,
  getScalarMetricsIterHistogram,
  getTask,
  getTaskLog,
  getTaskMetrics,
  getTaskPlots,
  nextDebugImageSample,
  scalarMetricsIterRaw,
} from "../lib/clearml";
import {
  downloadArtifactBytes,
  httpOpenable,
  parseArtifacts,
  type ParsedArtifact,
} from "../lib/artifacts";
import {
  extractHistogramImageList,
  parseScalarMetricsCatalog,
  plotlyFromScalarIterRaw,
} from "../lib/scalarSeries";
import { mergePlotsForCompare } from "../lib/plotlyCompare";
import {
  extractPlotly,
  isRecord,
  plotImageUrl,
  scalarPlotTitle,
} from "../lib/plotlyExtract";
import { goSignIn, goTasks } from "../lib/router";
import ConfigViewer from "../components/ConfigViewer";
import PlotlyHost from "../components/PlotlyHost";
import Toolbar, { BackIcon, RefreshIcon } from "../components/Toolbar";

type TabId = "console" | "artifacts" | "config" | "plots" | "debug";

interface Props {
  serverUrl: string;
  serverName: string;
  projectId: string;
  projectName: string;
  taskId: string;
  taskName: string;
}

function logLine(ev: unknown): string {
  if (!isRecord(ev)) return String(ev);
  const msg = ev.msg ?? ev.message ?? ev.text;
  const lev = ev.level != null ? String(ev.level) : "";
  const ts = ev.timestamp != null ? String(ev.timestamp) : "";
  const body =
    typeof msg === "string" ? msg : msg != null ? JSON.stringify(msg) : "";
  return [lev, ts, body].filter(Boolean).join(" · ") || JSON.stringify(ev);
}

function oldestTimestamp(events: unknown[]): number | null {
  let min: number | null = null;
  for (const ev of events) {
    if (!isRecord(ev)) continue;
    const t = ev.timestamp;
    if (typeof t === "number") {
      if (min === null || t < min) min = t;
    }
  }
  return min;
}

function parseDebugMetricRows(
  metricsPayload: Record<string, unknown>,
  taskId: string,
): Array<{ metric: string; variant: string }> {
  const rows: Array<{ metric: string; variant: string }> = [];
  const metrics = metricsPayload.metrics;
  if (!Array.isArray(metrics)) return rows;
  for (const block of metrics) {
    if (!isRecord(block)) continue;
    const tid = typeof block.task === "string" ? block.task : "";
    if (tid !== taskId) continue;
    const inner = block.metrics;
    if (!Array.isArray(inner)) continue;
    for (const m of inner) {
      if (!isRecord(m)) continue;
      const metric = typeof m.metric === "string" ? m.metric : "";
      const variants = m.variants;
      if (Array.isArray(variants)) {
        for (const v of variants) {
          if (typeof v === "string") rows.push({ metric, variant: v });
        }
      }
    }
  }
  return rows;
}

function debugEventUrl(ev: unknown): string | null {
  if (!isRecord(ev)) return null;
  const u = ev.url;
  return typeof u === "string" ? u : null;
}

const TABS: { id: TabId; label: string }[] = [
  { id: "console", label: "Console" },
  { id: "artifacts", label: "Artifacts" },
  { id: "config", label: "Config" },
  { id: "plots", label: "Scalars" },
  { id: "debug", label: "Debug images" },
];

export default function ExperimentPage(props: Props) {
  const [activeTab, setActiveTab] = createSignal<TabId>("console");
  const [task, setTask] = createSignal<Record<string, unknown> | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  const [loadingTask, setLoadingTask] = createSignal(true);

  const [logEvents, setLogEvents] = createSignal<unknown[]>([]);
  const [logFromTs, setLogFromTs] = createSignal<number | null>(null);
  const [logLoading, setLogLoading] = createSignal(false);
  const [logExhausted, setLogExhausted] = createSignal(false);

  const [plots, setPlots] = createSignal<unknown[]>([]);
  const [plotScrollId, setPlotScrollId] = createSignal<string | null>(null);
  const [plotsLoading, setPlotsLoading] = createSignal(false);
  const [plotsExhausted, setPlotsExhausted] = createSignal(false);
  const [plotsLoaded, setPlotsLoaded] = createSignal(false);
  /** histogram = server-rendered scalar images; series = iter/raw Plotly; plots = plot events */
  const [plotSource, setPlotSource] = createSignal<
    "histogram" | "series" | "plots" | null
  >(null);

  const [comparePick, setComparePick] = createSignal<Set<number>>(new Set<number>());
  const [compareModalOpen, setCompareModalOpen] = createSignal(false);

  const combinedComparePlot = createMemo(() => {
    const idx = [...comparePick()].sort((a, b) => a - b);
    if (idx.length < 2) return null;
    return mergePlotsForCompare(plots(), idx);
  });

  const artifactRows = createMemo(() =>
    parseArtifacts(task(), props.serverUrl, props.projectId, props.taskId),
  );

  function toggleCompareIndex(plotIndex: number) {
    setComparePick((prev) => {
      const next = new Set(prev);
      if (next.has(plotIndex)) next.delete(plotIndex);
      else next.add(plotIndex);
      return next;
    });
  }

  const [debugRows, setDebugRows] = createSignal<
    Array<{ metric: string; variant: string }>
  >([]);
  const [debugPick, setDebugPick] = createSignal<{
    metric: string;
    variant: string;
  } | null>(null);
  const [debugScrollId, setDebugScrollId] = createSignal<string | null>(null);
  const [debugEvent, setDebugEvent] = createSignal<unknown | null>(null);
  const [debugImgDataUrl, setDebugImgDataUrl] = createSignal<string | null>(
    null,
  );
  const [debugLoading, setDebugLoading] = createSignal(false);
  const [debugLoaded, setDebugLoaded] = createSignal(false);

  async function loadTaskDoc() {
    setLoadingTask(true);
    setError(null);
    try {
      const t = await getTask(props.serverUrl, props.taskId);
      setTask(t);
      if (!t) setError("Task not found or empty response.");
    } catch (e) {
      const msg = String(e);
      setError(msg);
      if (/not signed in|401|unauthor/i.test(msg)) {
        goSignIn(props.serverUrl, props.serverName);
      }
    } finally {
      setLoadingTask(false);
    }
  }

  async function loadConsole(reset: boolean) {
    setLogLoading(true);
    setError(null);
    try {
      const page = await getTaskLog({
        serverUrl: props.serverUrl,
        taskId: props.taskId,
        batchSize: 400,
        navigateEarlier: true,
        fromTimestamp: reset ? null : logFromTs(),
        order: null,
      });
      const batch = (page.events ?? []) as unknown[];
      if (reset) {
        setLogEvents(batch);
        setLogExhausted(false);
      } else {
        setLogEvents([...logEvents(), ...batch]);
      }
      const oldest = oldestTimestamp(batch);
      if (oldest != null) setLogFromTs(oldest);
      const ret = page.returned ?? batch.length;
      const batchSize = 400;
      if (batch.length === 0 || ret < batchSize) setLogExhausted(true);
    } catch (e) {
      setError(String(e));
    } finally {
      setLogLoading(false);
    }
  }

  async function loadScalarsPanel(append: boolean) {
    setPlotsLoading(true);
    setError(null);
    try {
      if (append) {
        if (plotSource() === "histogram" || plotSource() === "series") return;
        const page = await getTaskPlots({
          serverUrl: props.serverUrl,
          taskId: props.taskId,
          iters: null,
          scrollId: plotScrollId(),
          noScroll: false,
        });
        const batch = (page.plots ?? []) as unknown[];
        setPlots([...plots(), ...batch]);
        setPlotScrollId(page.scroll_id ?? null);
        const ret = page.returned ?? batch.length;
        if (batch.length === 0 || !page.scroll_id || ret === 0)
          setPlotsExhausted(true);
        return;
      }

      setPlots([]);
      setPlotsExhausted(false);
      setPlotScrollId(null);
      setComparePick(new Set<number>());
      setCompareModalOpen(false);

      const hist = await getScalarMetricsIterHistogram({
        serverUrl: props.serverUrl,
        taskId: props.taskId,
        key: "iter",
        samples: 6000,
      });
      const histObj = hist as Record<string, unknown>;
      const images = extractHistogramImageList(histObj);
      if (images.length > 0) {
        setPlots(images);
        setPlotSource("histogram");
        setPlotsExhausted(true);
        return;
      }

      const catRaw = await getScalarMetricsAndVariants(
        props.serverUrl,
        props.taskId,
      );
      const catalog = parseScalarMetricsCatalog(
        catRaw as Record<string, unknown>,
      );
      const maxMetrics = 40;
      const built: unknown[] = [];
      for (let i = 0; i < Math.min(catalog.length, maxMetrics); i++) {
        const entry = catalog[i]!;
        const rawResp = await scalarMetricsIterRaw({
          serverUrl: props.serverUrl,
          taskId: props.taskId,
          metric: { metric: entry.metric, variants: entry.variants },
          key: "iter",
          batchSize: 15000,
          scrollId: null,
        });
        const pl = plotlyFromScalarIterRaw(
          entry.metric,
          rawResp as Record<string, unknown>,
        );
        if (pl) built.push(pl);
      }
      if (built.length > 0) {
        setPlots(built);
        setPlotSource("series");
        setPlotsExhausted(true);
        return;
      }

      let page = await getTaskPlots({
        serverUrl: props.serverUrl,
        taskId: props.taskId,
        iters: null,
        scrollId: null,
        noScroll: true,
      });
      let batch = (page.plots ?? []) as unknown[];
      if (batch.length === 0) {
        page = await getTaskPlots({
          serverUrl: props.serverUrl,
          taskId: props.taskId,
          iters: null,
          scrollId: null,
          noScroll: false,
        });
        batch = (page.plots ?? []) as unknown[];
      }
      setPlots(batch);
      setPlotScrollId(page.scroll_id ?? null);
      setPlotSource("plots");
      const ret = page.returned ?? batch.length;
      if (batch.length === 0 || !page.scroll_id || ret === 0)
        setPlotsExhausted(true);
    } catch (e) {
      setError(String(e));
    } finally {
      setPlotsLoading(false);
    }
  }

  async function loadDebugMetrics() {
    setDebugLoading(true);
    setError(null);
    try {
      const data = await getTaskMetrics({
        serverUrl: props.serverUrl,
        taskIds: [props.taskId],
        eventType: "training_debug_image",
      });
      const rows = parseDebugMetricRows(data, props.taskId);
      setDebugRows(rows);
      if (rows.length > 0 && !debugPick()) setDebugPick(rows[0]!);
    } catch (e) {
      setError(String(e));
    } finally {
      setDebugLoading(false);
    }
  }

  async function loadDebugSample(refresh: boolean) {
    const pick = debugPick();
    if (!pick) return;
    setDebugLoading(true);
    setDebugImgDataUrl(null);
    setError(null);
    try {
      const page = await getDebugImageSample({
        serverUrl: props.serverUrl,
        taskId: props.taskId,
        metric: pick.metric,
        variant: pick.variant,
        iteration: null,
        scrollId: refresh ? null : debugScrollId(),
        refresh,
        navigateCurrentMetric: true,
      });
      const sid =
        typeof page.scroll_id === "string"
          ? page.scroll_id
          : page.scroll_id != null
            ? String(page.scroll_id)
            : null;
      setDebugScrollId(sid);
      const ev = page.event ?? null;
      setDebugEvent(ev);
    } catch (e) {
      setError(String(e));
    } finally {
      setDebugLoading(false);
    }
  }

  async function debugNext() {
    const sid = debugScrollId();
    if (!sid) return;
    setDebugLoading(true);
    setDebugImgDataUrl(null);
    setError(null);
    try {
      const page = await nextDebugImageSample({
        serverUrl: props.serverUrl,
        taskId: props.taskId,
        scrollId: sid,
        navigateEarlier: null,
        nextIteration: null,
      });
      const nextSid =
        typeof page.scroll_id === "string"
          ? page.scroll_id
          : page.scroll_id != null
            ? String(page.scroll_id)
            : null;
      setDebugScrollId(nextSid);
      setDebugEvent(page.event ?? null);
    } catch (e) {
      setError(String(e));
    } finally {
      setDebugLoading(false);
    }
  }

  async function openArtifact(uri: string) {
    if (!httpOpenable(uri)) {
      setError("This artifact has no http(s) URL to open in the browser.");
      return;
    }
    try {
      await openUrl(uri);
    } catch (e) {
      setError(String(e));
    }
  }

  async function openArtifactWeb(url: string) {
    try {
      await openUrl(url);
    } catch (e) {
      setError(String(e));
    }
  }

  async function downloadArtifactRow(a: ParsedArtifact) {
    setError(null);
    try {
      const url = httpOpenable(a.uri) ? a.uri : a.webUrl;
      await downloadArtifactBytes({
        serverUrl: props.serverUrl,
        url,
        basename: a.key,
      });
    } catch (e) {
      setError(
        `${String(e)} If this keeps failing, use “Open web” — the browser may need your ClearML session.`,
      );
    }
  }

  async function openDebugExternal() {
    const ev = debugEvent();
    const u = debugEventUrl(ev);
    if (!u) {
      setError("No image URL on current debug sample.");
      return;
    }
    try {
      await openUrl(u);
    } catch (e) {
      setError(String(e));
    }
  }

  async function loadDebugImageInApp() {
    const ev = debugEvent();
    const u = debugEventUrl(ev);
    if (!u) {
      setError("No image URL on current debug sample.");
      return;
    }
    setDebugLoading(true);
    setError(null);
    try {
      const r = await fetchUrlBase64(props.serverUrl, u);
      const mime = r.mime?.trim() || "image/png";
      setDebugImgDataUrl(`data:${mime};base64,${r.data_base64}`);
    } catch (e) {
      setError(String(e));
    } finally {
      setDebugLoading(false);
    }
  }

  onMount(() => {
    void loadTaskDoc();
    void loadConsole(true);
  });

  createEffect(() => {
    if (activeTab() === "plots" && !plotsLoaded()) {
      setPlotsLoaded(true);
      void loadScalarsPanel(false);
    }
  });

  createEffect(() => {
    if (activeTab() === "debug" && !debugLoaded()) {
      setDebugLoaded(true);
      void loadDebugMetrics();
    }
  });

  createEffect(() => {
    if (activeTab() !== "debug") return;
    const pick = debugPick();
    if (!pick) return;
    void loadDebugSample(true);
  });

  createEffect(() => {
    if (!compareModalOpen()) return;
    const fn = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCompareModalOpen(false);
    };
    window.addEventListener("keydown", fn);
    onCleanup(() => window.removeEventListener("keydown", fn));
  });

  async function refreshAll() {
    setPlotsLoaded(false);
    setPlotsExhausted(false);
    setPlotSource(null);
    setPlots([]);
    setPlotScrollId(null);
    setComparePick(new Set<number>());
    setCompareModalOpen(false);
    setDebugLoaded(false);
    setDebugRows([]);
    setDebugPick(null);
    setDebugScrollId(null);
    setDebugEvent(null);
    setDebugImgDataUrl(null);
    await loadTaskDoc();
    await loadConsole(true);
    if (activeTab() === "plots") {
      setPlotsLoaded(true);
      await loadScalarsPanel(false);
    }
    if (activeTab() === "debug") {
      setDebugLoaded(true);
      await loadDebugMetrics();
    }
  }

  return (
    <div class="page max-w-[100dvw]">
      <Toolbar
        leading={
          <button
            type="button"
            class="icon-btn"
            title="Back to experiments"
            onClick={() =>
              goTasks(
                props.serverUrl,
                props.serverName,
                props.projectId,
                props.projectName,
              )
            }
          >
            <BackIcon />
          </button>
        }
        title={props.taskName}
        subtitle={props.projectName}
        actions={
          <button
            type="button"
            class="icon-btn"
            title="Refresh"
            onClick={() => void refreshAll()}
          >
            <RefreshIcon />
          </button>
        }
      />

      <div class="experiment-tabs touch-pan-x" role="tablist">
        <For each={TABS}>
          {(t) => (
            <button
              type="button"
              role="tab"
              class={`experiment-tab ${activeTab() === t.id ? "active" : ""}`}
              aria-selected={activeTab() === t.id}
              onClick={() => setActiveTab(t.id)}
            >
              {t.label}
            </button>
          )}
        </For>
      </div>

      <div class="page-scroll">
        <Show when={error()}>
          <div class="experiment-panel">
            <div class="banner banner-error">{error()}</div>
          </div>
        </Show>

        <Show when={activeTab() === "console"}>
          <div class="experiment-panel">
            <Show when={logLoading() && logEvents().length === 0}>
              <p class="text-muted">Loading console…</p>
            </Show>
            <div class="console-box">
              <For each={logEvents()}>
                {(ev) => <div class="console-line">{logLine(ev)}</div>}
              </For>
            </div>
            <div class="debug-actions" style={{ "margin-top": "var(--space-3)" }}>
              <button
                type="button"
                class="btn-secondary"
                disabled={logLoading() || logExhausted()}
                onClick={() => void loadConsole(false)}
              >
                {logExhausted() ? "No more logs" : "Load older"}
              </button>
              <button
                type="button"
                class="btn-secondary"
                disabled={logLoading()}
                onClick={() => void loadConsole(true)}
              >
                Refresh tail
              </button>
            </div>
          </div>
        </Show>

        <Show when={activeTab() === "artifacts"}>
          <div class="experiment-panel">
            <Show when={loadingTask()}>
              <p class="text-muted">Loading task…</p>
            </Show>
            <Show when={!loadingTask() && artifactRows().length === 0}>
              <p class="text-muted">No artifacts on this task.</p>
            </Show>
            <Show when={artifactRows().length > 0}>
              <p class="mb-3 text-sm leading-snug text-muted">
                Rows come from <code>task.artifacts</code> and <code>execution.artifacts</code> (including
                the map form returned by the API). Download uses your ClearML token when the URL is
                reachable with Bearer auth (direct file URL or same-origin artifact link).
              </p>
              <div class="artifact-table-shell -mx-1 px-1 sm:mx-0 sm:px-0">
                <table class="artifact-table min-w-[720px] sm:min-w-0">
                <thead>
                  <tr>
                    <th>Key</th>
                    <th>Type</th>
                    <th>Mode</th>
                    <th>Slot / hash</th>
                    <th>Storage URI</th>
                    <th>Web path</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  <For each={artifactRows()}>
                    {(a) => (
                      <tr>
                        <td>{a.key}</td>
                        <td class="text-muted">{a.type ?? "—"}</td>
                        <td>{a.mode ?? "—"}</td>
                        <td
                          class="kv-mono text-muted"
                          style={{ "max-width": "140px" }}
                          title={a.slotId ?? a.hash}
                        >
                          {(a.slotId ?? a.hash)
                            ? (a.slotId ?? a.hash)!.length > 18
                              ? `${(a.slotId ?? a.hash)!.slice(0, 16)}…`
                              : (a.slotId ?? a.hash)!
                            : "—"}
                        </td>
                        <td
                          style={{
                            "word-break": "break-all",
                            "font-size": "var(--text-xs)",
                            "max-width": "220px",
                          }}
                          title={a.uri || undefined}
                        >
                          {a.uri.trim() ? a.uri : "—"}
                        </td>
                        <td
                          class="kv-mono text-muted"
                          style={{
                            "font-size": "var(--text-xs)",
                            "max-width": "200px",
                            "word-break": "break-all",
                          }}
                          title={a.webUrl}
                        >
                          {a.webUrl.length > 48 ? `${a.webUrl.slice(0, 46)}…` : a.webUrl}
                        </td>
                        <td>
                          <div class="artifact-actions">
                            <button
                              type="button"
                              class="btn-secondary"
                              disabled={!httpOpenable(a.uri)}
                              title={
                                httpOpenable(a.uri)
                                  ? "Open storage URL"
                                  : "No http(s) storage URL"
                              }
                              onClick={() => void openArtifact(a.uri)}
                            >
                              Open source
                            </button>
                            <button
                              type="button"
                              class="btn-secondary"
                              title="Open ClearML web UI for this artifact (browser session)"
                              onClick={() => void openArtifactWeb(a.webUrl)}
                            >
                              Open web
                            </button>
                            <button
                              type="button"
                              class="btn-secondary"
                              title="Download with API token (direct URL, or web artifact URL)"
                              onClick={() => void downloadArtifactRow(a)}
                            >
                              Download
                            </button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </For>
                </tbody>
              </table>
              </div>
            </Show>
          </div>
        </Show>

        <Show when={activeTab() === "config"}>
          <div class="experiment-panel">
            <Show when={loadingTask()}>
              <p class="text-muted">Loading task…</p>
            </Show>
            <Show when={!loadingTask() && task()}>
              <ConfigViewer
                hyperparams={task()!.hyperparams}
                configuration={task()!.configuration}
              />
            </Show>
          </div>
        </Show>

        <Show when={activeTab() === "plots"}>
          <div class="experiment-panel">
            <Show when={plotsLoading() && plots().length === 0}>
              <p class="text-muted">Loading scalars…</p>
            </Show>
            <Show when={plotSource() === "histogram"}>
              <div class="scalars-hint">
                Scalar charts from <code>events.scalar_metrics_iter_histogram</code> (server-rendered
                images).
              </div>
            </Show>
            <Show when={plotSource() === "series"}>
              <div class="scalars-hint">
                Scalar curves built from <code>events.scalar_metrics_iter_raw</code> (same raw series
                as the web app Scalars tab when histogram images are empty).
              </div>
            </Show>
            <Show when={plotSource() === "plots"}>
              <div class="scalars-hint">
                No scalar histogram or raw series returned; showing saved{" "}
                <code>plot</code> events from <code>events.get_task_plots</code> instead.
              </div>
            </Show>
            <Show when={!plotsLoading() && plots().length === 0}>
              <p class="text-muted">
                No scalar charts or plot events were returned for this task.
              </p>
            </Show>
            <Show
              when={plots().some(
                (p) => extractPlotly(p) != null && plotImageUrl(p) == null,
              )}
            >
              <div class="plot-compare-toolbar">
                <span class="plot-compare-toolbar-label">
                  Overlay multiple Plotly charts on one axis (shared iteration / X). Use the
                  modebar “compare on hover” for values at the same X.
                </span>
                <div class="plot-compare-toolbar-actions">
                  <button
                    type="button"
                    class="btn-secondary"
                    disabled={comparePick().size < 2}
                    onClick={() => setCompareModalOpen(true)}
                  >
                    Open combined view ({comparePick().size} selected)
                  </button>
                  <button
                    type="button"
                    class="btn-secondary"
                    disabled={comparePick().size === 0}
                    onClick={() => setComparePick(new Set<number>())}
                  >
                    Clear selection
                  </button>
                </div>
              </div>
            </Show>
            <div class="plot-grid">
              <For each={plots()}>
                {(p, plotIndex) => {
                  const url = plotImageUrl(p);
                  const idx = plotIndex();
                  const canCompare =
                    url == null && extractPlotly(p) != null;
                  return (
                    <div class="plot-card">
                      <div class="plot-card-title">{scalarPlotTitle(p)}</div>
                      <Show when={canCompare}>
                        <label class="plot-card-compare">
                          <input
                            type="checkbox"
                            checked={comparePick().has(idx)}
                            onChange={() => toggleCompareIndex(idx)}
                          />
                          <span>Include in combined view</span>
                        </label>
                      </Show>
                      <Show
                        when={url}
                        fallback={
                          <Show
                            when={extractPlotly(p)}
                            fallback={
                              <pre class="config-pre" style={{ "max-height": "240px" }}>
                                {JSON.stringify(p, null, 2)}
                              </pre>
                            }
                          >
                            <PlotlyHost plot={p} minHeight={300} />
                          </Show>
                        }
                      >
                        <img class="debug-preview" src={url!} alt="" />
                      </Show>
                    </div>
                  );
                }}
              </For>
            </div>
            <div class="debug-actions">
              <button
                type="button"
                class="btn-secondary"
                disabled={
                  plotsLoading() ||
                  plotsExhausted() ||
                  plotSource() === "histogram" ||
                  plotSource() === "series"
                }
                onClick={() => void loadScalarsPanel(true)}
              >
                {plotSource() === "histogram" || plotSource() === "series"
                  ? "All scalar charts loaded"
                  : plotsExhausted()
                    ? "No more plot events"
                    : "Load more plot events"}
              </button>
            </div>
          </div>
        </Show>

        <Show when={activeTab() === "debug"}>
          <div class="experiment-panel">
            <Show when={debugLoading() && debugRows().length === 0}>
              <p class="text-muted">Loading debug metrics…</p>
            </Show>
            <div class="debug-layout">
              <div>
                <div class="debug-metric-list">
                  <For each={debugRows()}>
                    {(row) => (
                      <button
                        type="button"
                        class={`debug-metric-btn ${
                          debugPick()?.metric === row.metric &&
                          debugPick()?.variant === row.variant
                            ? "active"
                            : ""
                        }`}
                        onClick={() => {
                          setDebugPick(row);
                          setDebugScrollId(null);
                        }}
                      >
                        {row.metric} / {row.variant}
                      </button>
                    )}
                  </For>
                </div>
                <Show when={debugRows().length === 0 && !debugLoading()}>
                  <p class="text-muted" style={{ "margin-top": "var(--space-3)" }}>
                    No debug image metrics for this task.
                  </p>
                </Show>
              </div>
              <div>
                <Show when={debugPick()}>
                  <Show
                    when={debugEventUrl(debugEvent())}
                    fallback={
                      <p class="text-muted">
                        {debugLoading()
                          ? "Loading sample…"
                          : "Pick a metric or refresh sample."}
                      </p>
                    }
                  >
                    <img
                      class="debug-preview"
                      src={debugEventUrl(debugEvent())!}
                      alt="debug"
                      style={{ "max-width": "100%", height: "auto" }}
                    />
                  </Show>
                  <Show when={debugImgDataUrl()}>
                    <img
                      class="debug-preview"
                      src={debugImgDataUrl()!}
                      alt="debug (authenticated fetch)"
                      style={{ "max-width": "100%", height: "auto", "margin-top": "var(--space-3)" }}
                    />
                  </Show>
                </Show>
                <div class="debug-actions">
                  <button
                    type="button"
                    class="btn-secondary"
                    disabled={!debugEventUrl(debugEvent())}
                    onClick={() => void openDebugExternal()}
                  >
                    Open image (browser)
                  </button>
                  <button
                    type="button"
                    class="btn-secondary"
                    disabled={!debugEventUrl(debugEvent()) || debugLoading()}
                    onClick={() => void loadDebugImageInApp()}
                  >
                    Load with session (in-app)
                  </button>
                  <button
                    type="button"
                    class="btn-secondary"
                    disabled={!debugScrollId() || debugLoading()}
                    onClick={() => void debugNext()}
                  >
                    Next sample
                  </button>
                  <button
                    type="button"
                    class="btn-secondary"
                    disabled={!debugPick() || debugLoading()}
                    onClick={() => void loadDebugSample(true)}
                  >
                    Refresh sample
                  </button>
                </div>
                <Show when={debugPick()}>
                  <p
                    class="text-muted"
                    style={{
                      "margin-top": "var(--space-3)",
                      "font-size": "var(--text-xs)",
                    }}
                  >
                    If the image fails to load, use “Load with session” for
                    file-server URLs that require your ClearML token.
                  </p>
                </Show>
              </div>
            </div>
          </div>
        </Show>
      </div>

      <Show when={compareModalOpen()}>
        <div
          class="plot-modal-backdrop"
          role="presentation"
          onClick={() => setCompareModalOpen(false)}
        >
          <div
            class="plot-modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="plot-combined-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div class="plot-modal-header">
              <h2 id="plot-combined-title" class="plot-modal-title">
                Combined scalars
              </h2>
              <button
                type="button"
                class="icon-btn plot-modal-close"
                title="Close"
                onClick={() => setCompareModalOpen(false)}
              >
                ×
              </button>
            </div>
            <Show
              when={combinedComparePlot()}
              fallback={
                <p class="text-muted plot-modal-fallback">
                  Select at least two charts with the checkboxes, then open this view again.
                </p>
              }
            >
              {(merged) => <PlotlyHost plot={merged()!} minHeight={420} />}
            </Show>
          </div>
        </div>
      </Show>
    </div>
  );
}
