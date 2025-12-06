import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { GoogleGenAI } from '@google/genai';
import type { RequestHandler } from '@sveltejs/kit';

// ------------------------------------------------------------------
// Configuration
// ------------------------------------------------------------------
const GEMINI_API_KEY = env.GEMINI_API_KEY ?? env.GOOGLE_API_KEY;

if (!GEMINI_API_KEY) {
  console.error('Gemini API key is missing. Set GEMINI_API_KEY (or GOOGLE_API_KEY) in your .env file.');
}

// Initialize the client once (use the installed @google/genai package)
const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

// ------------------------------------------------------------------
// Types
// ------------------------------------------------------------------
type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

// ------------------------------------------------------------------
// POST handler
// ------------------------------------------------------------------
export const POST: RequestHandler = async (event) => {
  const { request } = event;

  try {
    // ------------------------------------------------------------------
    // 1. API key check
    // ------------------------------------------------------------------
    if (!GEMINI_API_KEY) {
      return json(
        {
          error: 'API key not configured',
          message: 'API klíč není nastavený. Zkontrolujte .env soubor.'
        },
        { status: 500 }
      );
    }

    // ------------------------------------------------------------------
    // 2. Parse request
    // ------------------------------------------------------------------
    const { messages } = await request.json() as { messages?: ChatMessage[] };

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return json({ error: 'Pole "messages" je povinné a nesmí být prázdné.' }, { status: 400 });
    }

    // ------------------------------------------------------------------
    // 3. System prompt (Gemini handles system instructions separately in newer SDK)
    // ------------------------------------------------------------------
    const systemInstruction = `
Jsi užitečný AI asistent pro studenty, který pomáhá s učením a porozuměním učebnicím a pracovním sešitům.
Odpovídej stručně, přehledně a zaměřuj se na klíčové informace.
Pomáhej studentům pochopit složité koncepty jednoduchým způsobem.
Odpovídej vždy v češtině, pokud uživatel píše česky.`;

    // ------------------------------------------------------------------
    // 4. Convert messages to Gemini format (use user/assistant roles)
    // ------------------------------------------------------------------
    // NOTE: the genai `generateContent` API accepts roles 'user' | 'model' — not 'assistant'.
    const history = messages.map((msg) => ({
      role: msg.role === 'user' ? 'user' : 'model',
      parts: [{ text: msg.content }]
    }));

    // Build contents array for the model — include system instruction first
    const contents = [
      { role: 'user', parts: [{ text: systemInstruction }] },
      ...history
    ];

    // ------------------------------------------------------------------
    // 5. Call Gemini via the installed @google/genai client
    // ------------------------------------------------------------------
    const response = await ai.models.generateContent({
      // Use a model that supports generateContent - match the quiz API usage
      model: 'gemini-2.5-flash-lite',
      contents,
      config: {
        temperature: 0.7,
        maxOutputTokens: 1000,
        topP: 0.8,
        topK: 40
      }
    });

    const responseText = response.text?.trim();

    if (!responseText) {
      throw new Error('Gemini vrátil prázdnou odpověď');
    }

    // ------------------------------------------------------------------
    // 6. Success response
    // ------------------------------------------------------------------
    // Return a response object compatible with the client (Chatbot expects `message`)
    return json({ message: responseText, role: 'assistant' as const });

  } catch (error: unknown) {
    console.error('Chat API error:', error);

    let message = 'Došlo k neočekávané chybě při komunikaci s Gemini API.';
    let status = 500;

    if (error instanceof Error) {
      const errMsg = error.message.toLowerCase();

      if (errMsg.includes('api key') || errMsg.includes('authentication')) {
        message = 'Neplatný nebo chybějící API klíč.';
      } else if (errMsg.includes('quota') || errMsg.includes('rate limit') || errMsg.includes('resource_exhausted')) {
        message = 'Překročena kvóta nebo rate limit Google Gemini API.';
      } else if (errMsg.includes('model')) {
        message = 'Požadovaný model není dostupný. Zkuste gemini-1.5-flash.';
      } else {
        message = error.message;
      }
    }

    return json({ error: message, message: `${message}` }, { status });
  }
};