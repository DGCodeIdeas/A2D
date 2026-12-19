import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Aether2D Studio — AI Vector & 2D Sprite Sheet Suite",
    short_name: "Aether2D",
    description:
      "Create layered Inkscape SVGs, 8x8 HD-2D game sprite sheets, and engine-ready Godot or Phaser exports.",
    start_url: "/",
    display: "standalone",
    background_color: "#0F111A",
    theme_color: "#4338CA",
    orientation: "any",
    categories: ["design", "graphics", "developer", "utilities"],
    icons: [
      {
        src: "/app-icon.jpg",
        sizes: "512x512",
        type: "image/jpeg",
        purpose: "any",
      },
      {
        src: "/app-icon.jpg",
        sizes: "512x512",
        type: "image/jpeg",
        purpose: "maskable",
      },
      {
        src: "/favicon.ico",
        sizes: "64x64 32x32 16x16",
        type: "image/x-icon",
      },
    ],
  };
}
