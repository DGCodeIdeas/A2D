const BLOCKED_TAGS = [
  "script",
  "foreignObject",
  "iframe",
  "object",
  "embed",
  "audio",
  "video",
  "link",
  "meta",
  "base",
  "applet",
];

/**
 * Sanitizes untrusted SVG XML before DOM rendering or persistence.
 * Preserves Inkscape/Sodipodi namespaces, namedview, layers, defs, gradients, and paths
 * while removing executable scripts, event handlers, foreignObject, and unsafe URIs.
 */
export function sanitizeSvg(rawSvg: string): string {
  if (!rawSvg || typeof rawSvg !== "string") {
    return "";
  }

  let cleaned = rawSvg
    // Strip markdown code fences if an LLM wrapped output
    .replace(/^```(?:xml|svg)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    // Strip DOCTYPE / XML entity definitions to mitigate XXE/billion-laughs
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/<!ENTITY[\s\S]*?>/gi, "")
    .trim();

  // Extract from <svg ...> to </svg> if extra prose slipped around it
  const svgStart = cleaned.search(/<svg[\s>]/i);
  const svgEnd = cleaned.lastIndexOf("</svg>");
  if (svgStart !== -1 && svgEnd !== -1 && svgEnd > svgStart) {
    cleaned = cleaned.slice(svgStart, svgEnd + 6);
  } else if (svgStart === -1) {
    return "";
  }

  // Strip blocked elements (paired and self-closing)
  for (const tag of BLOCKED_TAGS) {
    const pairedRe = new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}>`, "gi");
    const selfClosingRe = new RegExp(`<${tag}\\b[^>]*\\/?>`, "gi");
    cleaned = cleaned.replace(pairedRe, "").replace(selfClosingRe, "");
  }

  // Strip all inline event handlers (on*)
  cleaned = cleaned.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");

  // Neutralize javascript:, vbscript:, and data:text/html URIs in href/xlink:href/src/style
  cleaned = cleaned.replace(
    /((?:xlink:)?href|src|action|formaction)\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html)[\s\S]*?\2/gi,
    '$1="#"'
  );
  cleaned = cleaned.replace(/expression\s*\([^)]*\)/gi, "none");
  cleaned = cleaned.replace(/url\(\s*["']?\s*javascript:[^)]*\)/gi, "none");

  // Ensure standard SVG xmlns & viewBox exist
  if (!/xmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/i.test(cleaned)) {
    cleaned = cleaned.replace(
      /<svg\b/i,
      '<svg xmlns="http://www.w3.org/2000/svg"'
    );
  }

  if (!/viewBox\s*=\s*["'][^"']+["']/i.test(cleaned)) {
    const wMatch = cleaned.match(/\bwidth\s*=\s*["'](\d+(?:\.\d+)?)/i);
    const hMatch = cleaned.match(/\bheight\s*=\s*["'](\d+(?:\.\d+)?)/i);
    const w = wMatch ? Math.round(Number(wMatch[1])) || 512 : 512;
    const h = hMatch ? Math.round(Number(hMatch[1])) || 512 : 512;
    cleaned = cleaned.replace(/<svg\b/i, `<svg viewBox="0 0 ${w} ${h}"`);
  }

  return cleaned;
}

/**
 * Strips Inkscape/Sodipodi namespaces & editor hints for lightweight web SVG export.
 */
export function toPlainWebSvg(inkscapeSvg: string): string {
  const sanitized = sanitizeSvg(inkscapeSvg);
  if (!sanitized) return "";
  return sanitized
    .replace(/\s+xmlns:inkscape="[^"]*"/g, "")
    .replace(/\s+xmlns:sodipodi="[^"]*"/g, "")
    .replace(/\s+sodipodi:[a-zA-Z0-9_-]+="[^"]*"/g, "")
    .replace(/\s+inkscape:[a-zA-Z0-9_-]+="[^"]*"/g, "")
    .replace(/<sodipodi:namedview[\s\S]*?<\/sodipodi:namedview>/g, "")
    .replace(/<sodipodi:namedview[^>]*\/>/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
