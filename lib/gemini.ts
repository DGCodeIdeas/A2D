import { GoogleGenAI } from "@google/genai";

let _aiV1: GoogleGenAI | null = null;
let _aiBeta: GoogleGenAI | null = null;

export function getGenAI(): GoogleGenAI {
  if (!_aiV1) {
    _aiV1 = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || "",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return _aiV1;
}

export function getGenAIBeta(): GoogleGenAI {
  if (!_aiBeta) {
    _aiBeta = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || "",
      httpOptions: {
        apiVersion: "v1beta",
        timeout: 300_000,
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return _aiBeta;
}

export const ai = new Proxy({} as GoogleGenAI, {
  get(_target, prop) {
    const instance = getGenAI();
    const val = (instance as unknown as Record<string | symbol, unknown>)[prop];
    if (typeof val === "function") {
      return val.bind(instance);
    }
    return val;
  },
});
