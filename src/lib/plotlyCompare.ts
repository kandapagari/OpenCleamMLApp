import { extractPlotly, isRecord, scalarPlotTitle } from "./plotlyExtract";

function traceName(trace: object, fallback: string): string {
  if (!isRecord(trace)) return fallback;
  const n = trace.name;
  if (typeof n === "string" && n.length > 0) return `${fallback}: ${n}`;
  return fallback;
}

/** Merge several Plotly figures into one cartesian chart (shared X, one Y axis). */
export function mergePlotsForCompare(
  items: readonly unknown[],
  indices: readonly number[],
): { plot: { data: object[]; layout: object } } | null {
  const traces: object[] = [];
  for (const idx of indices) {
    const item = items[idx];
    if (item === undefined) continue;
    const pl = extractPlotly(item);
    if (!pl) continue;
    const title = scalarPlotTitle(item);
    for (const tr of pl.data) {
      const named = { ...tr, name: traceName(tr, title) };
      traces.push(named);
    }
  }
  if (traces.length === 0) return null;
  return {
    plot: {
      data: traces,
      layout: {
        title: { text: "Combined scalars" },
        margin: { l: 56, r: 24, t: 48, b: 48 },
        showlegend: true,
        legend: { orientation: "h", yanchor: "bottom", y: 1.02, xanchor: "left", x: 0 },
        hovermode: "x unified",
        dragmode: "zoom",
      },
    },
  };
}
