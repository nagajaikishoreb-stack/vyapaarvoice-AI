import type { LanguageMode } from '../types/business';
import { getLanguageOption, normalizeLanguageCode } from './languages';

export { SUPPORTED_LANGUAGES, getLanguageOption, getBcp47Tag, normalizeLanguageCode } from './languages';

export interface Dictionary {
  tagline: string;
  nav: {
    dashboard: string;
    voice: string;
    sales: string;
    expenses: string;
    inventory: string;
    credit: string;
    reports: string;
    settings: string;
    more: string;
  };
  kpis: {
    todaySales: string;
    todayExpenses: string;
    netProfit: string;
    pendingCredit: string;
    lowStock: string;
  };
  actions: {
    tapToSpeak: string;
    listening: string;
    askAssistant: string;
    addSale: string;
    addExpense: string;
    addItem: string;
    addCredit: string;
    confirmSave: string;
    cancel: string;
    exportCsv: string;
    saveSettings: string;
    retry: string;
    send: string;
    processing: string;
  };
  voiceIntro: string;
  voicePlaceholder: string;
  heroGreeting: string;
}

const EN_COPY: Dictionary = {
  tagline: 'Speak Your Business. Simplify Your Success.',
  nav: {
    dashboard: 'Dashboard',
    voice: 'AI Voice',
    sales: 'Sales',
    expenses: 'Expenses',
    inventory: 'Inventory',
    credit: 'Khata Credit',
    reports: 'Reports',
    settings: 'Settings',
    more: 'More',
  },
  kpis: {
    todaySales: "Today's Sales",
    todayExpenses: "Today's Expenses",
    netProfit: 'Total Net Profit',
    pendingCredit: 'Customer Credit Due',
    lowStock: 'Low Stock Alerts',
  },
  actions: {
    tapToSpeak: 'Tap to Speak',
    listening: 'Listening… Speak now',
    askAssistant: 'Open Voice Assistant',
    addSale: 'Add Sale',
    addExpense: 'Add Expense',
    addItem: 'Add Stock Item',
    addCredit: 'New Khata Entry',
    confirmSave: 'Confirm & Save',
    cancel: 'Cancel',
    exportCsv: 'Download CSV',
    saveSettings: 'Save Settings',
    retry: 'Retry',
    send: 'Ask AI',
    processing: 'Processing with Gemini AI…',
  },
  voiceIntro: 'Speak or type naturally in Telugu, Hindi, Tamil, English, or any language to manage sales, expenses, stock, and khata.',
  voicePlaceholder: 'Type or speak in any language… e.g. "Record 500 rupees sales today"',
  heroGreeting: 'Welcome back. Manage your Kirana ledger by voice or tap.',
};

export const COPY: Record<string, Dictionary> = {
  en: EN_COPY,
  auto: {
    ...EN_COPY,
    voiceIntro: 'Automatic language detection is active. Speak or type in Telugu, Hindi, Tamil, English, or any world language — AI replies in your language.',
    voicePlaceholder: 'Type or speak in your language… (Telugu, हिन्दी, தமிழ், English, etc.)',
  },
  te: {
    tagline: 'మీ వ్యాపారాన్ని మాట్లాడండి. విజయాన్ని సులభతరం చేయండి.',
    nav: {
      dashboard: 'డాష్‌బోర్డ్',
      voice: 'వాయిస్ AI',
      sales: 'సేల్స్',
      expenses: 'ఖర్చులు',
      inventory: 'స్టాక్',
      credit: 'ఖాతా అప్పు',
      reports: 'రిపోర్ట్స్',
      settings: 'సెట్టింగ్స్',
      more: 'మరిన్ని',
    },
    kpis: {
      todaySales: 'ఈరోజు సేల్స్',
      todayExpenses: 'ఈరోజు ఖర్చులు',
      netProfit: 'మొత్తం నికర లాభం',
      pendingCredit: 'రావలసిన అప్పు',
      lowStock: 'తక్కువ స్టాక్',
    },
    actions: {
      tapToSpeak: 'మాట్లాడటానికి నొక్కండి',
      listening: 'వింటున్నాను… ఇప్పుడు మాట్లాడండి',
      askAssistant: 'వాయిస్ అసిస్టెంట్',
      addSale: 'సేల్ నమోదు',
      addExpense: 'ఖర్చు నమోదు',
      addItem: 'స్టాక్ జోడించు',
      addCredit: 'కొత్త ఖాతా',
      confirmSave: 'నిర్ధారించి సేవ్ చేయి',
      cancel: 'రద్దు చేయి',
      exportCsv: 'CSV డౌన్‌లోడ్',
      saveSettings: 'సెట్టింగ్స్ సేవ్',
      retry: 'మళ్లీ ప్రయత్నించు',
      send: 'AI ని అడగండి',
      processing: 'Gemini AI తో ప్రాసెస్ అవుతోంది…',
    },
    voiceIntro: 'తెలుగు, ఇంగ్లీష్ లేదా మీకు నచ్చిన ఏ భాషలోనైనా సేల్స్, ఖర్చులు, స్టాక్ మరియు అప్పు వివరాలు చెప్పండి.',
    voicePlaceholder: 'ఇక్కడ మాట్లాడండి లేదా టైప్ చేయండి… ఉదా: "ఈరోజు 500 రూపాయల సేల్స్ నమోదు చేయి"',
    heroGreeting: 'నమస్కారం! మీ దుకాణం లెక్కలు మాటలతోనే నమోదు చేయండి.',
  },
  hi: {
    tagline: 'अपना व्यापार बोलें। सफलता आसान बनाएं।',
    nav: {
      dashboard: 'डैशबोर्ड',
      voice: 'वॉइस AI',
      sales: 'बिक्री',
      expenses: 'खर्च',
      inventory: 'स्टॉक',
      credit: 'उधार खाता',
      reports: 'रिपोर्ट्स',
      settings: 'सेटिंग्स',
      more: 'अधिक',
    },
    kpis: {
      todaySales: 'आज की बिक्री',
      todayExpenses: 'आज का खर्च',
      netProfit: 'कुल शुद्ध लाभ',
      pendingCredit: 'बकाया उधार',
      lowStock: 'कम स्टॉक',
    },
    actions: {
      tapToSpeak: 'बोलने के लिए दबाएं',
      listening: 'सुन रहा हूँ… अब बोलें',
      askAssistant: 'वॉइस असिस्टेंट',
      addSale: 'बिक्री जोड़ें',
      addExpense: 'खर्च जोड़ें',
      addItem: 'स्टॉक जोड़ें',
      addCredit: 'नया खाता',
      confirmSave: 'पुष्टि करें और सहेजें',
      cancel: 'रद्द करें',
      exportCsv: 'CSV डाउनलोड',
      saveSettings: 'सेटिंग्स सहेजें',
      retry: 'पुनः प्रयास करें',
      send: 'AI से पूछें',
      processing: 'Gemini AI से प्रोसेस हो रहा है…',
    },
    voiceIntro: 'हिन्दी, तेलुगु, अंग्रेज़ी या किसी भी भाषा में बोलकर या लिखकर बिक्री, खर्च, स्टॉक और उधार दर्ज करें।',
    voicePlaceholder: 'यहाँ बोलें या टाइप करें… जैसे: "आज 500 रुपये की बिक्री दर्ज करें"',
    heroGreeting: 'नमस्ते! अपनी दुकान का हिसाब बोलकर आसानी से दर्ज करें।',
  },
  ta: {
    tagline: 'உங்கள் வியாபாரத்தைப் பேசுங்கள். வெற்றியை எளிதாக்குங்கள்.',
    nav: {
      dashboard: 'டாஷ்போர்டு',
      voice: 'குரல் AI',
      sales: 'விற்பனை',
      expenses: 'செலவுகள்',
      inventory: 'சரக்கு',
      credit: 'கடன் கணக்கு',
      reports: 'அறிக்கைகள்',
      settings: 'அமைப்புகள்',
      more: 'மேலும்',
    },
    kpis: {
      todaySales: 'இன்றைய விற்பனை',
      todayExpenses: 'இன்றைய செலவுகள்',
      netProfit: 'மொத்த நிகர லாபம்',
      pendingCredit: 'வரவேண்டிய கடன்',
      lowStock: 'குறைந்த சரக்கு',
    },
    actions: {
      tapToSpeak: 'பேச தட்டவும்',
      listening: 'கேட்கிறேன்… இப்போது பேசுங்கள்',
      askAssistant: 'குரல் உதவியாளர்',
      addSale: 'விற்பனை சேர்',
      addExpense: 'செலவு சேர்',
      addItem: 'சரக்கு சேர்',
      addCredit: 'புதிய கடன்',
      confirmSave: 'உறுதிசெய்து சேமி',
      cancel: 'ரத்து செய்',
      exportCsv: 'CSV பதிவிறக்கம்',
      saveSettings: 'அமைப்புகளை சேமி',
      retry: 'மீண்டும் முயற்சி',
      send: 'AI-யிடம் கேள்',
      processing: 'Gemini AI மூலம் செயலாக்கப்படுகிறது…',
    },
    voiceIntro: 'தமிழ், தெலுங்கு, ஆங்கிலம் அல்லது எந்த மொழியிலும் பேசி அல்லது தட்டச்சு செய்து விற்பனை, செலவு மற்றும் சரக்கு பதிவு செய்யுங்கள்.',
    voicePlaceholder: 'இங்கே பேசவும் அல்லது தட்டச்சு செய்யவும்… எ.கா: "இன்று 500 ரூபாய் விற்பனை பதிவு செய்"',
    heroGreeting: 'வணக்கம்! உங்கள் கடை கணக்குகளை குரலால் எளிதாக பதிவு செய்யுங்கள்.',
  },
  kn: {
    ...EN_COPY,
    nav: {
      ...EN_COPY.nav,
      dashboard: 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
      voice: 'ಧ್ವನಿ AI',
      sales: 'ಮಾರಾಟ',
      expenses: 'ಖರ್ಚು',
      inventory: 'ದಾಸ್ತಾನು',
      credit: 'ಖಾತಾ ಸಾಲ',
      reports: 'ವರದಿಗಳು',
      settings: 'ಸೆಟ್ಟಿಂಗ್ಸ್',
    },
    actions: {
      ...EN_COPY.actions,
      tapToSpeak: 'ಮಾತನಾಡಲು ಒತ್ತಿರಿ',
      listening: 'ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದ್ದೇನೆ… ಮಾತನಾಡಿ',
      confirmSave: 'ದೃಢೀಕರಿಸಿ ಉಳಿಸಿ',
      cancel: 'ರದ್ದುಮಾಡಿ',
      retry: 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ',
      send: 'AI ಕೇಳಿ',
    },
    voiceIntro: 'ಕನ್ನಡ, ತೆಲುಗು, ಹಿಂದಿ ಅಥವಾ ಯಾವುದೇ ಭಾಷೆಯಲ್ಲಿ ಮಾತನಾಡಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.',
    heroGreeting: 'ನಮಸ್ಕಾರ! ನಿಮ್ಮ ಅಂಗಡಿಯ ಲೆಕ್ಕವನ್ನು ಧ್ವನಿಯ ಮೂಲಕ ಸುಲಭವಾಗಿ ದಾಖಲಿಸಿ.',
  },
  ml: {
    ...EN_COPY,
    nav: {
      ...EN_COPY.nav,
      dashboard: 'ഡാഷ്‌ബോർഡ്',
      voice: 'വോയ്‌സ് AI',
      sales: 'വിൽപ്പന',
      expenses: 'ചെലവുകൾ',
      inventory: 'സ്റ്റോക്ക്',
      credit: 'കടം',
      reports: 'റിപ്പോർട്ടുകൾ',
      settings: 'സെറ്റിംഗ്സ്',
    },
    actions: {
      ...EN_COPY.actions,
      tapToSpeak: 'സംസാരിക്കാൻ ടാപ്പ് ചെയ്യുക',
      listening: 'കേൾക്കുന്നു… ഇപ്പോൾ സംസാരിക്കുക',
      confirmSave: 'ഉറപ്പാക്കി സേവ് ചെയ്യുക',
      cancel: 'റദ്ദാക്കുക',
      retry: 'വീണ്ടും ശ്രമിക്കുക',
      send: 'AI-യോട് ചോദിക്കുക',
    },
    voiceIntro: 'മലയാളം, തെലുങ്ക്, ഹിന്ദಿ, ഇംഗ്ലീഷ് എന്നിവയിലോ ഏത് ഭാഷയിലോ സംസാരിക്കുകയോ ടൈപ്പ് ചെയ്യുകയോ ചെയ്യുക.',
    heroGreeting: 'നമസ്കാരം! നിങ്ങളുടെ കടയിലെ കണക്കുകൾ ശബ്ദത്തിലൂടെ എളുപ്പത്തിൽ രേഖപ്പെടുത്തുക.',
  },
  mixed: {
    tagline: 'Speak Your Business. Simplify Your Success.',
    nav: {
      dashboard: 'Dashboard',
      voice: 'Voice AI',
      sales: 'Sales',
      expenses: 'Kharchulu',
      inventory: 'Stock',
      credit: 'Appu Khata',
      reports: 'Reports',
      settings: 'Settings',
      more: 'More',
    },
    kpis: {
      todaySales: 'Eeroju Sales',
      todayExpenses: 'Eeroju Kharchulu',
      netProfit: 'Net Profit',
      pendingCredit: 'Raavalasina Appu',
      lowStock: 'Low Stock Items',
    },
    actions: {
      tapToSpeak: 'Tap Chesi Cheppandi',
      listening: 'Vintunnanu… Cheppandi',
      askAssistant: 'Voice Assistant',
      addSale: 'Add Sale',
      addExpense: 'Add Expense',
      addItem: 'Add Stock',
      addCredit: 'Add Khata',
      confirmSave: 'Confirm & Save',
      cancel: 'Cancel',
      exportCsv: 'Download CSV',
      saveSettings: 'Save Settings',
      retry: 'Retry',
      send: 'Ask AI',
      processing: 'Gemini AI tho process avuthundi…',
    },
    voiceIntro: 'Telugu, Hindi, English leda Tenglish lo maatladandi — sales, kharchulu, stock, mariyu appu ventane record avutayi.',
    voicePlaceholder: 'Speak or type command… e.g. "Ramesh 300 rupees appu teesukunnadu"',
    heroGreeting: 'Namaskaram! Mee shop lekkaalu voice tho easy ga record cheyandi.',
  },
  fr: {
    ...EN_COPY,
    actions: { ...EN_COPY.actions, tapToSpeak: 'Appuyer pour parler', listening: 'Écoute en cours…', confirmSave: 'Confirmer', cancel: 'Annuler', retry: 'Réessayer', send: 'Envoyer' },
    voiceIntro: 'Parlez ou écrivez dans votre langue pour enregistrer ventes, dépenses et stocks.',
    heroGreeting: 'Bienvenue. Gérez votre boutique facilement par la voix ou au clavier.',
  },
  es: {
    ...EN_COPY,
    actions: { ...EN_COPY.actions, tapToSpeak: 'Toca para hablar', listening: 'Escuchando…', confirmSave: 'Confirmar y guardar', cancel: 'Cancelar', retry: 'Reintentar', send: 'Enviar' },
    voiceIntro: 'Habla o escribe en cualquier idioma para registrar ventas, gastos e inventario.',
    heroGreeting: 'Bienvenido. Administra tu tienda por voz o texto fácilmente.',
  },
  de: {
    ...EN_COPY,
    actions: { ...EN_COPY.actions, tapToSpeak: 'Zum Sprechen tippen', listening: 'Höre zu…', confirmSave: 'Bestätigen & speichern', cancel: 'Abbrechen', retry: 'Erneut versuchen', send: 'Senden' },
    voiceIntro: 'Sprechen oder schreiben Sie in Ihrer Sprache, um Verkäufe, Ausgaben und Bestand zu erfassen.',
    heroGreeting: 'Willkommen zurück. Verwalten Sie Ihr Geschäft einfach per Sprache oder Text.',
  },
  ja: {
    ...EN_COPY,
    actions: { ...EN_COPY.actions, tapToSpeak: 'タップして話す', listening: '聞き取り中…', confirmSave: '確認して保存', cancel: 'キャンセル', retry: '再試行', send: '送信' },
    voiceIntro: '日本語やその他の言語で話したり入力したりして、売上・経費・在庫を管理できます。',
    heroGreeting: 'ようこそ。音声やテキストで店舗の帳簿を簡単に管理しましょう。',
  },
  zh: {
    ...EN_COPY,
    actions: { ...EN_COPY.actions, tapToSpeak: '点击说话', listening: '正在聆听…', confirmSave: '确认并保存', cancel: '取消', retry: '重试', send: '发送' },
    voiceIntro: '使用中文或任何语言说话或输入文字，即可记录销售、支出、库存和账目。',
    heroGreeting: '欢迎回来。通过语音或文字轻松管理您的店铺账目。',
  },
};

export function getCopy(language: LanguageMode): Dictionary {
  const code = normalizeLanguageCode(language, 'auto');
  if (COPY[code]) return COPY[code];
  const opt = getLanguageOption(code);
  if (code !== 'auto' && opt.englishName) {
    return {
      ...EN_COPY,
      voiceIntro: `Speak or type naturally in ${opt.nativeName}. AI understands and replies in your language.`,
    };
  }
  return EN_COPY;
}

export const SAMPLE_VOICE_COMMANDS: { lang: LanguageMode; label: string; text: string }[] = [
  { lang: 'te', label: 'తెలుగు · Sales', text: 'ఈరోజు 500 రూపాయల సేల్స్ నమోదు చేయి.' },
  { lang: 'te', label: 'తెలుగు · Stock Query', text: 'బియ్యం స్టాక్ ఎంత ఉంది?' },
  { lang: 'hi', label: 'हिन्दी · Expense', text: 'आज बिजली का बिल 1200 रुपये खर्च दर्ज करें।' },
  { lang: 'ta', label: 'தமிழ் · Sale', text: 'இன்று 450 ரூபாய் விற்பனை பதிவு செய்.' },
  { lang: 'en', label: 'English · Profit Query', text: 'How much profit did I make?' },
  { lang: 'mixed', label: 'Tenglish · Khata', text: 'Ramesh 300 rupees appu teesukunnadu.' },
];
