import { statusClass, statusLabel } from "../lib/format";

export default function StatusBadge(props: { status?: string | null }) {
  const cls = statusClass(props.status);
  return (
    <span class={`badge status-${cls}`}>
      <span class="badge-dot" />
      {statusLabel(props.status)}
    </span>
  );
}
