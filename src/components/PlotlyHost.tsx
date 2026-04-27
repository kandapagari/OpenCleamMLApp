import { createEffect, onCleanup } from "solid-js";
import { extractPlotly, isRecord, plotImageUrl } from "../lib/plotlyExtract";

/** Simple SVG paths (24×24) for custom modebar buttons. */
const ICON_LOG_Y = {
  width: 24,
  height: 24,
  path: "M4 20V4h2v16H4zm4 0V8l4-4 4 14 4-10v12h-2V11l-3 9-4-12-3 8v4H8zm12 0V4h2v16h-2z",
};

const ICON_JSON = {
  width: 24,
  height: 24,
  path: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm0 2.5L17.5 8H14V4.5zM8 12h8v2H8v-2zm0 4h8v2H8v-2zm0-8h3v2H8V8z",
};

function buildLogYRelayout(
  gd: HTMLElement & { _fullLayout?: Record<string, unknown> },
): Record<string, "linear" | "log"> {
  const full = gd._fullLayout;
  const patch: Record<string, "linear" | "log"> = {};
  if (full) {
    for (const key of Object.keys(full)) {
      if (!/^yaxis/.test(key)) continue;
      const ax = full[key];
      if (!ax || typeof ax !== "object") continue;
      const rec = ax as Record<string, unknown>;
      const nm = rec._name;
      if (typeof nm !== "string") continue;
      patch[`${nm}.type`] = rec.type === "log" ? "linear" : "log";
    }
  }
  if (Object.keys(patch).length === 0) {
    const y0 = full && isRecord(full.yaxis) ? full.yaxis : undefined;
    patch["yaxis.type"] = y0 && y0.type === "log" ? "linear" : "log";
  }
  return patch;
}

function downloadPlotJson(
  gd: HTMLElement & { data?: unknown[]; layout?: unknown },
) {
  const data = gd.data ?? [];
  const layout = gd.layout ?? {};
  const blob = new Blob([JSON.stringify({ data, layout }, null, 2)], {
    type: "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "plot.json";
  a.click();
  URL.revokeObjectURL(a.href);
}

export interface PlotlyHostProps {
  plot: unknown;
  /** Minimum chart height in CSS pixels (Plotly draws inside this box). */
  minHeight?: number;
}

/**
 * Interactive Plotly chart: full modebar (PNG, zoom, pan, spikes, compare-hover, …)
 * plus log-Y and JSON download. Not for static bitmap scalars.
 */
export default function PlotlyHost(props: PlotlyHostProps) {
  let host: HTMLDivElement | undefined;

  createEffect(() => {
    const el = host;
    const plot = props.plot;
    const minH = props.minHeight ?? 280;
    if (!el) return;
    if (plotImageUrl(plot)) return;
    const pl = extractPlotly(plot);
    if (!pl) return;

    const baseLayout = isRecord(pl.layout) ? pl.layout : {};
    const layout = {
      ...baseLayout,
      autosize: true,
      hovermode:
        typeof baseLayout.hovermode === "string"
          ? baseLayout.hovermode
          : "x unified",
      dragmode:
        typeof baseLayout.dragmode === "string" ? baseLayout.dragmode : "zoom",
    };

    let alive = true;
    void import("plotly.js-dist-min").then((mod) => {
      const Plotly = mod.default;
      if (!alive || !host) return;
      Plotly.purge(el);

      const config = {
        responsive: true,
        displayModeBar: true,
        displaylogo: false,
        scrollZoom: true,
        editable: false,
        toImageButtonOptions: {
          format: "png" as const,
          filename: "scalar-chart",
          scale: 2,
        },
        modeBarButtonsToRemove: [] as string[],
        modeBarButtonsToAdd: [
          {
            name: "toggleLogY",
            title: "Toggle log Y axis",
            icon: ICON_LOG_Y,
            click: (gd: HTMLElement) => {
              const patch = buildLogYRelayout(
                gd as HTMLElement & { _fullLayout?: Record<string, unknown> },
              );
              void Plotly.relayout(gd, patch);
            },
          },
          {
            name: "downloadPlotJson",
            title: "Download plot as JSON",
            icon: ICON_JSON,
            click: (gd: HTMLElement) => {
              downloadPlotJson(gd as HTMLElement & { data?: unknown[] });
            },
          },
        ],
      };

      void Plotly.newPlot(
        el,
        pl.data as never[],
        layout as never,
        config as never,
      ).then(() => {
        if (alive && host) Plotly.Plots.resize(el);
      });
    });

    const onResize = () => {
      void import("plotly.js-dist-min").then((mod) => {
        if (alive && host) mod.default.Plots.resize(el);
      });
    };
    window.addEventListener("resize", onResize);

    onCleanup(() => {
      alive = false;
      window.removeEventListener("resize", onResize);
      const h = host;
      if (h) {
        void import("plotly.js-dist-min").then((mod) => mod.default.purge(h));
      }
    });
  });

  return (
    <div
      class="plotly-host"
      ref={(el) => {
        host = el;
      }}
      style={{ "min-height": `${props.minHeight ?? 280}px` }}
    />
  );
}
