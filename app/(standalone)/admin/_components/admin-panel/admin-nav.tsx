import type { MouseEventHandler } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { SquareLock02Icon } from "@hugeicons/core-free-icons";
import { BrandLogo } from "@/components/app-shell/brand-logo";
import type { AppIcon } from "@/lib/icons";
import { cn } from "@/lib/utils";
import { ADMIN_TASK_GROUPS, type AdminTaskId } from "./admin-tasks";

function MenuButton({
  icon,
  label,
  iconClassName,
  isCurrent = false,
  disabled = false,
  onClick,
}: {
  icon: AppIcon;
  label: string;
  iconClassName?: string;
  isCurrent?: boolean;
  disabled?: boolean;
  onClick: MouseEventHandler<HTMLButtonElement>;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-current={isCurrent ? "page" : undefined}
      className={cn(
        "flex h-11 w-full shrink-0 cursor-pointer items-center gap-2 rounded-md px-3 text-sm whitespace-nowrap outline-none transition-colors disabled:pointer-events-none disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-sidebar-ring md:h-9",
        isCurrent
          ? "bg-primary/10 font-semibold text-primary dark:bg-primary/15"
          : "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
      )}
    >
      <HugeiconsIcon icon={icon} className={cn("size-4 shrink-0", iconClassName)} />
      {label}
    </button>
  );
}

/** The panel's menu: beside the page like the dashboard's, and a scrolling row on a phone. */
export function AdminNav({
  current,
  onSelect,
  canLock,
  onLock,
}: {
  current: AdminTaskId;
  onSelect: (task: AdminTaskId) => void;
  canLock: boolean;
  onLock: () => void;
}) {
  return (
    <header className="relative top-0 z-20 flex flex-col border-b border-sidebar-border bg-sidebar text-sidebar-foreground tall:sticky md:sticky md:h-svh md:w-60 md:shrink-0 md:gap-4 md:border-r md:border-b-0 md:p-3">
      <div className="flex items-center gap-2.5 px-4 pt-3 pr-32 md:px-2 md:pt-2">
        <BrandLogo size={32} priority className="size-8 rounded-md" />
        <div className="grid text-sm leading-tight">
          <span className="font-heading font-bold tracking-tight">Mesto</span>
          <span className="text-xs text-muted-foreground">Admin</span>
        </div>
      </div>

      <nav
        aria-label="Admin tasks"
        className="no-scrollbar flex gap-1 overflow-x-auto py-2 pr-12 pl-3 max-md:mask-r-from-85% md:min-h-0 md:flex-1 md:flex-col md:gap-5 md:overflow-x-visible md:overflow-y-auto md:px-0.5"
      >
        {ADMIN_TASK_GROUPS.map(({ label, tasks }) => (
          <section key={label} aria-label={label} className="shrink-0">
            <h2 className="hidden px-3 pb-1.5 text-xs text-muted-foreground md:block">{label}</h2>
            <ul className="flex gap-1 md:flex-col md:gap-0.5">
              {tasks.map((task) => (
                <li key={task.id}>
                  <MenuButton
                    icon={task.icon}
                    label={task.title}
                    iconClassName="max-md:hidden"
                    isCurrent={task.id === current}
                    onClick={(event) => {
                      onSelect(task.id);
                      event.currentTarget.scrollIntoView({ inline: "center", block: "nearest" });
                    }}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>

      <div className="absolute top-2 right-3 md:static">
        <MenuButton
          icon={SquareLock02Icon}
          label="Lock panel"
          disabled={!canLock}
          onClick={onLock}
        />
      </div>
    </header>
  );
}
