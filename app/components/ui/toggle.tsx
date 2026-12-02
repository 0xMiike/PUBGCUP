import * as React from "react"
import { cn } from "~/lib/utils"
import { Toggle as TogglePrimitive } from "radix-ui"
import styles from "./toggle.module.scss"

type ToggleVariant = "default" | "outline"
type ToggleSize = "default" | "sm" | "lg"

function Toggle({
  className,
  variant = "default",
  size = "default",
  ...props
}: React.ComponentProps<typeof TogglePrimitive.Root> & {
  variant?: ToggleVariant
  size?: ToggleSize
}) {
  return (
    <TogglePrimitive.Root
      data-slot="toggle"
      data-variant={variant}
      data-size={size}
      className={cn(styles.toggle, className)}
      {...props}
    />
  )
}

export { Toggle }
export type { ToggleVariant, ToggleSize }
