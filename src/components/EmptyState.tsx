import type { JSX } from "solid-js";

export default function EmptyState(props: {
  icon?: JSX.Element;
  title: string;
  description?: string;
  action?: JSX.Element;
}) {
  return (
    <div class="empty-state">
      {props.icon && <div class="empty-state-icon">{props.icon}</div>}
      <div class="empty-state-title">{props.title}</div>
      {props.description && (
        <div class="empty-state-desc">{props.description}</div>
      )}
      {props.action}
    </div>
  );
}
