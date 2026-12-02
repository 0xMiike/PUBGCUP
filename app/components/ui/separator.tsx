import * as React from "react"
import { cn } from "~/lib/utils"
import { Separator as SeparatorPrimitive } from "radix-ui"
import styles from "./separator.module.scss"

function Separator({
  className,
  orientation = "horizontal",
  decorative = true,
  ...props
}: React.ComponentProps<typeof SeparatorPrimitive.Root>) {
  return (
    <SeparatorPrimitive.Root
      data-slot="separator"
      decorative={decorative}
      orientation={orientation}
      className={cn(styles.separator, className)}
      {...props}
    />
  )
}

export { Separator }
