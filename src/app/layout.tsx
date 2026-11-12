import type { Metadata } from "next";
import { Rajdhani, JetBrains_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { cn } from "@/lib/utils";
import { SiteLoader } from "@/components/organisms/SiteLoader/SiteLoader";

const jetbrainsMono = JetBrains_Mono({subsets:['latin'],variable:'--font-mono'});

const rajdhani = Rajdhani({
  variable: "--font-rajdhani",
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Arbor",
  description: "Architecture Behind Code",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={cn("font-mono", jetbrainsMono.variable, rajdhani.variable)}>
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/icon?family=Material+Icons" />
      </head>
      <body>
        <SiteLoader>{children}</SiteLoader>
        <Analytics />
      </body>
    </html>
  );
}
