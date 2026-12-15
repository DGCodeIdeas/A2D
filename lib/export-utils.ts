import { toPlainWebSvg } from "@/lib/svg-sanitizer";
import type { StudioProject } from "@/lib/vector-types";

export function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function slugifyFilename(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "vector-project"
  );
}

export function downloadInkscapeSvg(svgContent: string, title: string) {
  const name = slugifyFilename(title);
  const content = svgContent.trimStart().startsWith("<?xml")
    ? svgContent
    : `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n${svgContent}`;
  downloadFile(content, `${name}-inkscape.svg`, "image/svg+xml;charset=utf-8");
}

export function downloadPlainSvg(svgContent: string, title: string) {
  const name = slugifyFilename(title);
  const plain = toPlainWebSvg(svgContent);
  downloadFile(plain, `${name}.svg`, "image/svg+xml;charset=utf-8");
}

export async function downloadPngFromSvg(
  svgContent: string,
  title: string,
  scale: number = 2,
  baseSize: number = 512,
  pixelCrisp: boolean = false
): Promise<void> {
  const name = slugifyFilename(title);
  return new Promise((resolve, reject) => {
    const vbMatch = svgContent.match(/viewBox=["']0\s+0\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)["']/i);
    const vbW = vbMatch ? Number(vbMatch[1]) || baseSize : baseSize;
    const vbH = vbMatch ? Number(vbMatch[2]) || baseSize : baseSize;
    const aspect = vbW / vbH;

    const targetWidth = aspect >= 1 ? baseSize * scale : Math.round(baseSize * scale * aspect);
    const targetHeight = aspect >= 1 ? Math.round((baseSize * scale) / aspect) : baseSize * scale;

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      reject(new Error("Canvas context unavailable."));
      return;
    }

    ctx.imageSmoothingEnabled = !pixelCrisp;
    const img = new Image();
    const svgBlob = new Blob([toPlainWebSvg(svgContent)], {
      type: "image/svg+xml;charset=utf-8",
    });
    const url = URL.createObjectURL(svgBlob);

    img.onload = () => {
      ctx.clearRect(0, 0, targetWidth, targetHeight);
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error("PNG conversion failed."));
          return;
        }
        const pngUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = pngUrl;
        a.download = `${name}_${targetWidth}x${targetHeight}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(pngUrl);
        resolve();
      }, "image/png");
    };

    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };

    img.src = url;
  });
}

export function generateGodotSnippet(project: StudioProject): string {
  const nodeName = project.title.replace(/[^a-zA-Z0-9]/g, "") || "VectorSprite";
  const slug = slugifyFilename(project.title);
  return `# Godot 4.x Sprite2D Scene for "${project.title}"
[gd_scene load_steps=2 format=3]

[ext_resource type="Texture2D" path="res://assets/vectors/${slug}.svg" id="1_tex"]

[node name="${nodeName}" type="Sprite2D"]
texture = ExtResource("1_tex")
y_sort_enabled = true
`;
}

export function generateUnitySnippet(project: StudioProject): string {
  return `// Unity 2D Vector Graphics / Sprite Import Guide for "${project.title}"
// Install 'com.unity.vectorgraphics' to import .svg directly, OR use exported PNG:
// Texture Type: Sprite (2D and UI)
// Sprite Mode: Single
// Pixels Per Unit: ${Math.max(32, Math.round((project.stats?.targetSize || 512) / 4))}
// Alpha Is Transparency: Checked
// Mesh Type: Tight
`;
}

export function generateReactSvgSnippet(project: StudioProject): string {
  const componentName = project.title.replace(/[^a-zA-Z0-9]/g, "") || "VectorAsset";
  const plain = toPlainWebSvg(project.svg);
  return `export function ${componentName}({ className = "w-64 h-64" }: { className?: string }) {
  return (
    <div
      className={className}
      dangerouslySetInnerHTML={{ __html: \`${plain.replace(/`/g, "\\`")}\` }}
    />
  );
}
`;
}
