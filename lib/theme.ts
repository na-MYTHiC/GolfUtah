/**
 * The colours needed where CSS variables can't reach: the browser's own
 * bars, the installed app's launch screen and the page shown when the app
 * itself fails. scripts/test-theme.ts checks they match app/globals.css,
 * public/manifest.json and public/sw.js.
 */
export const PAGE = "#0d0d0f";

/** Portrait screens of iPhones and iPads: width, height, pixel ratio. */
export const APPLE_SCREENS = [
  [440, 956, 3], [430, 932, 3], [428, 926, 3], [420, 912, 3], [414, 896, 3], [414, 896, 2],
  [414, 736, 3], [402, 874, 3], [393, 852, 3], [390, 844, 3], [375, 812, 3], [375, 667, 2],
  [320, 568, 2], [744, 1133, 2], [768, 1024, 2], [810, 1080, 2], [820, 1180, 2], [834, 1112, 2],
  [834, 1194, 2], [834, 1210, 2], [1024, 1366, 2], [1032, 1376, 2],
] as const;
