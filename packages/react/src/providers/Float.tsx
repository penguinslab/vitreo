"use client";

import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Moves fixed-position floating things (sheets, modals, floating buttons) out of the content stage.
 *
 * On the stage (`GlassStage`), `<main>` becomes a child of `<canvas>` and only the canvas image is shown. `fixed`
 * elements inside it end up shifted or clipped. While inside the stage this portals to `document.body`; outside it
 * renders in place (a portal keeps the React tree, so synthetic events still bubble to React parents).
 */
const InStageContext = createContext(false);

export function InStageProvider({ children }: { children: ReactNode }) {
  return <InStageContext.Provider value={true}>{children}</InStageContext.Provider>;
}

/**
 * `always`: portal to body even outside the stage. For `fixed` parts placed inside a glass sheet (a surface with
 * backdrop-filter or transform becomes the containing block for `fixed`, shifting viewport-positioned things).
 */
export default function Float({ children, always = false }: { children: ReactNode; always?: boolean }) {
  const inStage = useContext(InStageContext);
  if ((!inStage && !always) || typeof document === "undefined") return <>{children}</>;
  return createPortal(<InStageContext.Provider value={false}>{children}</InStageContext.Provider>, document.body);
}
