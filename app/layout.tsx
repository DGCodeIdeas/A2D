import type { Metadata, Viewport } from "next";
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

const APP_BASE = process.env.APP_URL || "https://aether2d.studio";
const APP_TITLE = "Aether2D Studio — AI Vector & 2D Sprite Sheet Suite";
const APP_DESCRIPTION =
  "Create layered Inkscape SVGs, 8x8 HD-2D game sprite sheets, and engine-ready Godot or Phaser exports with Material Design precision.";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F8FC" },
    { media: "(prefers-color-scheme: dark)", color: "#0F111A" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(APP_BASE),
  title: APP_TITLE,
  description: APP_DESCRIPTION,
  applicationName: "Aether2D Studio",
  keywords: [
    "AI SVG generator",
    "Inkscape SVG layers",
    "2D sprite sheet studio",
    "game asset generator",
    "Godot sprite frames",
    "Phaser atlas",
    "vector tracer",
    "Aether2D Studio",
  ],
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/app-icon.jpg", type: "image/jpeg" },
    ],
    apple: [{ url: "/app-icon.jpg", sizes: "512x512", type: "image/jpeg" }],
  },
  manifest: "/manifest.webmanifest",
  openGraph: {
    title: APP_TITLE,
    description: APP_DESCRIPTION,
    url: "/",
    siteName: "Aether2D Studio",
    type: "website",
    images: [
      {
        url: "/og-banner.jpg",
        width: 1200,
        height: 675,
        alt: "Aether2D Studio — AI Vector & 2D Sprite Atlas Creation Workspace",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: APP_TITLE,
    description: APP_DESCRIPTION,
    images: ["/og-banner.jpg"],
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Aether2D Studio",
  description: APP_DESCRIPTION,
  applicationCategory: "DesignApplication",
  operatingSystem: "Web",
  url: APP_BASE,
  image: `${APP_BASE.replace(/\/$/, "")}/og-banner.jpg`,
  featureList: [
    "AI Text-to-SVG and Image-to-SVG generation with multi-layer Inkscape XML",
    "Multi-row 2D Sprite Atlas prompt parsing, foot baseline alignment, and live FPS preview",
    "One-click export to Plain SVG, Inkscape SVG, PNG, Godot .tres, and Phaser JSON",
    "Cloud project library and version checkpoints",
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`dark ${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body
        className="bg-[var(--md-surface)] text-[var(--md-on-surface)] font-sans antialiased selection:bg-[var(--md-primary-container)] selection:text-[var(--md-on-primary-container)]"
        suppressHydrationWarning
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {children}
      </body>
    </html>
  );
}
