import { HashtagIcon, Tag01Icon } from "@hugeicons/core-free-icons";
import {
  DetailLine,
  DetailsFieldGroup,
  DetailsHero,
  DetailsTimestamps,
} from "@/components/record-details";
import { appIcons } from "@/lib/icons";
import type { Center } from "@/lib/schemas/centers";

export function CenterDetails({ center }: { center: Center }) {
  return (
    <div className="flex flex-col gap-3">
      <DetailsHero icon={appIcons.centers} title={center.name}>
        Weighing center
      </DetailsHero>

      <DetailsFieldGroup className="grid grid-cols-2 gap-3">
        <DetailLine icon={HashtagIcon} label="Center ID">
          <span className="font-mono">#{center.id}</span>
        </DetailLine>
        <DetailLine icon={Tag01Icon} label="Name">
          {center.name}
        </DetailLine>
      </DetailsFieldGroup>

      <DetailsTimestamps createdAt={center.created_at} updatedAt={center.updated_at} />
    </div>
  );
}
