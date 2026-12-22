import { useSidebar } from "@/components/ui/sidebar";

/** Closes the sidebar's drawer on phones, after picking something from it. */
export function useCloseMobileSidebar() {
  const { isMobile, setOpenMobile } = useSidebar();
  return () => {
    if (isMobile) setOpenMobile(false);
  };
}
