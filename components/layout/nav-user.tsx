"use client";

import type * as React from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Spinner } from "@/components/ui/spinner";
import { RoleBadge } from "@/components/badges/role-badge";
import type { User } from "@/lib/schemas/users";
import { getInitials } from "@/lib/utils";
import { HugeiconsIcon } from "@hugeicons/react";
import { Logout01Icon, Sorting05Icon, UserCircleIcon } from "@hugeicons/core-free-icons";
import { useCloseMobileSidebar } from "./use-close-mobile-sidebar";
import { useLogout } from "./use-logout";

type NavUserData = Pick<User, "name" | "username" | "role">;

/**
 * Rounded-square initials beside name over @username: two 16px lines next to the 32px avatar,
 * so the text is exactly as tall as it. `badge` follows the @username.
 */
function UserIdentity({ user, badge }: { user: NavUserData; badge?: React.ReactNode }) {
  const username = (
    <span className="truncate text-2xs leading-4 text-muted-foreground" translate="no">
      @{user.username}
    </span>
  );
  return (
    <>
      {/* The avatar draws its border on ::after, which needs the same corners. */}
      <Avatar className="rounded-lg after:rounded-lg">
        <AvatarFallback className="rounded-lg text-xs font-medium">
          {getInitials(user.name)}
        </AvatarFallback>
      </Avatar>
      <div className="grid min-w-0 flex-1">
        <span className="truncate text-xs leading-4 font-medium">{user.name}</span>
        {badge ? (
          <div className="flex h-4 min-w-0 items-center gap-1.5">
            {username}
            {badge}
          </div>
        ) : (
          username
        )}
      </div>
    </>
  );
}

/** The signed-in user at the sidebar's foot, with a menu for Account and Log out. */
export function NavUser({
  user,
  onOpenAccount,
  onPreloadAccount,
}: {
  user: NavUserData;
  /** Opens the account dialog, which lives outside the sidebar so it survives the mobile drawer closing. */
  onOpenAccount: () => void;
  onPreloadAccount?: () => void;
}) {
  const { isMobile } = useSidebar();
  const closeMobileSidebar = useCloseMobileSidebar();
  const { isLoggingOut, handleLogout } = useLogout();

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<SidebarMenuButton size="lg" />}
            onPointerEnter={onPreloadAccount}
            onFocus={onPreloadAccount}
          >
            <UserIdentity user={user} />
            <HugeiconsIcon icon={Sorting05Icon} aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-max max-w-72" side={isMobile ? "bottom" : "right"}>
            <DropdownMenuGroup>
              <DropdownMenuLabel className="flex items-center gap-2 px-1 py-1.5 text-left font-normal text-foreground">
                <UserIdentity
                  user={user}
                  badge={<RoleBadge role={user.role} className="h-4 rounded-sm px-1.5" />}
                />
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem
                onClick={() => {
                  closeMobileSidebar();
                  onOpenAccount();
                }}
              >
                <HugeiconsIcon icon={UserCircleIcon} aria-hidden="true" />
                <span>Account</span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onClick={() => {
                closeMobileSidebar();
                void handleLogout();
              }}
              disabled={isLoggingOut}
            >
              {isLoggingOut ? (
                <Spinner aria-hidden="true" role={undefined} aria-label={undefined} />
              ) : (
                <HugeiconsIcon icon={Logout01Icon} aria-hidden="true" />
              )}
              <span>{isLoggingOut ? "Logging Out…" : "Log Out"}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
