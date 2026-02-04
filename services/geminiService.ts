import { GoogleGenAI, Type } from "@google/genai";
import { Task } from "../types";

// Always use const ai = new GoogleGenAI({apiKey: process.env.API_KEY});
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const getTaskInsights = async (tasks: Task[]): Promise<{ message: string; encouragement: string }> => {
  if (tasks.length === 0) return { message: "Your day is a blank canvas.", encouragement: "Add your first task to get started!" };

  const completed = tasks.filter(t => t.completed).length;
  const total = tasks.length;
  const percentage = Math.round((completed / total) * 100);

  const prompt = `
    Based on the following user tasks for today, provide a very short progress summary (1 sentence) and a punchy motivational tip (1 sentence).
    Tasks: ${tasks.map(t => `${t.title} (${t.completed ? 'Done' : 'Pending'})`).join(', ')}
    Current Progress: ${percentage}%
    Format: JSON { "message": "...", "encouragement": "..." }
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        // Recommended method for JSON structured output
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            message: {
              type: Type.STRING,
              description: 'Short progress summary message.',
            },
            encouragement: {
              type: Type.STRING,
              description: 'Motivational tip message.',
            },
          },
          propertyOrdering: ["message", "encouragement"],
        },
      }
    });

    const result = JSON.parse(response.text || '{}');
    return {
      message: result.message || `You've completed ${completed} out of ${total} tasks.`,
      encouragement: result.encouragement || "Keep pushing forward!"
    };
  } catch (error) {
    console.error("Gemini Error:", error);
    return {
      message: `Progress: ${percentage}% achieved today.`,
      encouragement: "Stay focused on your goals!"
    };
  }
};