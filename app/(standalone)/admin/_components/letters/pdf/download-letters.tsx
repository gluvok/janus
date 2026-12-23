import type {
  ExperienceLetter,
  HikeLetter,
  Letterhead,
  OfferLetter,
  RelievingLetter,
} from "@/lib/schemas/letters";
import { downloadDocument } from "../../shared/download-document";
import { ExperienceLetterView } from "./experience-letter-view";
import { HikeLetterView } from "./hike-letter-view";
import { OfferLetterView } from "./offer-letter-view";
import { RelievingLetterView } from "./relieving-letter-view";

export function downloadOfferLetter(letterhead: Letterhead, letter: OfferLetter): Promise<void> {
  return downloadDocument({
    title: "Offer Letter",
    numberPrefix: "OL",
    recipient: letter.candidate_name,
    render: (issue) => <OfferLetterView issue={{ letterhead, ...issue }} letter={letter} />,
  });
}

export function downloadHikeLetter(letterhead: Letterhead, letter: HikeLetter): Promise<void> {
  return downloadDocument({
    title: "Hike Letter",
    numberPrefix: "HL",
    recipient: letter.employee_name,
    render: (issue) => <HikeLetterView issue={{ letterhead, ...issue }} letter={letter} />,
  });
}

export function downloadExperienceLetter(
  letterhead: Letterhead,
  letter: ExperienceLetter,
): Promise<void> {
  return downloadDocument({
    title: "Experience Letter",
    numberPrefix: "EL",
    recipient: letter.employee_name,
    render: (issue) => <ExperienceLetterView issue={{ letterhead, ...issue }} letter={letter} />,
  });
}

export function downloadRelievingLetter(
  letterhead: Letterhead,
  letter: RelievingLetter,
): Promise<void> {
  return downloadDocument({
    title: "Relieving Letter",
    numberPrefix: "RL",
    recipient: letter.employee_name,
    render: (issue) => <RelievingLetterView issue={{ letterhead, ...issue }} letter={letter} />,
  });
}
