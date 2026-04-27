import type { JSX } from "solid-js";

export default function Skeleton(props: {
  width?: string;
  height?: string;
  style?: JSX.CSSProperties;
}) {
  return (
    <div
      class="skeleton"
      style={{
        width: props.width ?? "100%",
        height: props.height ?? "14px",
        ...(props.style || {}),
      }}
    />
  );
}
