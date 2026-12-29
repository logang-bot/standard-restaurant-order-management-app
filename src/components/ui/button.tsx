import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

/** On a gradient, which has no other colour to change to. */
const HOVER = "hover:brightness-96 dark:hover:brightness-112"

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-full text-base tracking-[0.025em] whitespace-nowrap transition-[background-color,filter,translate] duration-150 active:translate-y-px focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none not-aria-busy:disabled:opacity-50 aria-busy:cursor-progress [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        default: `border border-gold-edge bg-gold text-gold-foreground shadow-sm ${HOVER}`,
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive-hover",
        outline: `border border-soft-edge bg-soft text-foreground ${HOVER}`,
        ghost: "hover:bg-secondary hover:text-secondary-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 has-[>svg]:px-3",
        lg: "h-12 px-6 has-[>svg]:px-4",
        icon: "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

/** For a button that is still read while it is disabled. Faded, its text falls
 *  below 4.5:1. */
const READABLE_DISABLED =
  "disabled:border-border disabled:bg-muted disabled:bg-none disabled:text-muted-foreground not-aria-busy:disabled:opacity-100"

export { Button, buttonVariants, READABLE_DISABLED }
