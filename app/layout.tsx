import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ServiceWorker } from "./components/service-worker";
import { Tabs } from "./components/tabs";
import { DENSITY_BOOT_SCRIPT } from "@/lib/density";
import { SEARCH_BOOT_SCRIPT } from "@/lib/boot";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const metadata: Metadata = {
  title: "GolfUtah",
  description: "Open tee times at 69 Utah golf courses, in one place.",
  manifest: `${basePath}/manifest.json`,
  appleWebApp: {
    capable: true,
    title: "GolfUtah",
    // Draws the page under the clock, which is white over the near-black
    // bar every screen starts with.
    statusBarStyle: "black-translucent",
  },
  other: {
    // `appleWebApp.capable` emits only the modern
    // `mobile-web-app-capable` in Next 16, not the Apple-prefixed tag it
    // replaced. On iOS 16.4 and later that's fine — Safari reads
    // `display: standalone` out of the manifest. Below that it isn't:
    // Safari ignores the manifest for display mode, so Add to Home
    // Screen produces a bookmark that opens in a Safari tab with the
    // address bar showing. It looks like the install didn't take.
    //
    // Deprecated, harmless on new iOS, and the difference between an app
    // and a bookmark on an older iPhone.
    "apple-mobile-web-app-capable": "yes",
  },
  icons: {
    icon: [
      { url: `${basePath}/icon-192.png`, sizes: "192x192", type: "image/png" },
      { url: `${basePath}/icon.svg`, type: "image/svg+xml" },
    ],
    apple: [
      { url: `${basePath}/icon-180.png`, sizes: "180x180" },
      { url: `${basePath}/icon-167.png`, sizes: "167x167" },
      { url: `${basePath}/icon-152.png`, sizes: "152x152" },
      { url: `${basePath}/icon-120.png`, sizes: "120x120" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#0d0d12",
  // Fills the notch area on iPhone when launched from the home screen.
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
      // The boot script below sets the chosen text size on this element
      // before React arrives, so the server's copy and the browser's
      // legitimately differ by those two attributes.
      suppressHydrationWarning
    >
      <head>
        {/* Before first paint, so a chosen text size is there from the
            first frame instead of arriving as a jump after hydration.
            Likewise the last search. See lib/density.ts and lib/boot.ts. */}
        <script dangerouslySetInnerHTML={{ __html: DENSITY_BOOT_SCRIPT + ";" + SEARCH_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        {children}
        <Tabs />
        <ServiceWorker />
      </body>
    </html>
  );
}
