import type { Server } from "../lib/commands";

interface Props {
  server: Server;
  onConnect: () => void;
  onDelete: () => void;
}

export default function ServerCard(props: Props) {
  return (
    <div class="server-card" onClick={() => props.onConnect()}>
      <div class="server-card-indicator" />
      <div class="server-card-info">
        <div class="server-card-name">{props.server.name}</div>
        <div class="server-card-url">{props.server.url}</div>
      </div>
      <button
        class="server-card-delete"
        onClick={(e) => {
          e.stopPropagation();
          props.onDelete();
        }}
        title="Remove server"
      >
        &times;
      </button>
    </div>
  );
}
