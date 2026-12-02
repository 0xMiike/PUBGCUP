import * as React from "react"
import { Slot } from "radix-ui"
import { cn } from "~/lib/utils"
import styles from "./badge.module.scss"

type BadgeVariant = "default" | "secondary" | "destructive" | "outline" | "ghost" | "link"

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> & { variant?: BadgeVariant; asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(styles.badge, className)}
      {...props}
    />
  )
}

export { Badge }
export type { BadgeVariant }
