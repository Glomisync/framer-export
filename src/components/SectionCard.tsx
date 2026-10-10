import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface SectionCardProps {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  /** Right-hand slot in the header row: a badge, a small status. */
  headerExtra?: ReactNode;
  /** `danger` tints the icon and border for irreversible actions. */
  tone?: "default" | "danger";
  className?: string;
  children: ReactNode;
}

/**
 * A settings-style card: an icon tile, a title and description, a hairline,
 * then the controls. Every section of the account pages uses it so the cards
 * are the same size, hit the same rhythm, and only differ in what they hold.
 */
export function SectionCard({
  icon: Icon,
  title,
  description,
  headerExtra,
  tone = "default",
  className,
  children,
}: SectionCardProps) {
  return (
    <section
      className={cn(
        "overflow-hidden rounded-[20px] border bg-panel shadow-panel",
        tone === "danger" ? "border-info-red/25" : "border-panel-border",
        className,
      )}
    >
      <div className="flex items-start gap-3.5 p-6">
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-[12px]",
            tone === "danger"
              ? "bg-info-red/12 text-info-red"
              : "bg-pill text-canvas-foreground",
          )}
        >
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <h2 className="font-display text-[20px] font-medium leading-tight">
              {title}
            </h2>
            {headerExtra}
          </div>
          {description && (
            <p className="mt-1.5 text-[15px] leading-[1.55] text-canvas-muted">
              {description}
            </p>
          )}
        </div>
      </div>
      <Separator className="bg-panel-border" />
      <div className="p-6">{children}</div>
    </section>
  );
}
