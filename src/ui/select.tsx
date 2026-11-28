// Copyright 2026 feworker and contributors. SPDX-License-Identifier: Apache-2.0
// Browser SDK adaptation; upstream model and phonemizer authorship is preserved in NOTICE.
import * as React from "react";
import * as Primitive from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "./utils";
export const Select = Primitive.Root;
export const SelectValue = Primitive.Value;
export const SelectTrigger = React.forwardRef<React.ElementRef<typeof Primitive.Trigger>, React.ComponentPropsWithoutRef<typeof Primitive.Trigger>>(({ className, children, ...props }, ref) => <Primitive.Trigger ref={ref} className={cn("flex h-9 w-full items-center justify-between gap-2 rounded-md border border-border bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50", className)} {...props}>{children}<Primitive.Icon asChild><ChevronDown className="h-4 w-4 text-muted-foreground" aria-hidden /></Primitive.Icon></Primitive.Trigger>);
SelectTrigger.displayName = "SelectTrigger";
export const SelectContent = React.forwardRef<React.ElementRef<typeof Primitive.Content>, React.ComponentPropsWithoutRef<typeof Primitive.Content>>(({ children, className, ...props }, ref) => <Primitive.Portal><Primitive.Content ref={ref} position="popper" className={cn("relative z-50 max-h-80 min-w-36 overflow-hidden rounded-md border border-border bg-card p-1 text-foreground shadow-sm", className)} {...props}><Primitive.ScrollUpButton className="flex h-7 justify-center"><ChevronUp className="h-4 w-4" aria-hidden /></Primitive.ScrollUpButton><Primitive.Viewport>{children}</Primitive.Viewport><Primitive.ScrollDownButton className="flex h-7 justify-center"><ChevronDown className="h-4 w-4" aria-hidden /></Primitive.ScrollDownButton></Primitive.Content></Primitive.Portal>);
SelectContent.displayName = "SelectContent";
export const SelectItem = React.forwardRef<React.ElementRef<typeof Primitive.Item>, React.ComponentPropsWithoutRef<typeof Primitive.Item>>(({ children, className, ...props }, ref) => <Primitive.Item ref={ref} className={cn("relative flex h-8 cursor-default select-none items-center rounded-sm py-1 ps-8 pe-3 text-sm outline-none data-[highlighted]:bg-muted data-[state=checked]:bg-primary-soft data-[state=checked]:text-primary focus:bg-muted data-[disabled]:pointer-events-none data-[disabled]:opacity-50", className)} {...props}><span className="absolute start-2 flex h-4 w-4 items-center justify-center"><Primitive.ItemIndicator><Check className="h-4 w-4" aria-hidden /></Primitive.ItemIndicator></span><Primitive.ItemText>{children}</Primitive.ItemText></Primitive.Item>);
SelectItem.displayName = "SelectItem";
