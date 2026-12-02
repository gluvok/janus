import { AtIcon, HashtagIcon, UserShield01Icon } from "@hugeicons/core-free-icons";
import { RoleBadge } from "@/components/role-badge";
import {
  DetailLine,
  DetailsFieldGroup,
  DetailsHero,
  DetailsTimestamps,
} from "@/components/record-details";
import type { User } from "./types";

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function UserDetails({ user }: { user: User }) {
  return (
    <div className="flex flex-col gap-4">
      <DetailsHero initials={getInitials(user.name)} title={user.name}>
        <span className="font-mono">@{user.username}</span>
      </DetailsHero>

      <DetailsFieldGroup className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <DetailLine icon={HashtagIcon} label="User ID">
          <span className="font-mono">#{user.id}</span>
        </DetailLine>
        <DetailLine icon={AtIcon} label="Username">
          <span className="font-mono">{user.username}</span>
        </DetailLine>
        <DetailLine icon={UserShield01Icon} label="Role">
          <RoleBadge role={user.role} />
        </DetailLine>
      </DetailsFieldGroup>

      <DetailsTimestamps
        createdAt={user.created_at}
        updatedAt={user.updated_at}
        createdLabel="Member since"
      />
    </div>
  );
}
