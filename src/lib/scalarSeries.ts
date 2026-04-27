/** Helpers for ClearML scalar metrics (web UI "Scalars" tab). */

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

/** `events.get_scalar_metrics_and_variants` → `data.metrics` shapes. */
export function parseScalarMetricsCatalog(
  data: Record<string, unknown>,
): { metric: string; variants: string[] }[] {
  const m = data.metrics;
  if (!isRecord(m)) return [];
  const out: { metric: string; variants: string[] }[] = [];
  for (const [metricName, val] of Object.entries(m)) {
    if (Array.isArray(val)) {
      const variants = val.filter((x): x is string => typeof x === "string");
      if (variants.length) out.push({ metric: metricName, variants });
      continue;
    }
    if (isRecord(val) && Array.isArray(val.variants)) {
      const variants = val.variants.filter(
        (x): x is string => typeof x === "string",
      );
      if (variants.length) out.push({ metric: metricName, variants });
    }
  }
  return out;
}

/** Histogram endpoint may expose images under a few keys depending on server version. */
export function extractHistogramImageList(
  hist: Record<string, unknown>,
): unknown[] {
  const candidates = [hist.images, hist.plots, hist.tasks];
  for (const c of candidates) {
    if (Array.isArray(c) && c.length > 0) return c;
  }
  return [];
}

/**
 * Build a Plotly payload from `events.scalar_metrics_iter_raw` `data` object.
 * Server uses `variants[variantName] = { y: number[], iter: number[] }` (or `timestamp` / `iso_time`).
 */
export function plotlyFromScalarIterRaw(
  metricName: string,
  raw: Record<string, unknown>,
): { plot: { data: object[]; layout: object }; metric: string } | null {
  const variants = raw.variants;
  if (!isRecord(variants)) return null;
  const traces: object[] = [];
  const xTitles = new Set<string>();
  for (const [variantName, series] of Object.entries(variants)) {
    if (!isRecord(series)) continue;
    const y = series.y;
    if (!Array.isArray(y) || y.length === 0) continue;
    let xKey = "iter";
    let x: unknown = series.iter;
    if (!Array.isArray(x) || x.length !== y.length) {
      x = series.timestamp;
      xKey = "timestamp";
    }
    if (!Array.isArray(x) || x.length !== y.length) {
      x = series.iso_time;
      xKey = "iso_time";
    }
    if (!Array.isArray(x) || x.length !== y.length) continue;
    xTitles.add(xKey);
    traces.push({
      type: "scatter",
      mode: "lines",
      name: variantName,
      x,
      y,
    });
  }
  if (traces.length === 0) return null;
  const xaxisTitle =
    xTitles.has("iter")
      ? "Iteration"
      : xTitles.has("timestamp")
        ? "Timestamp (ms)"
        : "Time";
  return {
    metric: metricName,
    plot: {
      data: traces,
      layout: {
        title: { text: metricName },
        margin: { l: 56, r: 16, t: 44, b: 48 },
        xaxis: { title: xaxisTitle },
        yaxis: { title: "" },
        showlegend: traces.length > 1,
      },
    },
  };
}
