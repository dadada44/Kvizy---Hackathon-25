import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { GoogleGenAI } from '@google/genai';
import type { RequestEvent } from '@sveltejs/kit';

const GEMINI_API_KEY = env.GEMINI_API_KEY || env.GOOGLE_API_KEY;
if (!GEMINI_API_KEY) {
  console.error('⚠️ Gemini API key is missing. Please set GEMINI_API_KEY or GOOGLE_API_KEY in .env file');
}

const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

type Q = { id: number; text: string; options: string[]; answerIndex: number; explanation?: string };

function fallbackQuestions(topic?: string, count = 3): Q[] {
  return Array.from({ length: Math.max(1, count) }).map((_, i) => ({
    id: i + 1,
    text: topic ? `Ukázková otázka ${i + 1} na téma ${topic}` : `Ukázková otázka ${i + 1}`,
    options: ['Možnost A', 'Možnost B', 'Možnost C', 'Možnost D'],
    answerIndex: i % 4,
    explanation: topic ? `Krátké vysvětlení otázky ${i + 1} o ${topic}` : `Krátké vysvětlení k otázce ${i + 1}`
  }));
}

export async function POST({ request }: RequestEvent) {
  try {
    if (!GEMINI_API_KEY) {
      return json({ error: 'API key not configured' }, { status: 500 });
    }

    const body = await request.json().catch(() => ({})) as {
      topic?: string;
      markdown?: string;
      unit?: string;
      count?: number;
    };

    const { topic, markdown, unit, count = 5 } = body;

    // Build prompt for the model — ask for strict JSON output
    const prompt = `You are a helpful assistant that creates multiple-choice quiz questions in Czech.\n` +
      `Generate ${count} multiple-choice questions${topic ? ' about: ' + topic : ''}${unit ? ' for unit: ' + unit : ''}${markdown ? ' based on the provided markdown text.' : ''}.\n` +
      `Output must be valid JSON array with objects:{\n  \"text\":\"...\",\n  \"options\":[\"...\",\"...\"],\n  \"answerIndex\":0,\n  \"explanation\":\"...\"\n}\nwhere answerIndex is zero-based. Provide a short explanation sentence in Czech for each question in the 'explanation' field.\n` +
      `If you cannot generate that many distinct questions, generate as many as you can. Keep questions concise (one sentence) and options short. Respond in Czech.`;

    const contents = [
      {
        role: 'user',
        parts: [{ text: prompt }]
      }
    ];

    if (markdown) {
      contents.push({ role: 'user', parts: [{ text: `Zde je text jednotky:\n\n${markdown}` }] });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-lite',
      contents,
      config: {
        temperature: 0.4,
        maxOutputTokens: 1200,
        topP: 0.9
      }
    });

    const text = response.text?.trim();
    if (!text) throw new Error('Empty response from model');

    // Try to extract JSON from response
    let parsed: any = null;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      // try to find JSON substring
      const match = text.match(/\[\s*\{[\s\S]*\}\s*\]/);
      if (match) {
        try {
          parsed = JSON.parse(match[0]);
        } catch (e) {
          parsed = null;
        }
      }
    }

    if (!parsed || !Array.isArray(parsed)) {
      console.warn('Model returned non-JSON or unexpected format, using fallback');
      return json({ questions: fallbackQuestions(topic, Math.min(5, count)), fallback: true });
    }

    // Validate and normalize parsed
    const questions: Q[] = parsed
      .map((q: any, idx: number) => {
        if (!q || typeof q.text !== 'string' || !Array.isArray(q.options)) return null;
        const options = q.options.slice(0, 6).map((o: any) => String(o));
        let answerIndex = Number.isInteger(q.answerIndex) ? q.answerIndex : 0;
        if (answerIndex < 0 || answerIndex >= options.length) answerIndex = 0;
        const explanation = q.explanation ? String(q.explanation) : undefined;
        return { id: idx + 1, text: String(q.text), options, answerIndex, explanation } as Q;
      })
      .filter((v): v is Q => v !== null);

    if (!questions.length) {
      return json({ questions: fallbackQuestions(topic, Math.min(5, count)), fallback: true });
    }

    return json({ questions, fallback: false });
  } catch (error: any) {
    console.error('Quiz API error:', error?.message ?? error);
    return json({ error: 'Chyba při generování kvízu', message: error?.message ?? String(error) }, { status: 500 });
  }
}
