import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { Header } from "@/components/Header";
import { SessionProvider } from "@/lib/session";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "SpareNear · Find the spare part, nearby, now",
  description:
    "Nagpur's local spare-parts network. Factories find bearings, belts, sensors and valves sitting idle at nearby factories, dealers and repair shops, and get production lines running again in hours, not days.",
};

export const viewport: Viewport = { themeColor: "#ea580c" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: browser extensions (e.g. ColorZilla's
    // cz-shortcut-listen) add attributes to <html>/<body> before React loads.
    // It only covers these two tags' own attributes, not their children.
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="flex min-h-full flex-col pb-16 font-sans md:pb-0" suppressHydrationWarning>
        <SessionProvider>
          <Suspense fallback={<div className="h-[61px] border-b border-stone-200 bg-white" />}>
            <Header />
          </Suspense>
          <main className="flex-1">{children}</main>
          <footer className="border-t border-stone-200 bg-white py-4 text-center text-xs text-stone-500">
            SpareNear · Junction 2027 · Problem 2: The Missing Spare Part · Demo data: fictional businesses in real Nagpur industrial areas
          </footer>
        </SessionProvider>
      </body>
    </html>
  );
}
