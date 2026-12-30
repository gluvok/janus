import { useState } from "react";
import { fetch } from "void/client";
import { getErrorMessage } from "@/lib/utils";
import { userStore } from "@/stores/use-user-store";
import { factoryStore } from "@/stores/use-factory-store";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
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
import { toast } from "@/components/ui/toast";
import { Spinner } from "@/components/ui/spinner";
import { RoleBadge } from "@/components/badges/role-badge";
import type { UserRole } from "@/schemas/users";
import { HugeiconsIcon } from "@hugeicons/react";
import { Logout01Icon, Sorting05Icon, UserCircleIcon } from "@hugeicons/core-free-icons";

type UserProps = {
  name: string;
  username: string | null;
  initials: string;
  role: UserRole;
};

interface NavUserProps {
  user: UserProps;
  /** Opens the account dialog, which lives outside the sidebar so it survives the mobile drawer closing. */
  onOpenAccount: () => void;
}

/** Rounded-square initials, as in shadcn's sidebar user menu. */
function UserAvatar({ initials }: { initials: string }) {
  return (
    // The avatar draws its border on ::after, which needs the same corners.
    <Avatar className="rounded-lg after:rounded-lg">
      <AvatarFallback className="rounded-lg text-xs font-medium">{initials}</AvatarFallback>
    </Avatar>
  );
}

// Two 16px lines beside the 32px avatar, so the text is exactly as tall as it.
function UserAvatarInfo({ user }: { user: UserProps }) {
  return (
    <>
      <UserAvatar initials={user.initials} />
      <div className="grid min-w-0 flex-1">
        <span className="truncate text-xs leading-4 font-medium">{user.name}</span>
        {user.username && (
          <span className="truncate text-[11px] leading-4 text-current/60">@{user.username}</span>
        )}
      </div>
    </>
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
          {user.username && (
            <span className="truncate text-[11px] leading-4 text-current/60">@{user.username}</span>
          )}
          <RoleBadge role={user.role} className="h-4 rounded-sm px-1.5" />
        </div>
      </div>
    </div>
  );
}

function useLogout() {
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);

    const toastId = toast.add({
      title: "Signing you out...",
      type: "loading",
    });

    try {
      await fetch("/api/logout", { method: "POST", retry: 0 });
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

  return { isLoggingOut, handleLogout };
}

/** The menu body: who is signed in, Account and Log out. */
function UserMenuItems({
  user,
  onOpenAccount,
  onLogout,
  isLoggingOut,
}: {
  user: UserProps;
  onOpenAccount: () => void;
  onLogout: () => void;
  isLoggingOut: boolean;
}) {
  return (
    <>
      <DropdownMenuGroup>
        <UserMenuHeader user={user} />
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuItem onClick={onOpenAccount}>
          <HugeiconsIcon icon={UserCircleIcon} />
          <span>Account</span>
        </DropdownMenuItem>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive" onClick={onLogout} disabled={isLoggingOut}>
        {isLoggingOut ? (
          <Spinner className="size-4 animate-spin" />
        ) : (
          <HugeiconsIcon icon={Logout01Icon} />
        )}
        <span>{isLoggingOut ? "Logging out..." : "Log out"}</span>
      </DropdownMenuItem>
    </>
  );
}

/** The signed-in user at the sidebar's foot. */
export function NavUser({ user, onOpenAccount }: NavUserProps) {
  const { isMobile, setOpenMobile } = useSidebar();
  const { isLoggingOut, handleLogout } = useLogout();

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger render={<SidebarMenuButton size="lg" />}>
            <UserAvatarInfo user={user} />
            <HugeiconsIcon icon={Sorting05Icon} />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-max max-w-72" side={isMobile ? "bottom" : "right"}>
            <UserMenuItems
              user={user}
              onOpenAccount={() => {
                if (isMobile) setOpenMobile(false);
                onOpenAccount();
              }}
              onLogout={() => {
                if (isMobile) setOpenMobile(false);
                void handleLogout();
              }}
              isLoggingOut={isLoggingOut}
            />
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
