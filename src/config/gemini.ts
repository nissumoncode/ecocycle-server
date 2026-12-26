import { GoogleGenAI } from "@google/genai";
import { env } from "./env.js";

const gemini = new GoogleGenAI({
  apiKey: env.GEMINI_API_KEY,
  httpOptions: {
    timeout: 15000,
    retryOptions: {
      attempts: 2,
      initialDelay: 1,
      maxDelay: 2,
      expBase: 2,
      jitter: 1,
    },
  },
});

export default gemini;