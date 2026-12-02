import type { Metadata } from "next";
import "./globals.css";
import LiveLocationTracker from "@/components/live-location-tracker";

export const metadata: Metadata = {
  title: "TRP | Trusted Rental Property",
  description:
    "Find verified rental properties with transparent move-in costs and a safer rental process.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <LiveLocationTracker />
        {children}
      </body>
    </html>
  );
}