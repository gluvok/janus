import { ModeRedirect } from "@/components/app-shell/mode-redirect";

// BootingScreen renders pages only in the browser, once saved table state has loaded, so the
// server has nothing to validate for instant navigation here.
export const instant = false;

export default function WeighmentsPage() {
  return <ModeRedirect entity="weighments" />;
}
