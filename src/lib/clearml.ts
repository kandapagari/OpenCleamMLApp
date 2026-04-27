import { invoke } from "@tauri-apps/api/core";

export interface Project {
  id: string;
  name: string;
  basename?: string;
  description?: string;
  tags: string[];
  system_tags: string[];
  user?: string;
  created?: string;
  last_update?: string;
  stats?: Record<string, unknown>;
}

export interface Task {
  id: string;
  name: string;
  type?: string;
  status?: string;
  status_message?: string;
  status_changed?: string;
  comment?: string;
  tags: string[];
  system_tags: string[];
  user?: string;
  project?: string;
  parent?: string;
  created?: string;
  started?: string;
  completed?: string;
  last_update?: string;
  active_duration?: number;
  last_iteration?: number;
  last_worker?: string;
}

export interface ProjectsPage {
  projects: Project[];
  scroll_id?: string | null;
}

export interface TasksPage {
  tasks: Task[];
  scroll_id?: string | null;
}

export async function loginWithKey(
  serverUrl: string,
  accessKey: string,
  secretKey: string,
): Promise<void> {
  await invoke("clearml_login_key", {
    serverUrl,
    accessKey,
    secretKey,
  });
}

export async function loginWithPassword(
  serverUrl: string,
  username: string,
  password: string,
): Promise<void> {
  await invoke("clearml_login_password", {
    serverUrl,
    username,
    password,
  });
}

export async function logout(serverUrl: string): Promise<void> {
  await invoke("clearml_logout", { serverUrl });
}

export async function isSignedIn(serverUrl: string): Promise<boolean> {
  return await invoke<boolean>("clearml_is_signed_in", { serverUrl });
}

export async function listProjects(opts: {
  serverUrl: string;
  search?: string;
  page?: number;
  pageSize?: number;
  scrollId?: string | null;
}): Promise<ProjectsPage> {
  return await invoke<ProjectsPage>("clearml_list_projects", {
    serverUrl: opts.serverUrl,
    search: opts.search,
    page: opts.page ?? 0,
    pageSize: opts.pageSize ?? 30,
    scrollId: opts.scrollId ?? null,
  });
}

export async function listTasks(opts: {
  serverUrl: string;
  projectId: string;
  search?: string;
  statusFilters?: string[];
  pageSize?: number;
  scrollId?: string | null;
}): Promise<TasksPage> {
  return await invoke<TasksPage>("clearml_list_tasks", {
    serverUrl: opts.serverUrl,
    projectId: opts.projectId,
    search: opts.search,
    statusFilters: opts.statusFilters ?? [],
    pageSize: opts.pageSize ?? 50,
    scrollId: opts.scrollId ?? null,
  });
}

export async function resolveUsers(
  serverUrl: string,
  userIds: string[],
): Promise<Record<string, string>> {
  return await invoke<Record<string, string>>("clearml_resolve_users", {
    serverUrl,
    userIds,
  });
}

/** Raw task document from `tasks.get_by_id` (includes artifacts, hyperparams, configuration). */
export async function getTask(
  serverUrl: string,
  taskId: string,
): Promise<Record<string, unknown> | null> {
  const v = await invoke<unknown>("clearml_get_task", { serverUrl, taskId });
  if (v == null || typeof v !== "object") return null;
  return v as Record<string, unknown>;
}

export interface TaskLogPage {
  events?: unknown[];
  returned?: number;
  total?: number;
}

export async function getTaskLog(opts: {
  serverUrl: string;
  taskId: string;
  batchSize?: number;
  navigateEarlier?: boolean;
  fromTimestamp?: number | null;
  order?: string | null;
}): Promise<TaskLogPage> {
  return await invoke<TaskLogPage>("clearml_get_task_log", {
    serverUrl: opts.serverUrl,
    taskId: opts.taskId,
    batchSize: opts.batchSize ?? 400,
    navigateEarlier: opts.navigateEarlier ?? true,
    fromTimestamp: opts.fromTimestamp ?? null,
    order: opts.order ?? null,
  });
}

export interface TaskPlotsPage {
  plots?: unknown[];
  scroll_id?: string | null;
  returned?: number;
  total?: number;
}

export async function getTaskPlots(opts: {
  serverUrl: string;
  taskId: string;
  iters?: number | null;
  scrollId?: string | null;
  noScroll?: boolean;
}): Promise<TaskPlotsPage> {
  return await invoke<TaskPlotsPage>("clearml_get_task_plots", {
    serverUrl: opts.serverUrl,
    taskId: opts.taskId,
    iters: opts.iters ?? null,
    scrollId: opts.scrollId ?? null,
    noScroll: opts.noScroll ?? false,
  });
}

/** Metric names → variant lists (same as web UI scalar picker). */
export async function getScalarMetricsAndVariants(
  serverUrl: string,
  taskId: string,
): Promise<Record<string, unknown>> {
  return await invoke<Record<string, unknown>>(
    "clearml_get_scalar_metrics_and_variants",
    { serverUrl, taskId },
  );
}

/** Plotly figure objects for scalar curves (web UI "Scalars" graphs). */
export async function scalarMetricsIterRaw(opts: {
  serverUrl: string;
  taskId: string;
  /** `{ "metric": string, "variants": string[] }` */
  metric: Record<string, unknown>;
  key?: string | null;
  batchSize?: number | null;
  scrollId?: string | null;
}): Promise<Record<string, unknown>> {
  return await invoke<Record<string, unknown>>("clearml_scalar_metrics_iter_raw", {
    serverUrl: opts.serverUrl,
    taskId: opts.taskId,
    metric: opts.metric,
    key: opts.key ?? "iter",
    batchSize: opts.batchSize ?? 15000,
    scrollId: opts.scrollId ?? null,
  });
}

export async function getScalarMetricsIterHistogram(opts: {
  serverUrl: string;
  taskId: string;
  key?: string | null;
  /** Max 6000 per ClearML API validation. */
  samples?: number | null;
}): Promise<{ images?: unknown[] }> {
  const raw = opts.samples ?? 6000;
  const samples = Math.min(6000, Math.max(0, Math.floor(raw)));
  return await invoke<{ images?: unknown[] }>(
    "clearml_scalar_metrics_iter_histogram",
    {
      serverUrl: opts.serverUrl,
      taskId: opts.taskId,
      key: opts.key ?? "iter",
      samples,
    },
  );
}

export async function getTaskMetrics(opts: {
  serverUrl: string;
  taskIds: string[];
  eventType?: string | null;
}): Promise<Record<string, unknown>> {
  return await invoke<Record<string, unknown>>("clearml_get_task_metrics", {
    serverUrl: opts.serverUrl,
    taskIds: opts.taskIds,
    eventType: opts.eventType ?? null,
  });
}

export async function debugImages(opts: {
  serverUrl: string;
  metrics: Record<string, unknown>[];
  iters?: number | null;
  scrollId?: string | null;
  navigateEarlier?: boolean | null;
  refresh?: boolean | null;
}): Promise<Record<string, unknown>> {
  return await invoke<Record<string, unknown>>("clearml_debug_images", {
    serverUrl: opts.serverUrl,
    metrics: opts.metrics,
    iters: opts.iters ?? null,
    scrollId: opts.scrollId ?? null,
    navigateEarlier: opts.navigateEarlier ?? null,
    refresh: opts.refresh ?? null,
  });
}

export async function getDebugImageSample(opts: {
  serverUrl: string;
  taskId: string;
  metric: string;
  variant: string;
  iteration?: number | null;
  scrollId?: string | null;
  refresh?: boolean;
  navigateCurrentMetric?: boolean;
}): Promise<Record<string, unknown>> {
  return await invoke<Record<string, unknown>>("clearml_get_debug_image_sample", {
    serverUrl: opts.serverUrl,
    taskId: opts.taskId,
    metric: opts.metric,
    variant: opts.variant,
    iteration: opts.iteration ?? null,
    scrollId: opts.scrollId ?? null,
    refresh: opts.refresh ?? false,
    navigateCurrentMetric: opts.navigateCurrentMetric ?? true,
  });
}

export async function nextDebugImageSample(opts: {
  serverUrl: string;
  taskId: string;
  scrollId: string;
  navigateEarlier?: boolean | null;
  nextIteration?: boolean | null;
}): Promise<Record<string, unknown>> {
  return await invoke<Record<string, unknown>>("clearml_next_debug_image_sample", {
    serverUrl: opts.serverUrl,
    taskId: opts.taskId,
    scrollId: opts.scrollId,
    navigateEarlier: opts.navigateEarlier ?? null,
    nextIteration: opts.nextIteration ?? null,
  });
}

export interface FetchedBytes {
  data_base64: string;
  mime?: string | null;
}

export async function fetchUrlBase64(
  serverUrl: string,
  url: string,
): Promise<FetchedBytes> {
  return await invoke<FetchedBytes>("clearml_fetch_url_base64", {
    serverUrl,
    url,
  });
}
