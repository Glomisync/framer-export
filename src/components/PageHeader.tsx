import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import type { ReactNode } from "react";

interface PageHeaderProps {
  /** The gold label above the title: which part of the product this is. */
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  /** A smaller line under the description: plan state, totals, limits. */
  meta?: ReactNode;
  /** Right-hand slot for buttons or a status badge. */
  actions?: ReactNode;
  /** Center the block, for pages that lead with a statement. */
  centered?: boolean;
  className?: string;
}

/**
 * The first block on every signed-in page: eyebrow, display title,
 * description, and an optional right-hand action.
 *
 * Every page used to lay this out by hand, which is how the type ramp and
 * spacing drifted apart between them. One component keeps the pages of the
 * product reading as one product.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  meta,
  actions,
  centered = false,
  className,
}: PageHeaderProps) {
  return (
    <motion.header
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className={cn(
        "flex flex-col gap-5",
        centered
          ? "items-center text-center"
          : actions
            ? "sm:flex-row sm:items-end sm:justify-between"
            : "",
        className,
      )}
    >
      <div className={cn("min-w-0", centered && "flex flex-col items-center")}>
        <p className="text-[13px] font-medium tracking-[0.02em] text-measure-soft">
          {eyebrow}
        </p>
        <h1 className="mt-4 text-balance font-display text-[clamp(40px,4.6vw,64px)] font-semibold leading-[1.04] tracking-[-0.03em]">
          {title}
        </h1>
        {description && (
          <p className="mt-5 max-w-130 text-pretty text-[17px] leading-[1.6] text-canvas-muted">
            {description}
          </p>
        )}
        {meta && (
          <p className="mt-4 text-[13px] leading-[1.5] text-canvas-faint">
            {meta}
          </p>
        )}
      </div>
      {actions && <div className="shrink-0">{actions}</div>}
    </motion.header>
  );
}
