import { Fragment, type MouseEventHandler } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { SquareLock02Icon } from "@hugeicons/core-free-icons";
import { BrandLogo } from "@/components/app-shell/brand-logo";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import type { AppIcon } from "@/lib/icons";
import { cn } from "@/lib/utils";
import { ADMIN_TASK_GROUPS, type AdminTaskId } from "./admin-tasks";

function NavButton({
  icon,
  label,
  isCurrent = false,
  onClick,
}: {
  icon: AppIcon;
  label: string;
  isCurrent?: boolean;
  onClick: MouseEventHandler<HTMLButtonElement>;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={isCurrent ? "page" : undefined}
      className={cn(
        "relative flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-sm px-3 text-sm font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring lg:h-14 lg:rounded-none lg:px-2.5 lg:text-xs",
        isCurrent
          ? "text-foreground after:pointer-events-none after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      <HugeiconsIcon icon={icon} className="hidden size-3.5 shrink-0 xl:block" aria-hidden="true" />
      {label}
    </button>
  );
}

/** Sticky top bar: single row on desktop, two stacked rows (brand/lock + scrollable tasks) below lg. */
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
    <header className="sticky top-0 z-30 border-b border-border/80 bg-background/90 backdrop-blur-xs chrome-translucent">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center lg:flex lg:h-14 lg:gap-6 lg:px-8">
        <div className="flex h-12 shrink-0 items-center gap-2.5 px-4 sm:px-6 lg:h-auto lg:px-0">
          <BrandLogo size={28} priority className="size-7 rounded-md" />
          <div className="flex items-baseline gap-1.5 leading-none">
            <span className="font-heading text-sm font-bold tracking-tight text-foreground">
              Mesto
            </span>
            <span className="text-xs text-muted-foreground">Admin</span>
          </div>
        </div>

        <nav
          aria-label="Admin tasks"
          className="no-scrollbar col-span-2 row-start-2 flex items-center gap-1 overflow-x-auto border-t border-border/60 px-2 max-lg:mask-r-from-90% sm:px-4 lg:h-full lg:min-w-0 lg:flex-1 lg:border-t-0 lg:px-0"
        >
          {ADMIN_TASK_GROUPS.map(({ label, tasks }, groupIndex) => (
            <Fragment key={label}>
              {groupIndex > 0 && (
                <Separator orientation="vertical" className="mx-1.5 my-auto h-4 shrink-0" />
              )}
              <section aria-label={label} className="flex shrink-0 items-center lg:h-full">
                <ul className="flex items-center gap-0.5 lg:h-full">
                  {tasks.map((task) => (
                    <li key={task.id} className="lg:h-full">
                      <NavButton
                        icon={task.icon}
                        label={task.title}
                        isCurrent={task.id === current}
                        onClick={(event) => {
                          onSelect(task.id);
                          event.currentTarget.scrollIntoView({
                            inline: "center",
                            block: "nearest",
                          });
                        }}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            </Fragment>
          ))}
        </nav>

        <div className="col-start-2 row-start-1 flex h-12 shrink-0 items-center pr-4 sm:pr-6 lg:ml-auto lg:h-auto lg:pr-0">
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={!canLock}
            onClick={onLock}
            className="h-8 gap-1.5 px-2.5 text-xs font-medium cursor-pointer"
          >
            <HugeiconsIcon
              icon={SquareLock02Icon}
              data-icon="inline-start"
              className="size-3.5"
              aria-hidden="true"
            />
            <span>Lock panel</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
