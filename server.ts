import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import type { LanguageMode, ParsedVoiceCommand } from './src/types/business.ts';
import { getBcp47Tag, getLanguageOption, normalizeLanguageCode } from './src/utils/languages.ts';
import {
  AppLocalizedError,
  extractAndParseAiJson,
  safeParseJson,
  safeTruncateUnicode,
  sanitizeUnicodeText,
  validateAndNormalizeVoiceResponse,
} from './src/utils/safeJson.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_TRANSCRIPT_CODE_POINTS = 4000;

const app = express();
app.use(express.json({ limit: '15mb' }));

// Ensure UTF-8 JSON Content-Type for all API routes
app.use('/api', (_req, res, next) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  next();
});

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface StoreContextPayload {
  shopName?: string;
  todayDate?: string;
  todaySales?: number;
  todayExpenses?: number;
  totalSales?: number;
  totalExpenses?: number;
  netProfit?: number;
  pendingCreditTotal?: number;
  inventorySummary?: { name: string; quantity: number; unit: string; unitPrice: number }[];
  creditsSummary?: { customerName: string; dueAmount: number }[];
}

interface InterpretRequestBody {
  transcript?: unknown;
  language?: unknown;
  context?: StoreContextPayload;
}

interface AudioInterpretRequestBody {
  audioBase64?: unknown;
  mimeType?: unknown;
  language?: unknown;
  context?: StoreContextPayload;
}

function formatGeminiError(err: unknown): { statusCode: number; code: string; message: string } {
  if (err instanceof AppLocalizedError) {
    return {
      statusCode: err.statusCode || 502,
      code: err.category,
      message: err.message,
    };
  }

  const rawMessage = err instanceof Error ? err.message : 'Failed to interpret voice command.';
  let cleanMessage = rawMessage;
  let statusCode = 500;
  let code = 'unknown';

  const parsedErr = safeParseJson<{ error?: { message?: string; code?: number; status?: string } }>(rawMessage);
  if (parsedErr.ok && parsedErr.value?.error) {
    const errObj = parsedErr.value.error;
    if (typeof errObj.message === 'string' && errObj.message.trim()) {
      cleanMessage = errObj.message;
    }
    if (errObj.code === 503 || errObj.status === 'UNAVAILABLE') {
      statusCode = 503;
      code = 'service_waking';
    } else if (errObj.code === 429 || errObj.status === 'RESOURCE_EXHAUSTED') {
      statusCode = 429;
      code = 'quota';
    } else if (errObj.code === 400 || errObj.code === 403 || errObj.status === 'PERMISSION_DENIED') {
      statusCode = errObj.code || 400;
      if (cleanMessage.toLowerCase().includes('api key') || cleanMessage.toLowerCase().includes('permission')) {
        code = 'api_key';
      }
    }
  }

  const lower = cleanMessage.toLowerCase();
  if (lower.includes('api key') || lower.includes('api_key_invalid') || lower.includes('permission_denied')) {
    code = 'api_key';
    cleanMessage = 'Gemini API key is missing or invalid. Add GEMINI_API_KEY in your .env file or server environment.';
  } else if (lower.includes('resource_exhausted') || lower.includes('quota') || statusCode === 429) {
    code = 'quota';
    statusCode = 429;
    cleanMessage = 'AI service quota temporarily reached. Please try again in a moment.';
  } else if (lower.includes('unavailable') || statusCode === 503) {
    code = 'service_waking';
    statusCode = 503;
    cleanMessage = 'AI service is temporarily busy. Please retry in a moment.';
  } else if (
    lower.includes('unexpected token') ||
    lower.includes('not valid json') ||
    lower.includes('json') ||
    lower.includes('syntaxerror')
  ) {
    code = 'malformed_response';
    statusCode = 502;
    cleanMessage = 'AI service returned an unexpected format. Please try again.';
  }

  return { statusCode, code, message: cleanMessage };
}

function buildLanguageInstruction(language: LanguageMode): string {
  const norm = normalizeLanguageCode(language, 'auto');
  if (norm === 'auto') {
    return `LANGUAGE MODE: AUTOMATIC DETECTION.
- Detect the exact language and script of USER_COMMAND (for example: Telugu తెలుగు, Hindi हिन्दी, Tamil தமிழ், Kannada ಕನ್ನಡ, Malayalam മലയാളം, Bengali বাংলা, Marathi मराठी, Gujarati ગુજરાતી, Punjabi ਪੰਜਾਬੀ, Urdu اردو, Arabic العربية, Chinese 中文, Japanese 日本語, Korean 한국어, French Français, German Deutsch, Spanish Español, Portuguese Português, English, Tenglish, or any other language).
- Respond in replyText, speakText, and summaryTitle strictly in THAT SAME detected language and native script!
- If the user wrote in Telugu, reply in natural Telugu script (తెలుగు). If Hindi, reply in natural Devanagari Hindi (हिन्दी). If Tamil, reply in Tamil (தமிழ்).
- Do NOT translate the user's words into English unnecessarily, and do NOT mix languages unless the user mixed them.`;
  }

  if (norm === 'mixed') {
    return `LANGUAGE MODE: Telugu-English Mixed (Tenglish).
- Understand commands in any language, and respond in friendly Telugu-English mixed (Tenglish) in Latin script (e.g., "Meeru ₹500 sales record chesaru").
- Keep item names, customer names, and descriptions from USER_COMMAND in their original script/meaning without unnecessary translation.`;
  }

  const opt = getLanguageOption(norm);
  return `LANGUAGE MODE: ${opt.englishName} (${opt.nativeName}, BCP-47: ${opt.bcp47}).
- Understand USER_COMMAND in whatever language or script it is written (Telugu, Hindi, Tamil, English, mixed, or any other world language).
- Preserve original item names, customer names, and meanings from USER_COMMAND inside extractedData without unnecessarily translating them into English.
- Write replyText, speakText, and summaryTitle naturally and politely in ${opt.englishName} (${opt.nativeName}), using its native script. Do NOT mix in other languages unless the user asked for it.`;
}

async function interpretTranscriptWithGemini(
  ai: GoogleGenAI,
  transcript: string,
  language: LanguageMode,
  context: StoreContextPayload
): Promise<ParsedVoiceCommand> {
  const languageInstruction = buildLanguageInstruction(language);

  const systemInstruction = `You are VyapaarVoice AI, a universal multilingual voice and text business assistant for a retail / Kirana store owner.
Understand commands spoken or typed in ANY world language (including Telugu తెలుగు, Hindi हिन्दी, Tamil தமிழ், Kannada ಕನ್ನಡ, Malayalam മലയാളം, Bengali বাংলা, Marathi मराठी, Gujarati ગુજરાતી, Punjabi ਪੰਜਾਬੀ, Urdu اردو, Arabic العربية, Chinese 中文, Japanese 日本語, Korean 한국어, French Français, German Deutsch, Spanish Español, Portuguese Português, English, Tenglish, and mixed speech).

Recognize regional and international grocery / retail item names without forcing translation, such as:
- బియ్యం / biyyam / चावल / அரிசி / ಅಕ್ಕಿ -> Rice
- పప్పు / pappu / दाल / பருப்பு -> Dal
- నూనె / nune / तेल / எண்ணெய் -> Oil
- పాలు / paalu / दूध / பால் -> Milk
- చక్కెర / panchadara / चीनी / சர்க்கரை -> Sugar
- అప్పు / appu / उधार / khata / கடன் -> Customer credit

Classify the user's command into exactly one intent:
1. "record_sale": User wants to log a sale amount. Set requiresConfirmation = true.
2. "record_expense": User wants to log an expense. Set requiresConfirmation = true.
3. "add_inventory": User wants to add or restock inventory items. Set requiresConfirmation = true.
4. "record_credit": Customer took credit/khata/appu/udhar. Set requiresConfirmation = true.
5. "receive_credit_payment": Customer repaid credit/appu/udhar. Set requiresConfirmation = true.
6. "query_inventory": User asks about stock of an item. Set requiresConfirmation = false. Use STORE_CONTEXT to give the exact quantity!
7. "query_summary": User asks about sales, expenses, profit, or pending credit. Set requiresConfirmation = false. Use STORE_CONTEXT numbers with ₹ symbol!
8. "general_help": Anything unclear, conversational, or greeting. Set requiresConfirmation = false.

CRITICAL RULES:
- Never fabricate store numbers when answering queries; always read from STORE_CONTEXT provided in the prompt.
- For financial or inventory mutations (intents 1 to 5), set requiresConfirmation = true and ask the shopkeeper to confirm the extracted details in replyText.
- ${languageInstruction}
- Preserve Unicode characters, regional scripts, emojis, quotes, and punctuation cleanly inside JSON string values.
- Keep replyText and speakText concise (1-2 sentences) and friendly. speakText should be clean plain text suitable for Text-to-Speech.
- Return ONLY valid JSON matching the response schema.`;

  const promptPayload = JSON.stringify({
    todayDate: context.todayDate || new Date().toISOString().slice(0, 10),
    userSelectedLanguage: language,
    storeContext: context,
    userCommand: transcript,
  });

  const attempts: Array<{ model: string; level: ThinkingLevel }> = [
    { model: 'gemini-3.1-flash-lite', level: ThinkingLevel.MINIMAL },
    { model: 'gemini-4-hydrogen', level: ThinkingLevel.LOW },
  ];
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts.length; attempt++) {
    const cfg = attempts[attempt];
    try {
      const response = await ai.models.generateContent({
        model: cfg.model,
        contents: promptPayload,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: cfg.level },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              intent: {
                type: Type.STRING,
                description:
                  'One of: record_sale, record_expense, add_inventory, record_credit, receive_credit_payment, query_inventory, query_summary, general_help',
              },
              requiresConfirmation: {
                type: Type.BOOLEAN,
                description: 'True for financial or stock write operations; false for read queries.',
              },
              detectedLanguage: {
                type: Type.STRING,
                description: 'Detected ISO 639-1 or BCP-47 language code of the user input (e.g., te, hi, ta, en, mixed, kn, ml, bn, mr, gu, pa, ur, ar, zh, ja, ko, fr, de, es, pt).',
              },
              summaryTitle: {
                type: Type.STRING,
                description: 'Short 3-6 word action summary title in the response language.',
              },
              replyText: {
                type: Type.STRING,
                description: 'Response text shown in UI in the target language.',
              },
              speakText: {
                type: Type.STRING,
                description: 'Clean spoken response for Text-to-Speech in the target language.',
              },
              extractedData: {
                type: Type.OBJECT,
                properties: {
                  amount: { type: Type.NUMBER },
                  itemSummary: { type: Type.STRING },
                  paymentMethod: { type: Type.STRING },
                  expenseCategory: { type: Type.STRING },
                  description: { type: Type.STRING },
                  itemName: { type: Type.STRING },
                  quantity: { type: Type.NUMBER },
                  unit: { type: Type.STRING },
                  unitPrice: { type: Type.NUMBER },
                  inventoryCategory: { type: Type.STRING },
                  customerName: { type: Type.STRING },
                  note: { type: Type.STRING },
                  date: { type: Type.STRING },
                  queryMetric: { type: Type.STRING },
                },
              },
            },
            required: [
              'intent',
              'requiresConfirmation',
              'detectedLanguage',
              'summaryTitle',
              'replyText',
              'speakText',
              'extractedData',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new AppLocalizedError('empty_response', 'AI returned an empty response.', 502);
      }

      const parsedJson = extractAndParseAiJson<Record<string, unknown>>(rawText);
      if (!parsedJson.ok) {
        throw new AppLocalizedError('malformed_response', 'AI returned an invalid structured response.', 502);
      }

      const normalized = validateAndNormalizeVoiceResponse(parsedJson.value, language, transcript);
      if (!normalized) {
        throw new AppLocalizedError('malformed_response', 'AI response missed required fields.', 502);
      }

      return normalized;
    } catch (err) {
      lastError = err;
      const rawMsg = err instanceof Error ? err.message : String(err);
      const isMalformed = err instanceof AppLocalizedError &&
        (err.category === 'malformed_response' || err.category === 'empty_response');
      const isTransient =
        isMalformed ||
        rawMsg.includes('503') ||
        rawMsg.includes('UNAVAILABLE') ||
        rawMsg.includes('429') ||
        rawMsg.includes('RESOURCE_EXHAUSTED') ||
        rawMsg.includes('NOT_FOUND');
      if (!isTransient || attempt === attempts.length - 1) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  throw lastError;
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'VyapaarVoice AI',
    aiConfigured: Boolean(createGeminiClient()),
  });
});

app.post('/api/voice/interpret', async (req, res) => {
  try {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as InterpretRequestBody;
    const rawTranscript = typeof body.transcript === 'string' ? sanitizeUnicodeText(body.transcript).trim() : '';
    const language = normalizeLanguageCode(body.language, 'auto');
    const context = body.context && typeof body.context === 'object' ? body.context : {};

    if (!rawTranscript) {
      res.status(400).json({ code: 'empty_input', error: 'Transcript is required.' });
      return;
    }

    const transcript = safeTruncateUnicode(rawTranscript, MAX_TRANSCRIPT_CODE_POINTS);

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'api_key',
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in your .env file or server environment.',
      });
      return;
    }

    const parsed = await interpretTranscriptWithGemini(ai, transcript, language, context);
    res.json(parsed);
  } catch (err) {
    const formatted = formatGeminiError(err);
    console.error('Gemini voice interpret error:', formatted.code, formatted.message);
    res.status(formatted.statusCode).json({ code: formatted.code, error: formatted.message });
  }
});

app.post('/api/voice/audio', async (req, res) => {
  try {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as AudioInterpretRequestBody;
    const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const rawMime = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : 'audio/webm';
    let mimeType = rawMime.split(';')[0].trim() || 'audio/webm';
    if (mimeType === 'audio/m4a' || mimeType === 'audio/x-m4a') {
      mimeType = 'audio/mp4';
    } else if (mimeType === 'video/webm') {
      mimeType = 'audio/webm';
    }
    const language = normalizeLanguageCode(body.language, 'auto');
    const context = body.context && typeof body.context === 'object' ? body.context : {};

    if (!audioBase64) {
      res.status(400).json({ code: 'empty_input', error: 'Audio recording data is required.' });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'api_key',
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in your .env file or server environment.',
      });
      return;
    }

    const langOpt = getLanguageOption(language);
    const bcp47 = getBcp47Tag(language);
    const transcriptionPrompt =
      language === 'auto'
        ? 'Transcribe this shopkeeper audio recording verbatim in the exact language and native script spoken (e.g., Telugu in తెలుగు script, Hindi in हिन्दी script, Tamil in தமிழ் script, English in Latin script, etc.). Preserve numbers and names accurately. Output ONLY the transcribed text.'
        : `Transcribe this shopkeeper audio recording verbatim. The user's preferred language is ${langOpt.englishName} (${bcp47}), though they may speak any language or mixed regional terms. Preserve the original spoken language and native script accurately. Output ONLY the transcribed text.`;

    const transcribeModels = ['gemini-3.5-transcribe', 'gemini-3.1-flash-lite'];
    let transcript = '';
    let lastTranscribeErr: unknown;
    for (let i = 0; i < transcribeModels.length; i++) {
      try {
        const transcribeResp = await ai.models.generateContent({
          model: transcribeModels[i],
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: audioBase64,
                },
              },
              { text: transcriptionPrompt },
            ],
          },
        });
        transcript = sanitizeUnicodeText(transcribeResp.text || '').trim();
        lastTranscribeErr = null;
        break;
      } catch (err) {
        lastTranscribeErr = err;
        if (i === transcribeModels.length - 1) throw err;
        await new Promise((r) => setTimeout(r, 200));
      }
    }
    if (lastTranscribeErr) {
      throw lastTranscribeErr;
    }
    if (!transcript) {
      res.status(422).json({
        code: 'no_speech',
        error: 'No clear speech was detected in the recording. Please speak closer to the microphone and try again.',
      });
      return;
    }

    const safeTranscript = safeTruncateUnicode(transcript, MAX_TRANSCRIPT_CODE_POINTS);
    const parsed = await interpretTranscriptWithGemini(ai, safeTranscript, language, context);
    res.json({
      transcript: safeTranscript,
      ...parsed,
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    console.error('Gemini voice audio error:', formatted.code, formatted.message);
    res.status(formatted.statusCode).json({ code: formatted.code, error: formatted.message });
  }
});

app.use('/api', (_req, res) => {
  res.status(404).json({ code: 'unknown', error: 'API endpoint not found.' });
});

app.use(
  '/api',
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    const errObj = err as { status?: number; statusCode?: number; type?: string };
    const status = errObj?.status || errObj?.statusCode || (errObj?.type === 'entity.too.large' ? 413 : 400);
    const code = errObj?.type === 'entity.too.large' ? 'payload_too_large' : 'malformed_response';
    const message =
      errObj?.type === 'entity.too.large'
        ? 'Voice recording or message is too large. Please make it shorter and try again.'
        : 'Invalid API request format. Please try again.';
    res.status(status).json({ code, error: message });
  }
);

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '30d',
        immutable: true,
      })
    );
    app.use(
      express.static(distDir, {
        maxAge: '1h',
      })
    );
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VyapaarVoice AI running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VyapaarVoice AI server:', err);
  process.exit(1);
});
