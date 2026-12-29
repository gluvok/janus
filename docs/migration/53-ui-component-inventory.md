# shadcn component inventory

Every file in `components/ui/` on the `migration` branch at commit `f6636379`, listed by script from its exports and imports. These are shadcn components on Base UI, so their source was not reviewed or described here. The `void` branch keeps them in `src/components/ui/`.

To bring one over exactly as it was, including any local edits: `git show f6636379:components/ui/<name>.tsx`. Check its imports afterwards.

| File | On void | Exports | Packages | App files using it |
|---|---|---|---|---|
| `components/ui/avatar.tsx` | no | `Avatar`, `AvatarImage`, `AvatarFallback`, `AvatarGroup`, `AvatarGroupCount`, `AvatarBadge` | `@base-ui/react/avatar`, `react` | 1 |
| `components/ui/badge.tsx` | yes | `Badge`, `badgeVariants` | `@base-ui/react/merge-props`, `@base-ui/react/use-render`, `class-variance-authority` | 4 |
| `components/ui/breadcrumb.tsx` | no | `Breadcrumb`, `BreadcrumbList`, `BreadcrumbItem`, `BreadcrumbLink`, `BreadcrumbPage`, `BreadcrumbSeparator`, `BreadcrumbEllipsis` | `@base-ui/react/merge-props`, `@base-ui/react/use-render`, `@hugeicons/core-free-icons`, `@hugeicons/react`, `cn`, `react` | 1 |
| `components/ui/button-group.tsx` | no | `ButtonGroup`, `ButtonGroupSeparator`, `ButtonGroupText`, `buttonGroupVariants` | `@base-ui/react/merge-props`, `@base-ui/react/use-render`, `class-variance-authority` | 1 |
| `components/ui/button.tsx` | yes | `Button`, `buttonVariants` | `@base-ui/react/button`, `class-variance-authority` | 32 |
| `components/ui/calendar.tsx` | no | `Calendar`, `CalendarDayButton` | `@hugeicons/core-free-icons`, `@hugeicons/react`, `react`, `react-day-picker` | 1 |
| `components/ui/card.tsx` | yes | `Card`, `CardHeader`, `CardFooter`, `CardTitle`, `CardAction`, `CardDescription`, `CardContent` | `react` | 1 |
| `components/ui/carousel.tsx` | no | `CarouselApi`, `Carousel`, `CarouselContent`, `CarouselItem`, `CarouselPrevious`, `CarouselNext`, `useCarousel` | `@hugeicons/core-free-icons`, `@hugeicons/react`, `embla-carousel-react`, `react` | 3 |
| `components/ui/chart.tsx` | no | `ChartContainer`, `ChartTooltip`, `ChartTooltipContent`, `ChartLegend`, `ChartLegendContent`, `ChartStyle`, `ChartConfig` | `cn`, `react`, `recharts` | 5 |
| `components/ui/checkbox.tsx` | no | `Checkbox` | `@base-ui/react/checkbox`, `@hugeicons/core-free-icons`, `@hugeicons/react` | 2 |
| `components/ui/code-block.tsx` | no | `CodeBlock`, `CodeBlockHeader`, `CodeBlockTitle`, `CodeBlockActions`, `CodeBlockCopyButton`, `CodeBlockContent`, `CodeBlockLine`, `CodeBlockFooter` | `@hugeicons/core-free-icons`, `@hugeicons/react`, `class-variance-authority`, `react` | 1 |
| `components/ui/combobox.tsx` | no | `Combobox`, `ComboboxInput`, `ComboboxContent`, `ComboboxList`, `ComboboxItem`, `ComboboxGroup`, `ComboboxLabel`, `ComboboxCollection`, `ComboboxEmpty`, `ComboboxSeparator`, `ComboboxChips`, `ComboboxChip`, `ComboboxChipsInput`, `ComboboxTrigger`, `ComboboxValue`, `useComboboxAnchor` | `@base-ui/react`, `@hugeicons/core-free-icons`, `@hugeicons/react`, `react` | 2 |
| `components/ui/command.tsx` | no | `Command`, `CommandDialog`, `CommandInput`, `CommandList`, `CommandEmpty`, `CommandGroup`, `CommandItem`, `CommandShortcut`, `CommandSeparator` | `@hugeicons/core-free-icons`, `@hugeicons/react`, `cmdk`, `cn`, `react` | 1 |
| `components/ui/dialog.tsx` | no | `Dialog`, `DialogClose`, `DialogContent`, `DialogDescription`, `DialogFooter`, `DialogHeader`, `DialogOverlay`, `DialogPortal`, `DialogTitle`, `DialogTrigger` | `@base-ui/react/dialog`, `@hugeicons/core-free-icons`, `@hugeicons/react`, `react` | 16 |
| `components/ui/dropdown-menu.tsx` | no | `DropdownMenu`, `DropdownMenuPortal`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuGroup`, `DropdownMenuLabel`, `DropdownMenuItem`, `DropdownMenuCheckboxItem`, `DropdownMenuRadioGroup`, `DropdownMenuRadioItem`, `DropdownMenuSeparator`, `DropdownMenuShortcut`, `DropdownMenuSub`, `DropdownMenuSubTrigger`, `DropdownMenuSubContent` | `@base-ui/react/menu`, `@hugeicons/core-free-icons`, `@hugeicons/react`, `react` | 6 |
| `components/ui/field.tsx` | yes | `Field`, `FieldLabel`, `FieldDescription`, `FieldError`, `FieldGroup`, `FieldLegend`, `FieldSeparator`, `FieldSet`, `FieldContent`, `FieldTitle` | `class-variance-authority`, `react` | 14 |
| `components/ui/input-group.tsx` | no | `InputGroup`, `InputGroupAddon`, `InputGroupButton`, `InputGroupText`, `InputGroupInput`, `InputGroupTextarea` | `class-variance-authority`, `react` | 1 |
| `components/ui/input.tsx` | yes | `Input` | `@base-ui/react/input`, `react` | 11 |
| `components/ui/kbd.tsx` | no | `Kbd`, `KbdGroup` | `cn` | 1 |
| `components/ui/label.tsx` | yes | `Label` | `react` | 0 |
| `components/ui/password-input.tsx` | no | `PasswordInputProps`, `PasswordInput` | `@hugeicons/core-free-icons`, `@hugeicons/react`, `react` | 3 |
| `components/ui/popover.tsx` | no | `Popover`, `PopoverContent`, `PopoverDescription`, `PopoverHeader`, `PopoverTitle`, `PopoverTrigger` | `@base-ui/react/popover`, `react` | 1 |
| `components/ui/radio-group.tsx` | no | `RadioGroup`, `RadioGroupItem` | `@base-ui/react/radio`, `@base-ui/react/radio-group` | 1 |
| `components/ui/select.tsx` | no | `Select`, `SelectContent`, `SelectGroup`, `SelectItem`, `SelectLabel`, `SelectScrollDownButton`, `SelectScrollUpButton`, `SelectSeparator`, `SelectTrigger`, `SelectValue` | `@base-ui/react/select`, `@hugeicons/core-free-icons`, `@hugeicons/react`, `react` | 2 |
| `components/ui/separator.tsx` | yes | `Separator` | `@base-ui/react/separator` | 2 |
| `components/ui/sheet.tsx` | no | `Sheet`, `SheetTrigger`, `SheetClose`, `SheetContent`, `SheetHeader`, `SheetFooter`, `SheetTitle`, `SheetDescription` | `@base-ui/react/dialog`, `@hugeicons/core-free-icons`, `@hugeicons/react`, `react` | 0 |
| `components/ui/sidebar.tsx` | no | `Sidebar`, `SidebarContent`, `SidebarFooter`, `SidebarGroup`, `SidebarGroupAction`, `SidebarGroupContent`, `SidebarGroupLabel`, `SidebarHeader`, `SidebarInput`, `SidebarInset`, `SidebarMenu`, `SidebarMenuAction`, `SidebarMenuBadge`, `SidebarMenuButton`, `SidebarMenuItem`, `SidebarMenuSkeleton`, `SidebarMenuSub`, `SidebarMenuSubButton`, `SidebarMenuSubItem`, `SidebarProvider`, `SidebarRail`, `SidebarSeparator`, `SidebarTrigger`, `useSidebar` | `@base-ui/react/merge-props`, `@base-ui/react/use-render`, `@hugeicons/core-free-icons`, `@hugeicons/react`, `class-variance-authority`, `react` | 5 |
| `components/ui/skeleton.tsx` | yes | `Skeleton` |  | 0 |
| `components/ui/spinner.tsx` | yes | `Spinner` | `@hugeicons/core-free-icons`, `@hugeicons/react`, `react` | 9 |
| `components/ui/switch.tsx` | no | `Switch` | `@base-ui/react/switch`, `cn` | 1 |
| `components/ui/table.tsx` | no | `Table`, `TableHeader`, `TableBody`, `TableFooter`, `TableHead`, `TableRow`, `TableCell`, `TableCaption` | `react` | 2 |
| `components/ui/textarea.tsx` | no | `Textarea` | `react` | 3 |
| `components/ui/toast.tsx` | yes | `Toaster`, `Toast`, `ToastAction`, `ToastClose`, `ToastContent`, `ToastDescription`, `ToastPortal`, `ToastProvider`, `ToastTitle`, `ToastViewport`, `createToastManager`, `toast`, `useToastManager` | `@base-ui/react/toast`, `@hugeicons/core-free-icons`, `@hugeicons/react`, `react` | 26 |
| `components/ui/toggle-group.tsx` | no | `ToggleGroup`, `ToggleGroupItem` | `@base-ui/react/toggle`, `@base-ui/react/toggle-group`, `class-variance-authority`, `react` | 1 |
| `components/ui/toggle.tsx` | no | `Toggle`, `toggleVariants` | `@base-ui/react/toggle`, `class-variance-authority` | 0 |
| `components/ui/tooltip.tsx` | no | `Tooltip`, `TooltipTrigger`, `TooltipContent`, `TooltipProvider` | `@base-ui/react/tooltip` | 0 |
