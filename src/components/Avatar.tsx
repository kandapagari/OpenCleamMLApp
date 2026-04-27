import { hashHue, initials } from "../lib/format";

export default function Avatar(props: {
  name?: string | null;
  id?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const hue = () => hashHue(props.id || props.name);
  const style = () => ({
    background: `linear-gradient(135deg, hsl(${hue()}, 68%, 52%), hsl(${
      (hue() + 30) % 360
    }, 68%, 42%))`,
  });
  const sizeClass =
    props.size === "md" ? "avatar-md" : props.size === "lg" ? "avatar-lg" : "";
  return (
    <span class={`avatar ${sizeClass}`} style={style()} title={props.name || ""}>
      {initials(props.name || "?")}
    </span>
  );
}
