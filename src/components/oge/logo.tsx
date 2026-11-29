/** Approved Stone & Ochre wordmark (Stage 1). Keep the SVG paths and mark colors intact. */
export function PathyLogo({
  size = "sm",
  className,
  markOnly = false,
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
  markOnly?: boolean;
}) {
  const height = size === "lg" ? 54 : size === "md" ? 42 : 32;
  const width = markOnly ? height : Math.round(height * (388.396 / 120));
  return (
    <img
      src={markOnly ? "/brand/pathy-mark.svg" : "/brand/pathy-logo.svg"}
      alt="Pathy"
      className={className}
      width={width}
      height={height}
      style={{ display: "block", width, height, maxWidth: "100%", objectFit: "contain" }}
    />
  );
}
