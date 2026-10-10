import { cn } from "@/lib/utils";

/**
 * A 3×3 square loader.
 *
 * Nine small squares pulse in and out with staggered timing so the pattern
 * reads as "nine dots loading".
 *
 * It is a plain CSS grid, so it takes its size from the caller (`size-3`, and
 * so on) and its colour from the current text colour. An earlier version
 * hard-coded a 50px box in an inline style, which quietly won over every
 * `h-[14px] w-[14px]` a call site passed and left the loader at full size
 * inside small buttons. Only the animation lives in `src/index.css`.
 */
export function SquareLoader({
  className,
  squares = 9,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { squares?: number }) {
  const count = Math.max(1, squares);

  return (
    <div
      role="status"
      aria-label="Loading"
      className={cn(
        "grid size-5 shrink-0 grid-cols-3 gap-[2px] text-canvas-muted",
        className,
      )}
      {...props}
    >
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="aspect-square w-full bg-current"
          style={{
            animation: "square-pulse 675ms ease-in-out infinite alternate",
            animationDelay: `${i * 75}ms`,
          }}
        />
      ))}
    </div>
  );
}
