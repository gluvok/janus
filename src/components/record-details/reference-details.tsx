import { AtIcon, HashtagIcon, Tag01Icon, UserShield01Icon } from "@hugeicons/core-free-icons";
import { DetailsHero } from "./headline";
import { DetailLine, DetailsFieldGroup } from "./lines";
import { RoleBadge } from "@/components/badges/role-badge";
import { appIcons } from "@/lib/icons";
import { getInitials } from "@/lib/utils";
import type { UserRole } from "@/schemas/users";

/** A center as another record refers to it: only the id and name that record carries. */
export function CenterReferenceDetails({ id, name }: { id: number; name: string }) {
  return (
    <div className="flex flex-col gap-3">
      <DetailsHero icon={appIcons.centers} title={name}>
        Weighing center
      </DetailsHero>
      <DetailsFieldGroup className="grid grid-cols-2 gap-3">
        <DetailLine icon={HashtagIcon} label="Center ID">
          <span className="font-mono">#{id}</span>
        </DetailLine>
        <DetailLine icon={Tag01Icon} label="Name">
          {name}
        </DetailLine>
      </DetailsFieldGroup>
    </div>
  );
}

/** A user as another record refers to them: only the fields that record carries. */
export function UserReferenceDetails({
  id,
  name,
  username,
  role,
}: {
  id: string;
  name: string;
  username: string;
  role: UserRole;
}) {
  return (
    <div className="flex flex-col gap-3">
      <DetailsHero initials={getInitials(name)} title={name}>
        <span className="font-mono">@{username}</span>
      </DetailsHero>
      <DetailsFieldGroup className="grid grid-cols-3 gap-3">
        <DetailLine icon={HashtagIcon} label="User ID">
          <span className="font-mono break-all">{id}</span>
        </DetailLine>
        <DetailLine icon={AtIcon} label="Username">
          <span className="font-mono">{username}</span>
        </DetailLine>
        <DetailLine icon={UserShield01Icon} label="Role">
          <RoleBadge role={role} />
        </DetailLine>
      </DetailsFieldGroup>
    </div>
  );
}
