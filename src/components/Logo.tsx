import { cn } from "@/lib/utils";

interface LogoProps {
  /** Size and rounding utilities applied by the caller. */
  className?: string;
}

/**
 * The Framer Export brand mark: a gold-gradient "F" on a black rounded square,
 * matching the app icon in `public/logo.svg`.
 */
export function Logo({ className }: LogoProps) {
  return (
    <img
      src="/logo.svg"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={cn("block shrink-0 select-none", className)}
    />
  );
}
