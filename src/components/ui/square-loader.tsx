import { cn } from "@/lib/utils";

/**
 * A 3×3 square loader.
 *
 * Nine small squares pulse in and out with staggered timing so the pattern reads
 * as "nine dots loading" — the same visual shape as the loader you sent.
 *
 * Kept dependency-free: no styled-components, no extra package. The animation
 * lives in `src/index.css`, and each square is positioned with inline margins so
 * the loader keeps the exact offsets the original had.
 */
export function SquareLoader({
  className,
  squares = 9,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { squares?: number }) {
  const count = Math.max(1, squares);

  return (
    <div
      className={cn("relative inline-flex", className)}
      style={{ width: "50px", height: "50px" }}
      {...props}
    >
      {Array.from({ length: count }, (_, i) => (
        // Each cell is a 10×10 square inside the 50px box.
        <span
          key={i}
          className="absolute block h-[10px] w-[10px] bg-canvas-muted"
          style={{
            // Center the box content; real offsets come from margins below.
            transform: "translate(-50%, -50%)",
            top: 25,
            left: 25,
            marginTop: squareMarginTopPx(i),
            marginLeft: squareMarginLeftPx(i),
            animationDelay: `${i * 75}ms`,
            animation:
              "square-pulse 675ms ease-in-out infinite alternate",
          }}
        />
      ))}
    </div>
  );
}

const squareTopMargins = [
  -25, 0, 0, 0, 0, 0, 15, 15, 15,
];
const squareLeftMargins = [
  -25, 0, 15, -25, 0, 15, -25, 0, 15,
];

function squareMarginTopPx(index: number): number {
  return squareTopMargins[index] ?? 0;
}

function squareMarginLeftPx(index: number): number {
  return squareLeftMargins[index] ?? 0;
}
