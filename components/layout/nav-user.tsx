"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { http } from "@/lib/http";
import { getErrorMessage, getInitials } from "@/lib/utils";
import { userStore, useUserStore } from "@/stores/use-user-store";
import { factoryStore } from "@/stores/use-factory-store";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { toast } from "@/components/ui/toast";
import { Spinner } from "@/components/ui/spinner";
import { RoleBadge } from "@/components/badges/role-badge";
import type { UserRole } from "@/lib/schemas/users";
import { HugeiconsIcon } from "@hugeicons/react";
import { Logout01Icon, UserCircleIcon } from "@hugeicons/core-free-icons";

// Opened from the menu on any page, so it stays out of every page's first load.
const AccountDialog = dynamic(() =>
  import("@/components/layout/dialogs/account/account-dialog").then((m) => m.AccountDialog),
);

type UserProps = {
  name: string;
  username: string;
  initials: string;
  role: UserRole;
};

/** Rounded-square initials, as in shadcn's sidebar user menu. */
function UserAvatar({ initials }: { initials: string }) {
  return (
    // The avatar draws its border on ::after, which needs the same corners.
    <Avatar className="rounded-lg after:rounded-lg">
      <AvatarFallback className="rounded-lg text-xs font-medium">{initials}</AvatarFallback>
    </Avatar>
  );
}

/** The menu's heading: name over @username, with the role right after the @username. */
function UserMenuHeader({ user }: { user: UserProps }) {
  return (
    <div className="flex items-center gap-2 px-1 py-1.5 text-left">
      <UserAvatar initials={user.initials} />
      <div className="grid min-w-0 flex-1">
        <span className="truncate text-xs leading-4 font-medium">{user.name}</span>
        <div className="flex h-4 min-w-0 items-center gap-1.5">
          <span className="truncate text-[11px] leading-4 text-current/60">@{user.username}</span>
          <RoleBadge role={user.role} className="h-4 rounded-sm px-1.5" />
        </div>
      </div>
    </div>
  );
}

/** The signed-in user's avatar at the header's right: Account and Log out. */
export function UserMenu() {
  const accountUser = useUserStore((state) => state.user);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);

  if (!accountUser) return null;
  const user: UserProps = {
    name: accountUser.name,
    username: accountUser.username,
    initials: getInitials(accountUser.name),
    role: accountUser.role,
  };

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);

    const toastId = toast.add({
      title: "Signing you out...",
      type: "loading",
    });

    try {
      await http.post("/api/auth/logout");
      userStore.getState().setUser(null);
      factoryStore.getState().setFactory(null);

      // A full page load, so no hidden <Activity> page, query cache or form draft of this
      // user survives into the next session.
      window.location.assign("/login");
    } catch (err: unknown) {
      // Still signed in: going to /login would only bounce back here without a word.
      if (toastId) toast.close(toastId);
      toast.add({
        type: "error",
        title: "Couldn't sign you out",
        description: getErrorMessage(err, "Please try again."),
      });
      setIsLoggingOut(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon-lg" aria-label="Account menu" />}
        >
          <UserAvatar initials={user.initials} />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-max max-w-72" side="bottom" align="end">
          <DropdownMenuGroup>
            <UserMenuHeader user={user} />
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={() => setIsAccountOpen(true)}>
              <HugeiconsIcon icon={UserCircleIcon} />
              <span>Account</span>
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={handleLogout} disabled={isLoggingOut}>
            {isLoggingOut ? (
              <Spinner className="size-4 animate-spin" />
            ) : (
              <HugeiconsIcon icon={Logout01Icon} />
            )}
            <span>{isLoggingOut ? "Logging out..." : "Log out"}</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AccountDialog open={isAccountOpen} onOpenChange={setIsAccountOpen} />
    </>
  );
}
