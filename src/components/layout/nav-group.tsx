import { Link, useRouter } from "@void/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "@/lib/utils";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { managementNavItems, systemNavItems, type NavItem } from "@/lib/navigation";
import { hasRoleAccess, RBAC_MATRIX } from "@/lib/rbac";
import { useUserStore } from "@/stores/use-user-store";

/**
 * The nav items this user may see (C14): the Management group needs account management, and
 * Settings needs the right to change the factory. Both are admin only in `RBAC_MATRIX`.
 */
export function useVisibleNavItems(): { management: NavItem[]; system: NavItem[] } {
  const role = useUserStore((state) => state.user?.role);
  const canManage = hasRoleAccess(role, RBAC_MATRIX.users.manage);
  const canEditSettings = hasRoleAccess(role, RBAC_MATRIX.factories.update);
  return {
    management: canManage ? managementNavItems : [],
    system: systemNavItems.filter((item) => item.url !== "#settings" || canEditSettings),
  };
}

interface NavGroupProps {
  label: string;
  items: NavItem[];
  onItemClick?: (item: NavItem) => void;
  className?: string;
}

export function NavGroup({ label, items, onItemClick, className }: NavGroupProps) {
  const pathname = useRouter().path;
  const { isMobile, setOpenMobile } = useSidebar();

  // A group with nothing to show (Management for a non-admin) leaves no empty label behind.
  if (items.length === 0) return null;

  return (
    <SidebarGroup className={className}>
      {/* Collapsed, the label fades and slides up over the item above it; let clicks through. */}
      <SidebarGroupLabel className="group-data-[collapsible=icon]:pointer-events-none">
        {label}
      </SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((item) => {
            const isAction = item.url.startsWith("#");
            const isActive =
              !isAction && (pathname === item.url || pathname.startsWith(`${item.url}/`));
            return (
              <SidebarMenuItem key={item.title}>
                <SidebarMenuButton
                  onClick={() => {
                    if (isMobile) setOpenMobile(false);
                    if (isAction) onItemClick?.(item);
                  }}
                  {...(!isAction && { render: <Link href={item.url} /> })}
                  isActive={isActive}
                  tooltip={item.title}
                  className={cn(
                    isActive &&
                      "bg-primary/10 text-primary font-semibold hover:bg-primary/15 hover:text-primary dark:bg-primary/15 dark:text-primary [&>svg]:text-primary",
                  )}
                >
                  <HugeiconsIcon icon={item.icon} />
                  <span>{item.title}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
