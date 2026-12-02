import * as React from "react"
import { cn } from "~/lib/utils"
import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui"

import toggleStyles from "~/components/ui/toggle.module.scss"
import type { ToggleSize, ToggleVariant } from "~/components/ui/toggle"
import styles from "./toggle-group.module.scss"

const ToggleGroupContext = React.createContext<{
  variant?: ToggleVariant
  size?: ToggleSize
  spacing?: number
  orientation?: "horizontal" | "vertical"
}>({
  size: "default",
  variant: "default",
  spacing: 2,
  orientation: "horizontal",
})

function ToggleGroup({
  className,
  variant,
  size,
  spacing = 2,
  orientation = "horizontal",
  children,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Root> & {
  variant?: ToggleVariant
  size?: ToggleSize
  spacing?: number
  orientation?: "horizontal" | "vertical"
}) {
  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      data-variant={variant}
      data-size={size}
      data-spacing={spacing}
      data-orientation={orientation}
      style={{ "--gap": `${spacing}px` } as React.CSSProperties}
      className={cn(styles.group, className)}
      {...props}
    >
      <ToggleGroupContext.Provider value={{ variant, size, spacing, orientation }}>
        {children}
      </ToggleGroupContext.Provider>
    </ToggleGroupPrimitive.Root>
  )
}

function ToggleGroupItem({
  className,
  children,
  variant = "default",
  size = "default",
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item> & {
  variant?: ToggleVariant
  size?: ToggleSize
}) {
  const context = React.useContext(ToggleGroupContext)
  const resolvedVariant = context.variant || variant
  const resolvedSize = context.size || size

  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      data-variant={resolvedVariant}
      data-size={resolvedSize}
      data-spacing={context.spacing}
      className={cn(toggleStyles.toggle, styles.item, className)}
      {...props}
    >
      {children}
    </ToggleGroupPrimitive.Item>
  )
}

export { ToggleGroup, ToggleGroupItem }
