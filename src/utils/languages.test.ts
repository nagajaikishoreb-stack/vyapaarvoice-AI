import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectScriptLanguage,
  getBcp47Tag,
  getLanguageOption,
  isRtlLanguage,
  normalizeLanguageCode,
  SUPPORTED_LANGUAGES,
} from './languages';
import { getCopy } from './i18n';

test('SUPPORTED_LANGUAGES includes Auto Detect, major Indian languages, and world languages', () => {
  const codes = new Set(SUPPORTED_LANGUAGES.map((l) => l.code));
  const required = [
    'auto', 'en', 'te', 'hi', 'ta', 'kn', 'ml', 'bn', 'mr', 'gu', 'pa',
    'ur', 'ar', 'zh', 'ja', 'ko', 'fr', 'de', 'es', 'pt', 'mixed',
  ];
  for (const code of required) {
    assert.ok(codes.has(code), `Missing language code: ${code}`);
  }
});

test('getBcp47Tag resolves regional Indian and world BCP-47 tags accurately', () => {
  assert.equal(getBcp47Tag('te'), 'te-IN');
  assert.equal(getBcp47Tag('hi'), 'hi-IN');
  assert.equal(getBcp47Tag('ta'), 'ta-IN');
  assert.equal(getBcp47Tag('kn'), 'kn-IN');
  assert.equal(getBcp47Tag('ml'), 'ml-IN');
  assert.equal(getBcp47Tag('en'), 'en-IN');
  assert.equal(getBcp47Tag('ja'), 'ja-JP');
  assert.equal(getBcp47Tag('ar'), 'ar-SA');
  assert.equal(getBcp47Tag('it-IT'), 'it-IT');
  assert.equal(getBcp47Tag('auto', 'ta-IN'), 'ta-IN');
  assert.equal(getBcp47Tag('auto'), 'en-IN');
});

test('normalizeLanguageCode normalizes tags, names, and custom codes safely', () => {
  assert.equal(normalizeLanguageCode('te-IN'), 'te');
  assert.equal(normalizeLanguageCode('hi_IN'), 'hi');
  assert.equal(normalizeLanguageCode('Telugu'), 'te');
  assert.equal(normalizeLanguageCode('Japanese'), 'ja');
  assert.equal(normalizeLanguageCode('it-IT'), 'it-IT');
  assert.equal(normalizeLanguageCode('   ', 'auto'), 'auto');
  assert.equal(normalizeLanguageCode(null, 'en'), 'en');
});

test('detectScriptLanguage detects Telugu, Hindi, Tamil, Kannada, Malayalam, Urdu, Arabic, Japanese, Korean, Chinese', () => {
  assert.equal(detectScriptLanguage('ఈరోజు 500 రూపాయల సేల్స్'), 'te');
  assert.equal(detectScriptLanguage('आज 500 रुपये की बिक्री'), 'hi');
  assert.equal(detectScriptLanguage('இன்று 450 ரூபாய் விற்பனை'), 'ta');
  assert.equal(detectScriptLanguage('ಇಂದು 500 ರೂಪಾಯಿ ಮಾರಾಟ'), 'kn');
  assert.equal(detectScriptLanguage('ഇന്ന് 500 രൂപ വിൽപ്പന'), 'ml');
  assert.equal(detectScriptLanguage('آج 500 روپے کی فروخت ہوئی ہے۔'), 'ur');
  assert.equal(detectScriptLanguage('مرحبا كيف حالك اليوم'), 'ar');
  assert.equal(detectScriptLanguage('今日は500円の売上を記録してください'), 'ja');
  assert.equal(detectScriptLanguage('오늘 500원 매출을 기록하세요'), 'ko');
  assert.equal(detectScriptLanguage('今天记录500元销售额'), 'zh');
  assert.equal(detectScriptLanguage('Record 500 rupees sale'), null);
});

test('isRtlLanguage identifies Urdu and Arabic accurately', () => {
  assert.equal(isRtlLanguage('ur'), true);
  assert.equal(isRtlLanguage('ar'), true);
  assert.equal(isRtlLanguage('te'), false);
  assert.equal(isRtlLanguage('en'), false);
});

test('getCopy always returns a valid Dictionary for every supported and custom language', () => {
  for (const lang of SUPPORTED_LANGUAGES) {
    const dict = getCopy(lang.code);
    assert.ok(dict.nav.dashboard.length > 0);
    assert.ok(dict.actions.retry.length > 0);
    assert.ok(dict.voiceIntro.length > 0);
  }
  const customDict = getCopy('it-IT');
  assert.ok(customDict.nav.dashboard.length > 0);
  assert.match(customDict.voiceIntro, /it-IT/);
  assert.equal(getLanguageOption('it-IT').code, 'it-IT');
});
