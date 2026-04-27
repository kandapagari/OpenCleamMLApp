/**
 * ClearML task artifacts: `execution.artifacts` is often a **map** (id → artifact),
 * not an array — the web UI path is
 * `/projects/{project}/tasks/{task}/artifacts/{key}/{artifactSlotId}`.
 */

import { fetchUrlBase64 } from "./clearml";

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

export function httpOpenable(uri: string): boolean {
  const u = uri.trim();
  return u.startsWith("https://") || u.startsWith("http://");
}

export function artifactUri(a: Record<string, unknown>): string {
  const direct = a.uri ?? a.url;
  if (typeof direct === "string" && direct.length > 0) return direct;
  const td = a.type_data;
  if (isRecord(td)) {
    for (const k of ["uri", "url", "storage_uri"]) {
      const v = td[k];
      if (typeof v === "string" && v.length > 0) return v;
    }
  }
  return "";
}

/** Flatten `task.artifacts[]`, `execution.artifacts[]`, and `execution.artifacts{}`. */
export function collectArtifactObjects(task: Record<string, unknown> | null): unknown[] {
  if (!task) return [];
  const acc: unknown[] = [];
  const root = task.artifacts;
  if (Array.isArray(root)) acc.push(...root);
  const ex = task.execution;
  if (!isRecord(ex) || ex.artifacts == null) return acc;
  const art = ex.artifacts;
  if (Array.isArray(art)) {
    acc.push(...art);
    return acc;
  }
  if (isRecord(art)) {
    for (const [slotId, entry] of Object.entries(art)) {
      if (isRecord(entry)) acc.push({ ...entry, __slotId: slotId });
      else acc.push(entry);
    }
  }
  return acc;
}

export type ParsedArtifact = {
  key: string;
  uri: string;
  type?: string;
  mode?: string;
  hash?: string;
  /** Map key from `execution.artifacts` (used in web UI URL). */
  slotId?: string;
  /** Direct link to ClearML web app artifact viewer / download. */
  webUrl: string;
};

export function clearmlArtifactWebUrl(opts: {
  serverUrl: string;
  projectId: string;
  taskId: string;
  artifactKey: string;
  /** From artifact map key, or hash, or key fallback. */
  navId: string;
}): string {
  const base = opts.serverUrl.trim().replace(/\/$/, "");
  const p = encodeURIComponent(opts.projectId);
  const t = encodeURIComponent(opts.taskId);
  const k = encodeURIComponent(opts.artifactKey);
  const n = encodeURIComponent(opts.navId);
  return `${base}/projects/${p}/tasks/${t}/artifacts/${k}/${n}`;
}

function navIdForArtifact(
  a: Record<string, unknown>,
  key: string,
): string {
  const sid = a.__slotId;
  if (typeof sid === "string" && sid.length > 0) return sid;
  const h = a.hash;
  if (typeof h === "string" && h.length > 0) return h;
  return key;
}

export function parseArtifacts(
  task: Record<string, unknown> | null,
  serverUrl: string,
  projectId: string,
  taskId: string,
): ParsedArtifact[] {
  const raw = collectArtifactObjects(task);
  const out: ParsedArtifact[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const key =
      typeof item.key === "string"
        ? item.key
        : typeof item.name === "string"
          ? item.name
          : "?";
    const uri = artifactUri(item);
    const hash = typeof item.hash === "string" ? item.hash : undefined;
    const typ = typeof item.type === "string" ? item.type : undefined;
    const mode = typeof item.mode === "string" ? item.mode : undefined;
    const slotId =
      typeof item.__slotId === "string" ? item.__slotId : undefined;
    const navId = navIdForArtifact(item, key);
    const webUrl = clearmlArtifactWebUrl({
      serverUrl,
      projectId,
      taskId,
      artifactKey: key,
      navId,
    });
    out.push({ key, uri, type: typ, mode, hash, slotId, webUrl });
  }
  return out;
}

function guessExtension(mime: string | null | undefined): string {
  if (!mime) return ".bin";
  const m = mime.split(";")[0]?.trim().toLowerCase() ?? "";
  if (m === "text/plain") return ".txt";
  if (m === "application/json") return ".json";
  if (m === "application/octet-stream") return ".bin";
  if (m === "application/x-yaml" || m === "text/yaml") return ".yaml";
  if (m === "text/csv") return ".csv";
  if (m === "image/png") return ".png";
  if (m === "image/jpeg") return ".jpg";
  if (m === "application/pdf") return ".pdf";
  if (m.startsWith("text/")) return ".txt";
  return ".bin";
}

export function safeArtifactFilename(key: string, mime?: string | null): string {
  const sanitized = key.replace(/[^\w.\-]+/g, "_").slice(0, 120) || "artifact";
  if (/\.[a-zA-Z0-9]{1,8}$/.test(sanitized)) return sanitized;
  return `${sanitized}${guessExtension(mime)}`;
}

/** Download bytes via ClearML session (Bearer) and trigger browser save. */
export async function downloadArtifactBytes(opts: {
  serverUrl: string;
  url: string;
  /** Logical name (key); extension comes from Content-Type when missing. */
  basename: string;
}): Promise<void> {
  const r = await fetchUrlBase64(opts.serverUrl, opts.url);
  const filename = safeArtifactFilename(opts.basename, r.mime);
  const bin = atob(r.data_base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], {
    type: r.mime?.split(";")[0]?.trim() || "application/octet-stream",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
