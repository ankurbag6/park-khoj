import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ParkKhoj — Which parking app works here?",
  description:
    "Park first. We'll find the app. ParkKhoj shows which parking app works where you're standing in Vancouver.",
  applicationName: "ParkKhoj",
};

export const viewport: Viewport = {
  themeColor: "#1d4ed8",
  width: "device-width",
  initialScale: 1,
};

/**
 * 
 * Root HTML shell
 */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-CA">
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
