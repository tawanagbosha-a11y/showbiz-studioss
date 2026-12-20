/**
 * Site mode. Safe to import anywhere.
 *  - "mvp" (default): launch-ready lite. Only what's real is shown: no placeholder slots, no
 *    [LIKE_THIS] values, no currencies with made-up exchange rates. Features that need a key
 *    (online payments, virus scan, real email) switch on by themselves once the key is set.
 *  - "full": everything, with missing details shown in orange (useful while filling things in).
 */
export const SITE_MODE: "mvp" | "full" = process.env.SITE_MODE === "full" ? "full" : "mvp";
export const isMvp = SITE_MODE === "mvp";
