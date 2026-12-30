import { AtIcon, HashtagIcon, UserShield01Icon } from "@hugeicons/core-free-icons";
import { RoleBadge } from "@/components/badges/role-badge";
import {
  DetailLine,
  DetailsFieldGroup,
  DetailsHero,
  DetailsTimestamps,
} from "@/components/record-details";
import { getInitials } from "@/lib/utils";
import type { User } from "@/schemas/users";

export function UserDetails({ user }: { user: User }) {
  return (
    <div className="flex flex-col gap-3">
      <DetailsHero initials={getInitials(user.name)} title={user.name}>
        <span className="font-mono">@{user.username}</span>
      </DetailsHero>

      <DetailsFieldGroup className="grid grid-cols-3 gap-3">
        <DetailLine icon={HashtagIcon} label="User ID">
          <span className="font-mono break-all">{user.id}</span>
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
