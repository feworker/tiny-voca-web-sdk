// Copyright 2026 feworker and contributors. SPDX-License-Identifier: Apache-2.0
// Browser SDK adaptation; upstream model and phonemizer authorship is preserved in NOTICE.
import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "./utils";
const variants = cva("inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50", {
  variants: { variant: { default: "bg-primary text-primary-foreground hover:bg-primary-hover", outline: "border border-border bg-card text-foreground hover:bg-muted", ghost: "text-muted-foreground hover:bg-muted hover:text-foreground" }, size: { default: "h-9 px-4", sm: "h-8 px-3", icon: "h-9 w-9" } }, defaultVariants: { variant: "default", size: "default" },
});
export const Button = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof variants>>(({ className, variant, size, ...props }, ref) => <button ref={ref} className={cn(variants({ variant, size, className }))} {...props} />);
Button.displayName = "Button";
