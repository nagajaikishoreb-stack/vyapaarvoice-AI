import type {
  ExpenseCategory,
  ExpensePaymentMethod,
  InventoryCategory,
  LanguageMode,
  ParsedVoiceCommand,
  PaymentMethod,
  VoiceExtractedData,
  VoiceIntentType,
} from '../types/business';
import { detectScriptLanguage, normalizeLanguageCode } from './languages.ts';

export type ErrorCategory =
  | 'empty_input'
  | 'empty_response'
  | 'malformed_response'
  | 'network'
  | 'service_waking'
  | 'api_key'
  | 'quota'
  | 'payload_too_large'
  | 'no_speech'
  | 'mic_denied'
  | 'mic_not_found'
  | 'mic_busy'
  | 'speech_unsupported'
  | 'lang_unsupported'
  | 'invalid_amount'
  | 'unknown';

export class AppLocalizedError extends Error {
  readonly category: ErrorCategory;
  readonly statusCode?: number;

  constructor(category: ErrorCategory, message: string, statusCode?: number) {
    super(message);
    this.name = 'AppLocalizedError';
    this.category = category;
    this.statusCode = statusCode;
  }
}

/**
 * Removes unpaired UTF-16 surrogates and null bytes while preserving all valid
 * Unicode scripts, emojis, punctuation, quotes, newlines, and symbols.
 */
export function sanitizeUnicodeText(input: string): string {
  if (typeof input !== 'string') return '';
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code === 0) continue; // strip NUL byte
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < input.length ? input.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += input[i] + input[i + 1];
        i++;
      }
      // else drop lone high surrogate
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      // drop lone low surrogate
    } else {
      out += input[i];
    }
  }
  return out;
}

/**
 * Truncates text by Unicode code points so multi-byte characters and emojis
 * are never split mid-surrogate pair.
 */
export function safeTruncateUnicode(input: string, maxCodePoints: number): string {
  const clean = sanitizeUnicodeText(input);
  if (maxCodePoints <= 0) return '';
  const codePoints = Array.from(clean);
  if (codePoints.length <= maxCodePoints) return clean;
  return codePoints.slice(0, maxCodePoints).join('');
}

export type SafeJsonResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: 'empty' | 'html' | 'invalid_json' };

/**
 * Safely parses JSON only when the input is valid JSON.
 * Never throws and never treats plain human text or HTML as JSON.
 */
export function safeParseJson<T = unknown>(raw: unknown): SafeJsonResult<T> {
  if (typeof raw !== 'string') {
    return { ok: false, reason: 'invalid_json' };
  }
  const cleaned = sanitizeUnicodeText(raw).replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    return { ok: false, reason: 'empty' };
  }
  if (cleaned.startsWith('<')) {
    return { ok: false, reason: 'html' };
  }
  const firstChar = cleaned[0];
  if (firstChar !== '{' && firstChar !== '[' && firstChar !== '"' && firstChar !== 't' && firstChar !== 'f' && firstChar !== 'n' && !/[-\d]/.test(firstChar)) {
    return { ok: false, reason: 'invalid_json' };
  }
  try {
    const parsed = JSON.parse(cleaned) as T;
    if (parsed === null || parsed === undefined) {
      return { ok: false, reason: 'empty' };
    }
    return { ok: true, value: parsed };
  } catch {
    return { ok: false, reason: 'invalid_json' };
  }
}

/**
 * Scans for the first balanced JSON object `{ ... }` in a string while
 * properly respecting string literals and backslash escape sequences.
 */
function findBalancedJsonObject(text: string): string | null {
  const start = text.indexOf('{');
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return text.slice(start, i + 1);
      }
    }
  }
  return null;
}

/**
 * Parses structured JSON returned by an AI model, gracefully handling BOM,
 * optional markdown code fences, or surrounding commentary.
 */
export function extractAndParseAiJson<T = Record<string, unknown>>(
  raw: unknown
): SafeJsonResult<T> {
  if (typeof raw !== 'string') {
    return { ok: false, reason: 'empty' };
  }
  const cleaned = sanitizeUnicodeText(raw).replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    return { ok: false, reason: 'empty' };
  }

  // 1. Direct parse
  const direct = safeParseJson<T>(cleaned);
  if (direct.ok) return direct;

  // 2. Strip markdown code fence if present
  let unfenced = cleaned;
  if (unfenced.startsWith('```')) {
    unfenced = unfenced
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const fromFence = safeParseJson<T>(unfenced);
    if (fromFence.ok) return fromFence;
  }

  // 3. Scan for a balanced JSON object block
  const balanced = findBalancedJsonObject(unfenced);
  if (balanced) {
    const fromBalanced = safeParseJson<T>(balanced);
    if (fromBalanced.ok) return fromBalanced;
  }

  return { ok: false, reason: 'invalid_json' };
}

const VALID_INTENTS: ReadonlySet<VoiceIntentType> = new Set([
  'record_sale',
  'record_expense',
  'add_inventory',
  'record_credit',
  'receive_credit_payment',
  'query_inventory',
  'query_summary',
  'general_help',
]);

const MUTATION_INTENTS: ReadonlySet<VoiceIntentType> = new Set([
  'record_sale',
  'record_expense',
  'add_inventory',
  'record_credit',
  'receive_credit_payment',
]);

const VALID_PAYMENT_METHODS: ReadonlySet<PaymentMethod | ExpensePaymentMethod> = new Set([
  'cash',
  'upi',
  'card',
  'credit',
  'bank',
]);

const VALID_EXPENSE_CATEGORIES: ReadonlySet<ExpenseCategory> = new Set([
  'stock',
  'rent',
  'electricity',
  'transport',
  'staff',
  'misc',
]);

const VALID_INVENTORY_CATEGORIES: ReadonlySet<InventoryCategory> = new Set([
  'grains',
  'snacks',
  'beverages',
  'dairy',
  'personal_care',
  'spices',
  'other',
]);

function safeOptionalString(val: unknown, maxLen: number): string | undefined {
  if (typeof val !== 'string') return undefined;
  const clean = safeTruncateUnicode(val.trim(), maxLen);
  return clean || undefined;
}

function safeOptionalPositiveNumber(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
    return val;
  }
  if (typeof val === 'string' && val.trim()) {
    const parsed = Number(val.trim());
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  return undefined;
}

export function validateAndNormalizeVoiceResponse(
  raw: unknown,
  requestedLanguage: LanguageMode,
  inputTranscript?: string
): ParsedVoiceCommand | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  const obj = raw as Record<string, unknown>;
  const rawIntent = typeof obj.intent === 'string' ? obj.intent.trim() : '';
  const intent: VoiceIntentType = VALID_INTENTS.has(rawIntent as VoiceIntentType)
    ? (rawIntent as VoiceIntentType)
    : 'general_help';

  const requiresConfirmation =
    typeof obj.requiresConfirmation === 'boolean'
      ? obj.requiresConfirmation
      : MUTATION_INTENTS.has(intent);

  const scriptFallback = inputTranscript ? detectScriptLanguage(inputTranscript) : null;
  const fallbackLang =
    requestedLanguage === 'auto'
      ? scriptFallback || 'en'
      : requestedLanguage;

  const detectedLanguage = normalizeLanguageCode(
    obj.detectedLanguage,
    fallbackLang
  );

  const rawExtracted =
    obj.extractedData && typeof obj.extractedData === 'object' && !Array.isArray(obj.extractedData)
      ? (obj.extractedData as Record<string, unknown>)
      : {};

  const extractedData: VoiceExtractedData = {};
  const amount = safeOptionalPositiveNumber(rawExtracted.amount);
  if (amount !== undefined) extractedData.amount = amount;

  const itemSummary = safeOptionalString(rawExtracted.itemSummary, 200);
  if (itemSummary) extractedData.itemSummary = itemSummary;

  if (
    typeof rawExtracted.paymentMethod === 'string' &&
    VALID_PAYMENT_METHODS.has(rawExtracted.paymentMethod as PaymentMethod | ExpensePaymentMethod)
  ) {
    extractedData.paymentMethod = rawExtracted.paymentMethod as PaymentMethod | ExpensePaymentMethod;
  }

  if (
    typeof rawExtracted.expenseCategory === 'string' &&
    VALID_EXPENSE_CATEGORIES.has(rawExtracted.expenseCategory as ExpenseCategory)
  ) {
    extractedData.expenseCategory = rawExtracted.expenseCategory as ExpenseCategory;
  }

  const description = safeOptionalString(rawExtracted.description, 200);
  if (description) extractedData.description = description;

  const itemName = safeOptionalString(rawExtracted.itemName, 120);
  if (itemName) extractedData.itemName = itemName;

  const quantity = safeOptionalPositiveNumber(rawExtracted.quantity);
  if (quantity !== undefined) extractedData.quantity = quantity;

  const unit = safeOptionalString(rawExtracted.unit, 20);
  if (unit) extractedData.unit = unit;

  const unitPrice = safeOptionalPositiveNumber(rawExtracted.unitPrice);
  if (unitPrice !== undefined) extractedData.unitPrice = unitPrice;

  if (
    typeof rawExtracted.inventoryCategory === 'string' &&
    VALID_INVENTORY_CATEGORIES.has(rawExtracted.inventoryCategory as InventoryCategory)
  ) {
    extractedData.inventoryCategory = rawExtracted.inventoryCategory as InventoryCategory;
  }

  const customerName = safeOptionalString(rawExtracted.customerName, 100);
  if (customerName) extractedData.customerName = customerName;

  const note = safeOptionalString(rawExtracted.note, 300);
  if (note) extractedData.note = note;

  if (
    typeof rawExtracted.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(rawExtracted.date.trim())
  ) {
    extractedData.date = rawExtracted.date.trim();
  }

  if (
    typeof rawExtracted.queryMetric === 'string' &&
    ['sales', 'expenses', 'profit', 'credit', 'overview'].includes(rawExtracted.queryMetric)
  ) {
    extractedData.queryMetric = rawExtracted.queryMetric as VoiceExtractedData['queryMetric'];
  }

  const replyText =
    safeOptionalString(obj.replyText, 2000) ||
    safeOptionalString(obj.speakText, 2000) ||
    'Command understood.';

  const speakText =
    safeOptionalString(obj.speakText, 2000) || replyText;

  const summaryTitle =
    safeOptionalString(obj.summaryTitle, 120) ||
    intent.replace(/_/g, ' ');

  return {
    intent,
    requiresConfirmation,
    detectedLanguage,
    summaryTitle,
    replyText,
    speakText,
    extractedData,
  };
}

const ERROR_MESSAGES: Record<string, Record<ErrorCategory, string>> = {
  en: {
    empty_input: 'Please type or speak a command before sending.',
    empty_response: 'The AI service returned an empty response. Please try again.',
    malformed_response: 'Could not process the response right now. Please try again.',
    network: 'Connection issue detected. Check your internet and tap Retry.',
    service_waking: 'The AI assistant is waking up. Please tap Retry in a moment.',
    api_key: 'AI service key is not configured yet. Add GEMINI_API_KEY in your .env file or server environment. Manual ledger features remain ready to use.',
    quota: 'AI service limit reached temporarily. Please try again shortly.',
    payload_too_large: 'The message or recording is too large. Please make it shorter.',
    no_speech: 'No clear speech was detected. Speak closer to the mic or type below.',
    mic_denied: 'Microphone access is blocked. Allow microphone permission or type your command below.',
    mic_not_found: 'No microphone was found on this device. You can type your command below.',
    mic_busy: 'Your microphone is in use by another app. Close it and try again.',
    speech_unsupported: 'Voice recognition is unavailable in this browser. Please type your command below.',
    lang_unsupported: 'Browser speech recognition does not support this language directly. Use the mic recorder or type below.',
    invalid_amount: 'Please enter a valid positive number.',
    unknown: 'Something went wrong while processing your request. Please try again.',
  },
  te: {
    empty_input: 'దయచేసి పంపే ముందు కమాండ్ టైప్ చేయండి లేదా మాట్లాడండి.',
    empty_response: 'AI నుండి స్పందన రాలేదు. దయచేసి మళ్లీ ప్రయత్నించండి.',
    malformed_response: 'ఈ అభ్యర్థనను ప్రాసెస్ చేయడంలో సమస్య వచ్చింది. దయచేసి మళ్లీ ప్రయత్నించండి.',
    network: 'ఇంటర్నెట్ కనెక్షన్ సమస్య ఉంది. కనెక్షన్ చూసి మళ్లీ ప్రయత్నించండి.',
    service_waking: 'AI సేవ సిద్ధమవుతోంది. కొద్దిసేపటి తర్వాత మళ్లీ ప్రయత్నించండి.',
    api_key: 'AI సేవ కీ ఇంకా సెటప్ కాలేదు. మీ .env ఫైల్ లేదా సర్వర్ ఎన్విరాన్‌మెంట్‌లో GEMINI_API_KEY చేర్చండి. మాన్యువల్ ఖాతా ఫీచర్లు యథావిధిగా పనిచేస్తాయి.',
    quota: 'AI సేవ పరిమితి తాత్కాలికంగా పూర్తయింది. కొద్దిసేపటి తర్వాత ప్రయత్నించండి.',
    payload_too_large: 'సందేశం లేదా రికార్డింగ్ చాలా పెద్దదిగా ఉంది. కొంచెం చిన్నదిగా ప్రయత్నించండి.',
    no_speech: 'మాట స్పష్టంగా వినిపించలేదు. మైక్ దగ్గర మాట్లాడండి లేదా టైప్ చేయండి.',
    mic_denied: 'మైక్రోఫోన్ అనుమతి నిలిపివేయబడింది. అనుమతి ఇవ్వండి లేదా క్రింద టైప్ చేయండి.',
    mic_not_found: 'ఈ పరికరంలో మైక్రోఫోన్ కనబడలేదు. మీరు క్రింద టైప్ చేయవచ్చు.',
    mic_busy: 'మైక్రోఫోన్ వేరే యాప్‌లో వాడబడుతోంది. దాన్ని మూసి మళ్లీ ప్రయత్నించండి.',
    speech_unsupported: 'ఈ బ్రౌజర్‌లో వాయిస్ గుర్తింపు అందుబాటులో లేదు. క్రింద టైప్ చేయండి.',
    lang_unsupported: 'బ్రౌజర్ ఈ భాష వాయిస్ గుర్తింపుకు మద్దతు ఇవ్వడం లేదు. దయచేసి క్రింద టైప్ చేయండి.',
    invalid_amount: 'దయచేసి సరైన మొత్తాన్ని నమోదు చేయండి.',
    unknown: 'మీ అభ్యర్థనను ప్రాసెస్ చేయడంలో లోపం జరిగింది. దయచేసి మళ్లీ ప్రయత్నించండి.',
  },
  hi: {
    empty_input: 'कृपया भेजने से पहले कोई कमांड टाइप करें या बोलें।',
    empty_response: 'AI सेवा से कोई उत्तर नहीं मिला। कृपया पुनः प्रयास करें।',
    malformed_response: 'अभी उत्तर को प्रोसेस करने में समस्या आई। कृपया पुनः प्रयास करें।',
    network: 'नेटवर्क कनेक्शन में समस्या है। इंटरनेट जांचें और पुनः प्रयास करें।',
    service_waking: 'AI सहायक तैयार हो रहा है। कृपया कुछ सेकंड बाद पुनः प्रयास करें।',
    api_key: 'AI सेवा कुंजी अभी सेट नहीं है। कृपया अपनी .env फ़ाइल या सर्वर एनवायरनमेंट में GEMINI_API_KEY जोड़ें। मैनुअल खाता सुविधाएँ सामान्य रूप से काम करती रहेंगी।',
    quota: 'AI सेवा की सीमा अस्थायी रूप से पूरी हो गई है। कृपया थोड़ी देर बाद प्रयास करें।',
    payload_too_large: 'संदेश या रिकॉर्डिंग बहुत बड़ी है। कृपया इसे छोटा रखें।',
    no_speech: 'स्पष्ट आवाज़ सुनाई नहीं दी। माइक के पास बोलें या नीचे टाइप करें।',
    mic_denied: 'माइक्रोफ़ोन की अनुमति बंद है। अनुमति दें या नीचे टाइप करें।',
    mic_not_found: 'इस डिवाइस पर कोई माइक्रोफ़ोन नहीं मिला। आप नीचे टाइप कर सकते हैं।',
    mic_busy: 'माइक्रोफ़ोन किसी दूसरे ऐप में उपयोग हो रहा है। कृपया उसे बंद करके पुनः प्रयास करें।',
    speech_unsupported: 'इस ब्राउज़र में वॉइस पहचान उपलब्ध नहीं है। कृपया नीचे टाइप करें।',
    lang_unsupported: 'ब्राउज़र इस भाषा के लिए सीधे वॉइस पहचान का समर्थन नहीं करता। कृपया नीचे टाइप करें।',
    invalid_amount: 'कृपया सही धनात्मक संख्या दर्ज करें।',
    unknown: 'आपका अनुरोध प्रोसेस करने में त्रुटि हुई। कृपया पुनः प्रयास करें।',
  },
  ta: {
    empty_input: 'அனுப்புவதற்கு முன் கட்டளையை தட்டச்சு செய்யவும் அல்லது பேசவும்.',
    empty_response: 'AI சேவையிலிருந்து பதில் வரவில்லை. மீண்டும் முயற்சிக்கவும்.',
    malformed_response: 'பதிலை செயலாக்க முடியவில்லை. தயவுசெய்து மீண்டும் முயற்சிக்கவும்.',
    network: 'இணைய இணைப்பில் சிக்கல் உள்ளது. இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.',
    service_waking: 'AI உதவியாளர் தயாராகிறது. சிறிது நேரத்தில் மீண்டும் முயற்சிக்கவும்.',
    api_key: 'AI சேவை விசை இன்னும் அமைக்கப்படவில்லை. உங்கள் .env கோப்பு அல்லது சர்வர் சூழலில் GEMINI_API_KEY ஐச் சேர்க்கவும். கைமுறை கணக்கு வசதிகள் தொடர்ந்து இயங்கும்.',
    quota: 'AI சேவை வரம்பு தற்காலிகமாக முடிந்துவிட்டது. சிறிது நேரத்தில் முயற்சிக்கவும்.',
    payload_too_large: 'செய்தி அல்லது பதிவு மிகப் பெரியது. சுருக்கமாக முயற்சிக்கவும்.',
    no_speech: 'தெளிவான பேச்சு கேட்கவில்லை. மைக் அருகில் பேசவும் அல்லது தட்டச்சு செய்யவும்.',
    mic_denied: 'மைக்ரோஃபோன் அனுமதி மறுக்கப்பட்டது. அனுமதி வழங்கவும் அல்லது கீழே தட்டச்சு செய்யவும்.',
    mic_not_found: 'இந்த சாதனத்தில் மைக்ரோஃபோன் இல்லை. கீழே தட்டச்சு செய்யலாம்.',
    mic_busy: 'மைக்ரோஃபோன் வேறொரு செயலியில் பயன்பாட்டில் உள்ளது. மீண்டும் முயற்சிக்கவும்.',
    speech_unsupported: 'இந்த உலாவியில் குரல் அங்கீகாரம் இல்லை. கீழே தட்டச்சு செய்யவும்.',
    lang_unsupported: 'இந்த மொழிக்கு உலாவி குரல் அங்கீகாரம் ஆதரிக்கப்படவில்லை. கீழே தட்டச்சு செய்யவும்.',
    invalid_amount: 'சரியான நேர்மறை எண்ணை உள்ளிடவும்.',
    unknown: 'உங்கள் கோரிக்கையை செயலாக்குவதில் பிழை ஏற்பட்டது. மீண்டும் முயற்சிக்கவும்.',
  },
  kn: {
    empty_input: 'ದಯವಿಟ್ಟು ಕಳುಹಿಸುವ ಮೊದಲು ಟೈಪ್ ಮಾಡಿ ಅಥವಾ ಮಾತನಾಡಿ.',
    empty_response: 'AI ಸೇವೆಯಿಂದ ಉತ್ತರ ಬಂದಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    malformed_response: 'ಪ್ರತಿಕ್ರಿಯೆಯನ್ನು ಪ್ರಕ್ರಿಯೆಗೊಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    network: 'ನೆಟ್‌ವರ್ಕ್ ಸಂಪರ್ಕದಲ್ಲಿ ದೋಷವಿದೆ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    service_waking: 'AI ಸಹಾಯಕ ಸಿದ್ಧವಾಗುತ್ತಿದೆ. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    api_key: 'AI ಸೇವೆಯ ಕೀ ಸೆಟ್ ಆಗಿಲ್ಲ. Settings > Secrets ಪರಿಶೀಲಿಸಿ.',
    quota: 'AI ಸೇವೆಯ ಮಿತಿ ತಾತ್ಕಾಲಿಕವಾಗಿ ಮುಗಿದಿದೆ. ದಯವಿಟ್ಟು ನಂತರ ಪ್ರಯತ್ನಿಸಿ.',
    payload_too_large: 'ಸಂದೇಶ ಅಥವಾ ರೆಕಾರ್ಡಿಂಗ್ ತುಂಬಾ ದೊಡ್ಡದಾಗಿದೆ.',
    no_speech: 'ಸ್ಪಷ್ಟವಾದ ಧ್ವನಿ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಮಾತನಾಡಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.',
    mic_denied: 'ಮೈಕ್ರೋಫೋನ್ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ದಯವಿಟ್ಟು ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.',
    mic_not_found: 'ಈ ಸಾಧನದಲ್ಲಿ ಮೈಕ್ರೋಫೋನ್ ಕಂಡುಬಂದಿಲ್ಲ. ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.',
    mic_busy: 'ಮೈಕ್ರೋಫೋನ್ ಬೇರೆ ಆ್ಯಪ್‌ನಲ್ಲಿ ಬಳಕೆಯಲ್ಲಿದೆ.',
    speech_unsupported: 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆ ಲಭ್ಯವಿಲ್ಲ. ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.',
    lang_unsupported: 'ಈ ಭಾಷೆಗೆ ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆ ಲಭ್ಯವಿಲ್ಲ. ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.',
    invalid_amount: 'ದಯವಿಟ್ಟು ಸರಿಯಾದ ಮೊತ್ತವನ್ನು ನಮೂದಿಸಿ.',
    unknown: 'ದೋಷ ಕಂಡುಬಂದಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
  },
  ml: {
    empty_input: 'അയയ്ക്കുന്നതിന് മുമ്പ് ടൈപ്പ് ചെയ്യുക അല്ലെങ്കിൽ സംസാരിക്കുക.',
    empty_response: 'AI സേവനത്തിൽ നിന്ന് മറുപടി ലഭിച്ചില്ല. വീണ്ടും ശ്രമിക്കുക.',
    malformed_response: 'മറുപടി പ്രോസസ്സ് ചെയ്യാനായില്ല. ദയവായി വീണ്ടും ശ്രമിക്കുക.',
    network: 'ഇന്റർനെറ്റ് കണക്ഷനിൽ പ്രശ്നമുണ്ട്. വീണ്ടും ശ്രമിക്കുക.',
    service_waking: 'AI അസിസ്റ്റന്റ് തയ്യാറാകുന്നു. അല്പസമയത്തിനകം വീണ്ടും ശ്രമിക്കുക.',
    api_key: 'AI കീ ക്രമീകരിച്ചിട്ടില്ല. Settings > Secrets പരിശോധിക്കുക.',
    quota: 'AI സേവന പരിധി താൽക്കാലികമായി കഴിഞ്ഞു. അല്പസമയത്തിനകം ശ്രമിക്കുക.',
    payload_too_large: 'സന്ദേശം അല്ലെങ്കിൽ റെക്കോർഡിംഗ് വളരെ വലുതാണ്.',
    no_speech: 'വ്യക്തമായ ശബ്ദം കേട്ടില്ല. മൈക്കിന് അടുത്ത് സംസാരിക്കുക അല്ലെങ്കിൽ ടൈപ്പ് ചെയ്യുക.',
    mic_denied: 'മൈക്രോഫോൺ അനുമതി തടഞ്ഞിരിക്കുന്നു. താഴെ ടൈപ്പ് ചെയ്യുക.',
    mic_not_found: 'മൈക്രോഫോൺ കണ്ടെത്തിയില്ല. താഴെ ടൈപ്പ് ചെയ്യുക.',
    mic_busy: 'മൈക്രോഫോൺ മറ്റൊരു ആപ്പിൽ ഉപയോഗിക്കുന്നു.',
    speech_unsupported: 'ഈ ബ്രൗസറിൽ വോയ്‌സ് റെക്കഗ്നിഷൻ ലഭ്യമല്ല. താഴെ ടൈപ്പ് ചെയ്യുക.',
    lang_unsupported: 'ഈ ഭാഷയ്ക്ക് വോയ്‌സ് റെക്കഗ്നിഷൻ ലഭ്യമല്ല. താഴെ ടൈപ്പ് ചെയ്യുക.',
    invalid_amount: 'ശരിയായ തുക നൽകുക.',
    unknown: 'ഒരു പിശക് സംഭവിച്ചു. ദയവായി വീണ്ടും ശ്രമിക്കുക.',
  },
  mixed: {
    empty_input: 'Dayachesi send chese mundu command type cheyandi leda maatladandi.',
    empty_response: 'AI nundi reply raledu. Malli try cheyandi.',
    malformed_response: 'Response process cheyadam lo chinna issue vachindi. Malli try cheyandi.',
    network: 'Internet connection check chesi malli Retry cheyandi.',
    service_waking: 'AI assistant ready avuthundi. Konchem tarvata Retry cheyandi.',
    api_key: 'AI service key inka setup avaledu. Mee .env file lo GEMINI_API_KEY add cheyandi. Manual ledger features anni work avuthayi.',
    quota: 'AI limit temporary ga ayipoyindi. Konchem tarvata try cheyandi.',
    payload_too_large: 'Message leda recording chala peddadi ga undi. Konchem chinna ga try cheyandi.',
    no_speech: 'Voice clear ga vinapadaledu. Mic daggara maatladandi leda kindha type cheyandi.',
    mic_denied: 'Mic permission block ayindi. Permission ivvandi leda kindha type cheyandi.',
    mic_not_found: 'Ee device lo mic kanapadaledu. Kindha type cheyandi.',
    mic_busy: 'Mic vere app lo busy ga undi. Adi close chesi malli try cheyandi.',
    speech_unsupported: 'Ee browser lo voice recognition available ledu. Kindha type cheyandi.',
    lang_unsupported: 'Ee language voice recognition ki support ledu. Kindha type cheyandi.',
    invalid_amount: 'Dayachesi correct amount enter cheyandi.',
    unknown: 'Edho chinna error vachindi. Dayachesi malli try cheyandi.',
  },
};

export function getLocalizedErrorMessage(
  category: ErrorCategory,
  language: LanguageMode = 'en'
): string {
  const norm = normalizeLanguageCode(language, 'en');
  const dict = ERROR_MESSAGES[norm] || ERROR_MESSAGES.en;
  return dict[category] || ERROR_MESSAGES.en[category] || ERROR_MESSAGES.en.unknown;
}

const RAW_TECHNICAL_PATTERN =
  /unexpected token|not valid json|json\.?parse|syntaxerror|invalid character|unterminated string|unexpected end of json|unicode encoding/i;

/**
 * Classifies any thrown error into a user-friendly, localized message without
 * exposing raw JSON parse errors, SyntaxErrors, or stack traces.
 */
export function formatSafeUserError(err: unknown, language: LanguageMode = 'en'): string {
  if (err instanceof AppLocalizedError) {
    return getLocalizedErrorMessage(err.category, language);
  }

  let rawMsg = '';
  if (err instanceof Error) {
    rawMsg = err.message || '';
  } else if (typeof err === 'string') {
    rawMsg = err;
  }

  // Unwrap JSON-encoded error payloads (e.g. from FirestoreErrorInfo) without failing
  const maybeJson = safeParseJson<Record<string, unknown>>(rawMsg);
  if (maybeJson.ok && typeof maybeJson.value === 'object' && maybeJson.value !== null) {
    if (typeof maybeJson.value.error === 'string') {
      rawMsg = maybeJson.value.error;
    } else if (typeof maybeJson.value.message === 'string') {
      rawMsg = maybeJson.value.message;
    }
  }

  const lower = rawMsg.toLowerCase();

  if (!rawMsg.trim()) {
    return getLocalizedErrorMessage('unknown', language);
  }
  if (RAW_TECHNICAL_PATTERN.test(rawMsg)) {
    return getLocalizedErrorMessage('malformed_response', language);
  }
  if (lower.includes('empty response') || lower.includes('no clear speech')) {
    return getLocalizedErrorMessage(
      lower.includes('no clear speech') ? 'no_speech' : 'empty_response',
      language
    );
  }
  if (lower.includes('api_key') || lower.includes('api key') || lower.includes('secrets')) {
    return getLocalizedErrorMessage('api_key', language);
  }
  if (lower.includes('quota') || lower.includes('resource_exhausted') || lower.includes('429')) {
    return getLocalizedErrorMessage('quota', language);
  }
  if (lower.includes('too large') || lower.includes('413')) {
    return getLocalizedErrorMessage('payload_too_large', language);
  }
  if (lower.includes('waking up') || lower.includes('503') || lower.includes('502') || lower.includes('504')) {
    return getLocalizedErrorMessage('service_waking', language);
  }
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed')
  ) {
    return getLocalizedErrorMessage('network', language);
  }
  if (lower.includes('missing or insufficient permissions')) {
    return getLocalizedErrorMessage('unknown', language);
  }

  // If it's a clean business validation message (not technical JSON/SyntaxError), return it safely
  return sanitizeUnicodeText(rawMsg);
}
