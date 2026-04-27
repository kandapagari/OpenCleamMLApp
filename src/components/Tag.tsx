import type { JSX } from "solid-js";

export default function Tag(props: {
  children: JSX.Element;
  accent?: boolean;
}) {
  return (
    <span class={`tag ${props.accent ? "tag-accent" : ""}`}>
      {props.children}
    </span>
  );
}
