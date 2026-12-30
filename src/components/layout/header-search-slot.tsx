import * as React from "react";
import { createPortal } from "react-dom";
import { useIsMobile } from "@/hooks/use-mobile";

/** The spot at the header's right where the page on screen puts its search. */
const HeaderSearchSlotContext = React.createContext<HTMLElement | null>(null);

export const HeaderSearchSlotProvider = HeaderSearchSlotContext.Provider;

/**
 * Puts `children` in the header's search spot on wider screens, and in place on phones, where
 * the header has no room for it.
 */
export function HeaderSearch({ children }: { children: React.ReactNode }) {
  const slot = React.useContext(HeaderSearchSlotContext);
  const isMobile = useIsMobile();
  // The search renders into its own element, which joins the spot only while this page is
  // on screen: pages left behind stay mounted but hidden, and their layout effects are torn down.
  const [host] = React.useState(() => {
    if (typeof document === "undefined") return null;
    const element = document.createElement("div");
    element.className = "flex w-full min-w-0";
    return element;
  });
  const inHeader = !isMobile && slot !== null && host !== null;

  React.useLayoutEffect(() => {
    if (!inHeader) return;
    // appendChild, not append: the Workers types merge an HTMLRewriter `append` into Element.
    slot.appendChild(host);
    return () => {
      host.remove();
    };
  }, [inHeader, host, slot]);

  return inHeader ? createPortal(children, host) : children;
}
