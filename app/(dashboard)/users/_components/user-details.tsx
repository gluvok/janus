import { DetailsTimestamps } from "@/components/record-details";
import { UserReferenceDetails } from "@/components/record-details/reference-details";
import type { User } from "@/lib/schemas/users";

export function UserDetails({ user }: { user: User }) {
  return (
    <UserReferenceDetails id={user.id} name={user.name} username={user.username} role={user.role}>
      <DetailsTimestamps
        createdAt={user.created_at}
        updatedAt={user.updated_at}
        createdLabel="Member since"
      />
    </UserReferenceDetails>
  );
}
