import { For, Show } from "solid-js";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

function cellValue(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

interface ParamRow {
  name: string;
  value: string;
  type?: string;
  description?: string;
}

function rowsFromSectionBody(body: unknown): ParamRow[] {
  if (!isRecord(body)) return [];
  let params: Record<string, unknown> | null = null;
  const wrapped = body.params;
  if (isRecord(wrapped)) {
    params = wrapped;
  } else {
    const rest: Record<string, unknown> = { ...body };
    delete rest.section;
    delete rest.name;
    const vals = Object.values(rest);
    if (
      vals.length > 0 &&
      vals.every((v) => isRecord(v) && ("value" in v || "type" in v))
    ) {
      params = rest;
    }
  }
  if (!params) return [];
  const out: ParamRow[] = [];
  for (const [fallbackKey, raw] of Object.entries(params)) {
    if (!isRecord(raw)) {
      out.push({ name: fallbackKey, value: cellValue(raw) });
      continue;
    }
    const name =
      typeof raw.name === "string" && raw.name.length > 0
        ? raw.name
        : fallbackKey;
    out.push({
      name,
      value: cellValue(raw.value),
      type: typeof raw.type === "string" ? raw.type : undefined,
      description:
        typeof raw.description === "string" ? raw.description : undefined,
    });
  }
  return out;
}

function hyperparamSections(hp: unknown): { title: string; rows: ParamRow[] }[] {
  if (!isRecord(hp)) return [];
  const sections: { title: string; rows: ParamRow[] }[] = [];
  for (const [sectionKey, body] of Object.entries(hp)) {
    const title =
      isRecord(body) && typeof body.section === "string" && body.section
        ? body.section
        : sectionKey;
    const rows = rowsFromSectionBody(body);
    if (rows.length > 0) sections.push({ title, rows });
  }
  return sections;
}

function configurationRows(cfg: unknown): ParamRow[] {
  if (!isRecord(cfg)) return [];
  const out: ParamRow[] = [];
  for (const [mapKey, raw] of Object.entries(cfg)) {
    if (!isRecord(raw)) {
      out.push({ name: mapKey, value: cellValue(raw) });
      continue;
    }
    const name =
      typeof raw.name === "string" && raw.name.length > 0 ? raw.name : mapKey;
    out.push({
      name,
      value: cellValue(raw.value),
      type: typeof raw.type === "string" ? raw.type : undefined,
      description:
        typeof raw.description === "string" ? raw.description : undefined,
    });
  }
  return out;
}

export default function ConfigViewer(props: {
  hyperparams: unknown;
  configuration: unknown;
}) {
  const sections = () => hyperparamSections(props.hyperparams);
  const cfgRows = () => configurationRows(props.configuration);
  const empty = () => sections().length === 0 && cfgRows().length === 0;
  const rawFallbackJson = () => {
    if (!empty()) return null;
    const o: Record<string, unknown> = {};
    if (props.hyperparams != null) o.hyperparams = props.hyperparams;
    if (props.configuration != null) o.configuration = props.configuration;
    return Object.keys(o).length > 0 ? JSON.stringify(o, null, 2) : null;
  };

  return (
    <div class="config-viewer w-full min-w-0 max-w-full">
      <Show when={empty() && !rawFallbackJson()}>
        <p class="text-muted">No hyperparameters or configuration on this task.</p>
      </Show>
      <Show when={empty() && rawFallbackJson()}>
        <details class="config-raw-fallback">
          <summary class="text-muted">
            Structured fields not recognized — show raw JSON
          </summary>
          <pre class="config-pre">{rawFallbackJson()}</pre>
        </details>
      </Show>

      <For each={sections()}>
        {(sec) => (
          <section class="config-section">
            <h3 class="config-section-title">{sec.title}</h3>
            <div class="artifact-table-shell">
            <table class="kv-table min-w-[520px] sm:min-w-0">
              <thead>
                <tr>
                  <th>Parameter</th>
                  <th>Value</th>
                  <th>Type</th>
                </tr>
              </thead>
              <tbody>
                <For each={sec.rows}>
                  {(row) => (
                    <tr>
                      <td class="kv-mono">{row.name}</td>
                      <td class="kv-value">{row.value}</td>
                      <td class="text-muted">{row.type ?? "—"}</td>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
            </div>
            <For each={sec.rows}>
              {(row) => (
                <Show when={row.description && row.description.trim().length > 0}>
                  <p class="config-row-desc text-muted">{row.description}</p>
                </Show>
              )}
            </For>
          </section>
        )}
      </For>

      <Show when={cfgRows().length > 0}>
        <section class="config-section">
          <h3 class="config-section-title">Configuration</h3>
          <div class="artifact-table-shell">
          <table class="kv-table min-w-[520px] sm:min-w-0">
            <thead>
              <tr>
                <th>Name</th>
                <th>Value</th>
                <th>Type</th>
              </tr>
            </thead>
            <tbody>
              <For each={cfgRows()}>
                {(row) => (
                  <tr>
                    <td class="kv-mono">{row.name}</td>
                    <td class="kv-value">{row.value}</td>
                    <td class="text-muted">{row.type ?? "—"}</td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
          </div>
          <For each={cfgRows()}>
            {(row) => (
              <Show when={row.description && row.description.trim().length > 0}>
                <p class="config-row-desc text-muted">
                  <strong>{row.name}:</strong> {row.description}
                </p>
              </Show>
            )}
          </For>
        </section>
      </Show>
    </div>
  );
}
