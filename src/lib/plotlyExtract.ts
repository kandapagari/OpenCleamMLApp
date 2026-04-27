/** Shared helpers for Plotly payloads (ClearML scalars / plot events). */

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

export function extractPlotly(
  fig: unknown,
): { data: object[]; layout: object } | null {
  if (!isRecord(fig)) return null;
  if (fig.figure != null) {
    return extractPlotly(fig.figure);
  }
  let plot: unknown = fig.plot ?? fig.plotly;
  if (typeof plot === "string") {
    try {
      plot = JSON.parse(plot) as unknown;
    } catch {
      return null;
    }
  }
  if (isRecord(plot) && Array.isArray(plot.data)) {
    const layout = isRecord(plot.layout) ? plot.layout : {};
    return { data: plot.data as object[], layout };
  }
  if (Array.isArray(fig.data)) {
    const layout = isRecord(fig.layout) ? fig.layout : {};
    return { data: fig.data as object[], layout };
  }
  return null;
}

export function plotImageUrl(plot: unknown): string | null {
  if (!isRecord(plot)) return null;
  for (const k of ["url", "src"]) {
    const u = plot[k];
    if (
      typeof u === "string" &&
      (u.startsWith("http://") || u.startsWith("https://"))
    )
      return u;
  }
  const image = plot.image;
  if (isRecord(image)) {
    const u = image.url ?? image.src;
    if (
      typeof u === "string" &&
      (u.startsWith("http://") || u.startsWith("https://"))
    )
      return u;
  }
  const img = plot.img;
  if (isRecord(img)) {
    const u = img.url ?? img.src;
    if (
      typeof u === "string" &&
      (u.startsWith("http://") || u.startsWith("https://"))
    )
      return u;
  }
  return null;
}

export function scalarPlotTitle(item: unknown): string {
  if (!isRecord(item)) return "Metric plot";
  const m = item.metric;
  const v = item.variant;
  const parts: string[] = [];
  if (typeof m === "string" && m) parts.push(m);
  if (typeof v === "string" && v) parts.push(v);
  return parts.length ? parts.join(" · ") : "Metric plot";
}
