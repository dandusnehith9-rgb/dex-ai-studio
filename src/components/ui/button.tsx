import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

// Adapted from the MIT-licensed shadcn/ui Button.
const variants = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg disabled:pointer-events-none",
  {
    variants: {
      variant: {
        default: "primary",
        secondary: "bg-zinc-800",
        ghost: "bg-transparent",
      },
    },
    defaultVariants: { variant: "default" },
  },
);
export function Button({
  className,
  variant,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof variants> & { asChild?: boolean }) {
  const Component = asChild ? Slot : "button";
  return (
    <Component
      className={twMerge(clsx(variants({ variant }), className))}
      {...props}
    />
  );
}
