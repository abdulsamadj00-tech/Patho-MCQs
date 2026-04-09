import { GoogleGenAI, Type } from "@google/genai";
import { MCQ } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export async function generateOnlineMCQs(topics: string[], count: number): Promise<MCQ[]> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("Gemini API key is required for online mode.");
  }

  const prompt = `Generate ${count} high-yield USMLE Step 1 style Pathology multiple-choice questions. 
  Focus on the following topics: ${topics.join(", ")}.
  Each question must be challenging and clinically relevant.
  Return the result as a JSON array of objects matching this schema:
  {
    "topic": string,
    "difficulty": "Easy" | "Normal" | "Hard" | "Harder",
    "source": "Standard Question Bank",
    "question": string,
    "options": string[] (exactly 4 options),
    "correct": number (0-3 index),
    "exp": string (detailed high-yield explanation),
    "book": string (reference book like Robbins or Pathoma),
    "subtopic": string
  }`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              topic: { type: Type.STRING },
              difficulty: { type: Type.STRING, enum: ["Easy", "Normal", "Hard", "Harder"] },
              source: { type: Type.STRING },
              question: { type: Type.STRING },
              options: { type: Type.ARRAY, items: { type: Type.STRING } },
              correct: { type: Type.INTEGER },
              exp: { type: Type.STRING },
              book: { type: Type.STRING },
              subtopic: { type: Type.STRING },
            },
            required: ["topic", "difficulty", "source", "question", "options", "correct", "exp", "book", "subtopic"],
          },
        },
      },
    });

    const text = response.text;
    if (!text) throw new Error("No response from Gemini");
    return JSON.parse(text) as MCQ[];
  } catch (error) {
    console.error("Error generating online MCQs:", error);
    throw error;
  }
}
