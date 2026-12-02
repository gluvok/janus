"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { http } from "@/lib/http";
import { getErrorMessage } from "@/lib/utils";
import { useUserStore } from "@/stores/use-user-store";
import { useFactoryStore } from "@/stores/use-factory-store";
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
import { HugeiconsIcon } from "@hugeicons/react";
import { Logout01Icon, Sorting05Icon, UserCircleIcon } from "@hugeicons/core-free-icons";

export type UserProps = {
  name: string;
  username: string;
  initials: string;
};

export interface NavUserProps {
  user: UserProps;
  /** Opens the account dialog, which lives outside the sidebar so it survives the mobile drawer closing. */
  onOpenAccount: () => void;
}

function UserAvatarInfo({ user }: { user: UserProps }) {
  return (
    <>
      <Avatar>
        <AvatarFallback className="font-medium text-xs">{user.initials}</AvatarFallback>
      </Avatar>
      <div className="grid flex-1 leading-tight">
        <span className="truncate font-semibold">{user.name}</span>
        <span className="truncate text-xs text-current/60">@{user.username}</span>
      </div>
    </>
  );
}

export function NavUser({ user, onOpenAccount }: NavUserProps) {
  const router = useRouter();
  const { isMobile, setOpenMobile } = useSidebar();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    if (isMobile) setOpenMobile(false);

    const toastId = toast.add({
      title: "Signing you out...",
      description: "Clearing active workspace and securing session",
      type: "loading",
    });

    try {
      await http.post("/api/auth/logout");
      useUserStore.getState().setUser(null);
      useFactoryStore.getState().setFactory(null);

      if (toastId) {
        toast.update(toastId, {
          title: `See you soon, ${user.name}!`,
          description: "You've been signed out safely. Have a great day.",
          type: "success",
        });
      }
      router.push("/login");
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
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger render={<SidebarMenuButton size="lg" />}>
              <UserAvatarInfo user={user} />
              <HugeiconsIcon icon={Sorting05Icon} />
            </DropdownMenuTrigger>
            <DropdownMenuContent side={isMobile ? "bottom" : "right"}>
              <DropdownMenuGroup>
                <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                  <UserAvatarInfo user={user} />
                </div>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem
                  onClick={() => {
                    if (isMobile) setOpenMobile(false);
                    onOpenAccount();
                  }}
                >
                  <HugeiconsIcon icon={UserCircleIcon} />
                  <span>Account</span>
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onClick={handleLogout}
                disabled={isLoggingOut}
              >
                {isLoggingOut ? (
                  <Spinner className="size-4 animate-spin" />
                ) : (
                  <HugeiconsIcon icon={Logout01Icon} />
                )}
                <span>{isLoggingOut ? "Logging out..." : "Log out"}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>
    </>
  );
}
