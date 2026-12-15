import type { Metadata } from "next";
import { Plus_Jakarta_Sans, DM_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["500", "600", "700"],
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["400", "500", "600"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "Aether2D - HD-2D Game Asset Studio",
  description:
    "AI Text-to-SVG and Text-to-Image-to-SVG generator creating production-ready HD-2D pixel and isometric game assets.",
  openGraph: {
    title: "Aether2D - HD-2D Game Asset Studio",
    description:
      "AI Text-to-SVG and Text-to-Image-to-SVG generator creating production-ready HD-2D pixel and isometric game assets.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Aether2D - HD-2D Game Asset Studio",
    description:
      "AI Text-to-SVG and Text-to-Image-to-SVG generator creating production-ready HD-2D pixel and isometric game assets.",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`dark ${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body
        className="bg-[#09090B] text-zinc-100 font-sans antialiased selection:bg-zinc-100/20 selection:text-white"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
