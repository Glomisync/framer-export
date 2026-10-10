import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { Toaster as Sonner, type ToasterProps } from "sonner"

/**
 * Toasts, dressed in the product's own palette.
 *
 * The product is dark-only, so the theme is pinned rather than read from the
 * OS: a light toast on this canvas reads as a flash of a different app. The
 * surfaces match the panels the rest of the UI uses.
 */
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="dark"
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      toastOptions={{
        classNames: {
          toast:
            "!rounded-[14px] !border !border-panel-border !bg-panel !font-sans !text-canvas-foreground !shadow-pop",
          title: "!text-[14px] !font-medium",
          description: "!text-[13px] !leading-[1.5] !text-canvas-muted",
          actionButton:
            "!rounded-full !bg-canvas-foreground !px-3 !text-[13px] !font-medium !text-canvas",
          cancelButton:
            "!rounded-full !bg-pill !px-3 !text-[13px] !font-medium !text-canvas-muted",
          success: "!border-frame/25",
          error: "!border-info-red/30",
          warning: "!border-measure-soft/30",
          info: "!border-canvas-foreground/20",
        },
      }}
      style={
        {
          "--normal-bg": "#0f0f10",
          "--normal-text": "#ffffff",
          "--normal-border": "#1f1f21",
          "--border-radius": "14px",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
