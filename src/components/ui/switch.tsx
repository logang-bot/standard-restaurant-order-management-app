import * as React from "react"
import { cn } from "@/lib/utils"
import { Switch as SwitchPrimitive } from "radix-ui"

/** Only the track. Put it in a `<label>` with its text to make both clickable. */
function Switch({
  className,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "inline-flex h-8 w-14 shrink-0 items-center rounded-full bg-switch-off p-0.75 transition-colors duration-300 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50 data-[state=checked]:bg-switch-on",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="block size-6.5 rounded-full bg-switch-knob shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.3,1.4,0.5,1)] data-[state=checked]:translate-x-6" />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
