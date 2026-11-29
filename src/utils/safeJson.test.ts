import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AppLocalizedError,
  extractAndParseAiJson,
  formatSafeUserError,
  getLocalizedErrorMessage,
  safeParseJson,
  safeTruncateUnicode,
  sanitizeUnicodeText,
  validateAndNormalizeVoiceResponse,
} from './safeJson';

test('safeParseJson never treats regional scripts, emojis, or malformed strings as valid JSON', () => {
  const plainInputs = [
    'ఈరోజు 500 రూపాయల సేల్స్ నమోదు చేయి.',
    'आज बिजली का बिल 1200 रुपये खर्च दर्ज करें।',
    'இன்று 450 ரூபாய் விற்பனை பதிவு செய்.',
    '日本語のテスト 🛒🌾',
    'مرحبا بالعالم',
    'Hello "quoted"\nnewline \\ backslash',
    '<html><body>502 Bad Gateway</body></html>',
    '',
    '   ',
    '{unterminated',
    'null',
    undefined,
    12345,
  ];

  for (const input of plainInputs) {
    const res = safeParseJson(input);
    assert.equal(res.ok, false);
  }
});

test('safeParseJson parses valid UTF-8 JSON containing Telugu, Hindi, Tamil, and emojis', () => {
  const payload = JSON.stringify({
    replyText: 'మీరు ₹500 బియ్యం సేల్ నమోదు చేశారు 🌾🛒 "ధన్యవాదాలు"\nశుభ దినం!',
    language: 'te',
  });
  const res = safeParseJson<{ replyText: string; language: string }>(payload);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value.language, 'te');
    assert.match(res.value.replyText, /బియ్యం/);
    assert.match(res.value.replyText, /🌾🛒/);
    assert.match(res.value.replyText, /"ధన్యవాదాలు"\nశుభ దినం!/);
  }
});

test('extractAndParseAiJson handles BOM, markdown code fences, commentary, and nested quotes/braces', () => {
  const fenced = '\uFEFF```json\n{"intent":"record_sale","replyText":"మీరు ₹500 {బియ్యం} \\"కొత్త\\" సేల్ నమోదు చేయమంటారా? 🛒"}\n```';
  const r1 = extractAndParseAiJson<{ intent: string; replyText: string }>(fenced);
  assert.equal(r1.ok, true);
  if (r1.ok) {
    assert.equal(r1.value.intent, 'record_sale');
    assert.match(r1.value.replyText, /\{బియ్యం\}/);
    assert.match(r1.value.replyText, /🛒/);
  }

  const proseWrapped = 'Here is the structured output:\n{"intent":"query_summary","replyText":"आज का लाभ ₹2,500 है।"}\nThank you!';
  const r2 = extractAndParseAiJson<{ intent: string; replyText: string }>(proseWrapped);
  assert.equal(r2.ok, true);
  if (r2.ok) {
    assert.equal(r2.value.intent, 'query_summary');
    assert.equal(r2.value.replyText, 'आज का लाभ ₹2,500 है।');
  }

  const invalid = extractAndParseAiJson('Sorry, I cannot respond in JSON: Unexpected token }');
  assert.equal(invalid.ok, false);
});

test('sanitizeUnicodeText and safeTruncateUnicode never split UTF-16 surrogate pairs', () => {
  const withEmoji = 'బియ్యం 🛒🌾✨ తెలుగు';
  const truncated = safeTruncateUnicode(withEmoji, 10);
  // Every code point must remain intact (no lone surrogates)
  for (let i = 0; i < truncated.length; i++) {
    const code = truncated.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = truncated.charCodeAt(i + 1);
      assert.ok(next >= 0xdc00 && next <= 0xdfff, 'High surrogate must be paired');
      i++;
    } else {
      assert.ok(!(code >= 0xdc00 && code <= 0xdfff), 'No orphan low surrogate');
    }
  }

  // Explicitly strip corrupt lone surrogates and NUL bytes
  const corrupt = 'Hello\u0000\uD83DWorld\uDC00!';
  assert.equal(sanitizeUnicodeText(corrupt), 'HelloWorld!');
});

test('validateAndNormalizeVoiceResponse normalizes valid/partial payloads and preserves non-English entities', () => {
  const telCommand = validateAndNormalizeVoiceResponse(
    {
      intent: 'record_sale',
      detectedLanguage: 'te',
      summaryTitle: 'సేల్ నమోదు',
      replyText: '₹500 బియ్యం సేల్ సేవ్ చేయమంటారా?',
      speakText: '500 రూపాయల బియ్యం సేల్ సేవ్ చేయమంటారా?',
      extractedData: {
        amount: '500',
        itemSummary: 'బియ్యం 5 కిలోలు 🌾',
        paymentMethod: 'upi',
        customerName: 'రమేష్',
      },
    },
    'auto',
    'ఈరోజు 500 రూపాయల బియ్యం సేల్ నమోదు చేయి'
  );
  assert.ok(telCommand);
  assert.equal(telCommand.intent, 'record_sale');
  assert.equal(telCommand.requiresConfirmation, true);
  assert.equal(telCommand.detectedLanguage, 'te');
  assert.equal(telCommand.extractedData.amount, 500);
  assert.equal(telCommand.extractedData.itemSummary, 'బియ్యం 5 కిలోలు 🌾');
  assert.equal(telCommand.extractedData.customerName, 'రమేష్');

  // Auto fallback script detection when detectedLanguage is omitted
  const hiCommand = validateAndNormalizeVoiceResponse(
    {
      intent: 'query_summary',
      replyText: 'आज की बिक्री ₹1,200 है।',
      extractedData: {},
    },
    'auto',
    'आज की बिक्री कितनी हुई?'
  );
  assert.ok(hiCommand);
  assert.equal(hiCommand.detectedLanguage, 'hi');
  assert.equal(hiCommand.requiresConfirmation, false);

  assert.equal(validateAndNormalizeVoiceResponse(null, 'en'), null);
  assert.equal(validateAndNormalizeVoiceResponse([], 'en'), null);
  assert.equal(validateAndNormalizeVoiceResponse('not an object', 'en'), null);
});

test('formatSafeUserError never leaks raw JSON parsing or SyntaxError strings and localizes messages', () => {
  const rawErrors = [
    new SyntaxError("Unexpected token 'ఈ', \"ఈరోజు...\" is not valid JSON"),
    new Error('JSON.parse: unexpected character at line 1 column 1'),
    new Error('Not valid JSON'),
    new Error('Unterminated string in JSON at position 42'),
    new Error('Unicode encoding error in response'),
    JSON.stringify({ error: 'Unexpected token < in JSON at position 0' }),
  ];

  const langs = ['en', 'te', 'hi', 'ta', 'kn', 'ml', 'mixed'] as const;
  for (const lang of langs) {
    for (const err of rawErrors) {
      const msg = formatSafeUserError(err, lang);
      assert.ok(msg.length > 0);
      assert.doesNotMatch(msg, /unexpected token|not valid json|syntaxerror|json\.parse/i);
      assert.equal(msg, getLocalizedErrorMessage('malformed_response', lang));
    }
  }

  const wakingErr = new AppLocalizedError('service_waking', 'Service waking up', 503);
  assert.equal(formatSafeUserError(wakingErr, 'te'), getLocalizedErrorMessage('service_waking', 'te'));
});
