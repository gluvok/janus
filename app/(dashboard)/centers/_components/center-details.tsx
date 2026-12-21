import { DetailsTimestamps } from "@/components/record-details";
import { CenterReferenceDetails } from "@/components/record-details/reference-details";
import type { Center } from "@/lib/schemas/centers";

export function CenterDetails({ center }: { center: Center }) {
  return (
    <CenterReferenceDetails id={center.id} name={center.name}>
      <DetailsTimestamps createdAt={center.created_at} updatedAt={center.updated_at} />
    </CenterReferenceDetails>
  );
}
