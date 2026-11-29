import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  RotateCw,
  Send,
  Volume2,
  XCircle,
} from 'lucide-react';
import { speakMessage } from '../hooks/useShopStore';
import type {
  ExpenseCategory,
  ExpensePaymentMethod,
  InventoryCategory,
  LanguageMode,
  ParsedVoiceCommand,
  PaymentMethod,
  VoiceInteractionLog,
} from '../types/business';
import { getBcp47Tag, getCopy, getLanguageOption, SAMPLE_VOICE_COMMANDS } from '../utils/i18n';
import { getTodayISO } from '../utils/ledger';
import {
  formatSafeUserError,
  getLocalizedErrorMessage,
  sanitizeUnicodeText,
} from '../utils/safeJson';

interface VoiceAssistantViewProps {
  language: LanguageMode;
  aiConfigured?: boolean;
  voiceReplyEnabled: boolean;
  voiceLogs: VoiceInteractionLog[];
  onInterpret: (transcript: string) => Promise<ParsedVoiceCommand>;
  onInterpretAudio: (
    audioBase64: string,
    mimeType: string
  ) => Promise<ParsedVoiceCommand & { transcript: string }>;
  onConfirmSale: (input: {
    amount: number;
    itemSummary: string;
    paymentMethod: PaymentMethod;
    customerName?: string;
    source: 'voice';
    date: string;
  }) => Promise<void>;
  onConfirmExpense: (input: {
    amount: number;
    category: ExpenseCategory;
    description: string;
    paymentMethod: ExpensePaymentMethod;
    source: 'voice';
    date: string;
  }) => Promise<void>;
  onConfirmInventory: (input: {
    name: string;
    category: InventoryCategory;
    quantity: number;
    unit: string;
    unitPrice: number;
    reorderLevel: number;
  }) => Promise<void>;
  onConfirmCredit: (input: {
    customerName: string;
    amount: number;
    lastNote?: string;
  }) => Promise<void>;
  onConfirmCreditPayment: (customerName: string, amount: number, note?: string) => Promise<boolean>;
  onLogVoice: (log: Omit<VoiceInteractionLog, 'id' | 'ownerId' | 'createdAt'>) => Promise<void>;
}

interface SpeechRecognitionResultItem {
  transcript: string;
  confidence?: number;
}

interface SpeechRecognitionResult {
  isFinal?: boolean;
  0: SpeechRecognitionResultItem;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<SpeechRecognitionResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const PREFERRED_AUDIO_MIMES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/aac',
  'audio/ogg;codecs=opus',
  'audio/ogg',
];

function selectSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  for (const mime of PREFERRED_AUDIO_MIMES) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // ignore unsupported query
    }
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Could not encode audio recording.'));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

function formatRecordingDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function mapMicErrorMessage(err: unknown, language: LanguageMode): string {
  const name = err instanceof Error ? err.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return getLocalizedErrorMessage('mic_denied', language);
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return getLocalizedErrorMessage('mic_not_found', language);
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return getLocalizedErrorMessage('mic_busy', language);
  }
  return formatSafeUserError(err, language);
}

export const VoiceAssistantView: React.FC<VoiceAssistantViewProps> = ({
  language,
  aiConfigured = true,
  voiceReplyEnabled,
  voiceLogs,
  onInterpret,
  onInterpretAudio,
  onConfirmSale,
  onConfirmExpense,
  onConfirmInventory,
  onConfirmCredit,
  onConfirmCreditPayment,
  onLogVoice,
}) => {
  const t = getCopy(language);
  const langOpt = getLanguageOption(language);
  const [isListening, setIsListening] = useState(false);
  const [captureMode, setCaptureMode] = useState<'audio' | 'speech' | 'none'>('audio');
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailedCommand, setLastFailedCommand] = useState<
    | { type: 'text'; text: string }
    | { type: 'audio'; blob: Blob; mimeType: string }
    | null
  >(null);
  const [pendingAction, setPendingAction] = useState<{
    originalTranscript: string;
    parsed: ParsedVoiceCommand;
  } | null>(null);

  // Editable confirmation fields so the shopkeeper can tweak before saving
  const [editAmount, setEditAmount] = useState('');
  const [editText, setEditText] = useState('');
  const [editQty, setEditQty] = useState('');
  const [editParty, setEditParty] = useState('');
  const [lastAiReply, setLastAiReply] = useState<string | null>(null);
  const [lastReplyLang, setLastReplyLang] = useState<LanguageMode>(language);
  const [savingConfirm, setSavingConfirm] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const maxDurationTimeoutRef = useRef<number | null>(null);
  const discardRecordingRef = useRef(false);

  const clearRecordingTimers = () => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (maxDurationTimeoutRef.current !== null) {
      window.clearTimeout(maxDurationTimeoutRef.current);
      maxDurationTimeoutRef.current = null;
    }
  };

  const stopActiveMediaTracks = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore cleanup failure
        }
      });
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => {
    const hasMediaRecorder =
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== 'undefined';

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const hasSpeechRecognition = Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);

    if (hasMediaRecorder) {
      setCaptureMode('audio');
    } else if (hasSpeechRecognition) {
      setCaptureMode('speech');
    } else {
      setCaptureMode('none');
    }

    return () => {
      discardRecordingRef.current = true;
      clearRecordingTimers();
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      stopActiveMediaTracks();
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  // Keep speech recognition language synced if language changes while idle
  useEffect(() => {
    if (recognitionRef.current && !isListening) {
      recognitionRef.current.lang = getBcp47Tag(
        language,
        typeof navigator !== 'undefined' ? navigator.language : 'en-IN'
      );
    }
  }, [language, isListening]);

  const applyParsedResult = async (cleanTranscript: string, parsed: ParsedVoiceCommand) => {
    const replyLang = parsed.detectedLanguage || language;
    setLastAiReply(parsed.replyText);
    setLastReplyLang(replyLang);

    if (voiceReplyEnabled && parsed.speakText) {
      speakMessage(parsed.speakText, replyLang);
    }

    if (parsed.requiresConfirmation) {
      setPendingAction({ originalTranscript: cleanTranscript, parsed });
      setEditAmount(
        parsed.extractedData.amount !== undefined
          ? String(parsed.extractedData.amount)
          : ''
      );
      setEditText(
        parsed.extractedData.itemSummary ||
          parsed.extractedData.description ||
          parsed.extractedData.itemName ||
          'Kirana transaction'
      );
      setEditQty(
        parsed.extractedData.quantity !== undefined
          ? String(parsed.extractedData.quantity)
          : '1'
      );
      setEditParty(parsed.extractedData.customerName || '');
    } else {
      await onLogVoice({
        transcript: cleanTranscript,
        language: replyLang,
        intent: parsed.intent,
        replyText: parsed.replyText,
        confirmed: true,
      });
    }
  };

  const submitCommand = async (rawText: string) => {
    const clean = sanitizeUnicodeText(rawText).trim();
    if (!clean || processing) return;

    setErrorMsg(null);
    setLastFailedCommand(null);
    setLastAiReply(null);
    setPendingAction(null);
    setProcessing(true);

    try {
      const parsed = await onInterpret(clean);
      await applyParsedResult(clean, parsed);
    } catch (err) {
      setLastFailedCommand({ type: 'text', text: clean });
      setErrorMsg(formatSafeUserError(err, language));
    } finally {
      setProcessing(false);
    }
  };

  const submitAudioRecording = async (audioBlob: Blob, mimeType: string) => {
    setErrorMsg(null);
    setLastFailedCommand(null);
    setLastAiReply(null);
    setPendingAction(null);
    setProcessing(true);

    try {
      const base64 = await blobToBase64(audioBlob);
      const result = await onInterpretAudio(base64, mimeType);
      const cleanTranscript = sanitizeUnicodeText(result.transcript || '').trim();
      if (cleanTranscript) {
        setTranscript(cleanTranscript);
      }
      await applyParsedResult(cleanTranscript || 'Voice audio command', result);
    } catch (err) {
      setLastFailedCommand({ type: 'audio', blob: audioBlob, mimeType });
      setErrorMsg(formatSafeUserError(err, language));
    } finally {
      setProcessing(false);
    }
  };

  const handleRetry = () => {
    if (!lastFailedCommand || processing) return;
    if (lastFailedCommand.type === 'text') {
      void submitCommand(lastFailedCommand.text);
    } else {
      void submitAudioRecording(lastFailedCommand.blob, lastFailedCommand.mimeType);
    }
  };

  const stopRecording = (discard = false) => {
    discardRecordingRef.current = discard;
    clearRecordingTimers();

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        stopActiveMediaTracks();
        setIsListening(false);
      }
    } else {
      stopActiveMediaTracks();
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
    }
  };

  const startSpeechFallback = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecognitionCtor) {
      setCaptureMode('none');
      setErrorMsg(getLocalizedErrorMessage('speech_unsupported', language));
      return;
    }

    const recognition = new RecognitionCtor();
    const bcp47 = getBcp47Tag(
      language,
      typeof navigator !== 'undefined' ? navigator.language : 'en-IN'
    );
    recognition.lang = bcp47;
    recognition.continuous = false;
    recognition.interimResults = true;

    let finalHeard = '';
    let hadLanguageError = false;
    recognition.onresult = (event) => {
      let combined = '';
      for (let i = 0; i < event.results.length; i++) {
        const piece = event.results[i]?.[0]?.transcript || '';
        if (piece) {
          combined += (combined ? ' ' : '') + piece.trim();
        }
      }
      const cleanUnicode = sanitizeUnicodeText(combined).trim();
      finalHeard = cleanUnicode;
      setTranscript(cleanUnicode);
    };

    recognition.onerror = (ev) => {
      setIsListening(false);
      const code = ev.error || '';
      if (code === 'aborted') {
        return;
      }
      if (code === 'no-speech') {
        setErrorMsg(getLocalizedErrorMessage('no_speech', language));
        return;
      }
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setErrorMsg(getLocalizedErrorMessage('mic_denied', language));
        return;
      }
      if (code === 'audio-capture') {
        setErrorMsg(getLocalizedErrorMessage('mic_not_found', language));
        return;
      }
      if (code === 'language-not-supported') {
        hadLanguageError = true;
        setErrorMsg(getLocalizedErrorMessage('lang_unsupported', language));
        return;
      }
      setErrorMsg(getLocalizedErrorMessage('unknown', language));
    };

    recognition.onend = () => {
      setIsListening(false);
      if (!hadLanguageError && finalHeard.trim()) {
        void submitCommand(finalHeard.trim());
      }
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    try {
      recognition.start();
    } catch (err) {
      setIsListening(false);
      setErrorMsg(mapMicErrorMessage(err, language));
    }
  };

  const toggleMicrophone = async () => {
    if (processing) return;
    setErrorMsg(null);
    setLastFailedCommand(null);

    if (isListening) {
      stopRecording(false);
      return;
    }

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setErrorMsg(getLocalizedErrorMessage('mic_denied', language));
      return;
    }

    const hasMediaRecorder =
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== 'undefined';

    if (!hasMediaRecorder) {
      startSpeechFallback();
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (constraintErr) {
        const errName = constraintErr instanceof Error ? constraintErr.name : '';
        if (errName === 'OverconstrainedError' || errName === 'TypeError') {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } else {
          throw constraintErr;
        }
      }

      mediaStreamRef.current = stream;
      chunksRef.current = [];
      discardRecordingRef.current = false;

      const preferredMime = selectSupportedAudioMime();
      let recorder: MediaRecorder;
      try {
        recorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime, audioBitsPerSecond: 24000 })
          : new MediaRecorder(stream, { audioBitsPerSecond: 24000 });
      } catch {
        recorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime })
          : new MediaRecorder(stream);
      }

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onerror = () => {
        clearRecordingTimers();
        stopActiveMediaTracks();
        setIsListening(false);
        setErrorMsg(getLocalizedErrorMessage('mic_busy', language));
      };

      recorder.onstop = () => {
        clearRecordingTimers();
        stopActiveMediaTracks();
        setIsListening(false);

        if (discardRecordingRef.current) {
          chunksRef.current = [];
          return;
        }

        const effectiveMime =
          recorder.mimeType || preferredMime || chunksRef.current[0]?.type || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: effectiveMime });
        chunksRef.current = [];

        if (blob.size < 400) {
          setErrorMsg(getLocalizedErrorMessage('no_speech', language));
          return;
        }

        void submitAudioRecording(blob, effectiveMime);
      };

      setRecordingSeconds(0);
      setIsListening(true);
      recorder.start();

      recordTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);

      maxDurationTimeoutRef.current = window.setTimeout(() => {
        stopRecording(false);
      }, 20000);
    } catch (err) {
      clearRecordingTimers();
      stopActiveMediaTracks();
      setIsListening(false);
      setErrorMsg(mapMicErrorMessage(err, language));
    }
  };

  const handleConfirmTransaction = async () => {
    if (!pendingAction || savingConfirm) return;
    setSavingConfirm(true);
    setErrorMsg(null);
    const { parsed, originalTranscript } = pendingAction;
    const today = parsed.extractedData.date || getTodayISO();

    try {
      const amountNum = Number(editAmount);
      if (parsed.intent === 'record_sale') {
        if (!Number.isFinite(amountNum) || amountNum <= 0) {
          throw new Error(getLocalizedErrorMessage('invalid_amount', language));
        }
        await onConfirmSale({
          amount: amountNum,
          itemSummary: editText || 'Kirana Sale',
          paymentMethod:
            (parsed.extractedData.paymentMethod as PaymentMethod) || 'cash',
          customerName: editParty || undefined,
          source: 'voice',
          date: today,
        });
      } else if (parsed.intent === 'record_expense') {
        if (!Number.isFinite(amountNum) || amountNum <= 0) {
          throw new Error(getLocalizedErrorMessage('invalid_amount', language));
        }
        await onConfirmExpense({
          amount: amountNum,
          category: (parsed.extractedData.expenseCategory as ExpenseCategory) || 'misc',
          description: editText || 'Shop Expense',
          paymentMethod:
            (parsed.extractedData.paymentMethod as ExpensePaymentMethod) || 'cash',
          source: 'voice',
          date: today,
        });
      } else if (parsed.intent === 'add_inventory') {
        const qty = Number(editQty);
        if (!Number.isFinite(qty) || qty <= 0) {
          throw new Error(getLocalizedErrorMessage('invalid_amount', language));
        }
        await onConfirmInventory({
          name: editText || parsed.extractedData.itemName || 'Grocery Item',
          category:
            (parsed.extractedData.inventoryCategory as InventoryCategory) || 'other',
          quantity: qty,
          unit: parsed.extractedData.unit || 'packets',
          unitPrice: Number(parsed.extractedData.unitPrice || 20),
          reorderLevel: 10,
        });
      } else if (parsed.intent === 'record_credit') {
        if (!Number.isFinite(amountNum) || amountNum <= 0 || !editParty.trim()) {
          throw new Error(getLocalizedErrorMessage('invalid_amount', language));
        }
        await onConfirmCredit({
          customerName: editParty.trim(),
          amount: amountNum,
          lastNote: parsed.extractedData.note || editText || 'Voice khata entry',
        });
      } else if (parsed.intent === 'receive_credit_payment') {
        if (!Number.isFinite(amountNum) || amountNum <= 0 || !editParty.trim()) {
          throw new Error(getLocalizedErrorMessage('invalid_amount', language));
        }
        const matched = await onConfirmCreditPayment(
          editParty.trim(),
          amountNum,
          parsed.extractedData.note || 'Voice payment received'
        );
        if (!matched) {
          throw new Error(`No open khata found for "${editParty.trim()}".`);
        }
      }

      const replyLang = parsed.detectedLanguage || language;
      const confirmDoneText =
        replyLang === 'te'
          ? 'వివరాలు ఖాతాలో విజయవంతంగా సేవ్ చేయబడ్డాయి!'
          : replyLang === 'hi'
            ? 'विवरण सफलतापूर्वक सहेजे गए! खाता अपडेट हो गया है।'
            : replyLang === 'ta'
              ? 'விவரங்கள் வெற்றிகரமாக சேமிக்கப்பட்டன!'
              : replyLang === 'mixed'
                ? 'Details khata lo save chesavu! Dashboard updated.'
                : 'Saved successfully! Your store ledger is updated.';

      await onLogVoice({
        transcript: originalTranscript,
        language: replyLang,
        intent: parsed.intent,
        replyText: confirmDoneText,
        confirmed: true,
      });

      setPendingAction(null);
      setLastAiReply(confirmDoneText);
      setLastReplyLang(replyLang);
      if (voiceReplyEnabled) {
        speakMessage(confirmDoneText, replyLang);
      }
      setTranscript('');
    } catch (err) {
      setErrorMsg(formatSafeUserError(err, language));
    } finally {
      setSavingConfirm(false);
    }
  };

  const handleCancelTransaction = async () => {
    if (!pendingAction) return;
    const replyLang = pendingAction.parsed.detectedLanguage || language;
    await onLogVoice({
      transcript: pendingAction.originalTranscript,
      language: replyLang,
      intent: pendingAction.parsed.intent,
      replyText: 'Cancelled by shopkeeper before saving.',
      confirmed: false,
    });
    setPendingAction(null);
    setLastReplyLang(replyLang);
    setLastAiReply(
      replyLang === 'te'
        ? 'రద్దు చేయబడింది. మార్పులు సేవ్ కాలేదు.'
        : replyLang === 'hi'
          ? 'रद्द किया गया। कोई बदलाव सहेजा नहीं गया।'
          : replyLang === 'ta'
            ? 'ரத்து செய்யப்பட்டது. மாற்றங்கள் சேமிக்கப்படவில்லை.'
            : 'Cancelled. No changes were saved.'
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left/Center Voice Studio */}
      <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 flex flex-col items-center text-center">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900">
            VyapaarVoice AI Assistant
          </h1>
          <span className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md">
            {langOpt.nativeName}
          </span>
        </div>
        <p className="mt-1.5 text-sm text-slate-600 max-w-lg">
          {t.voiceIntro}
        </p>

        {!aiConfigured && (
          <div
            role="status"
            data-testid="ai-key-notice"
            dir="auto"
            className="mt-4 w-full text-left px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900"
          >
            {getLocalizedErrorMessage('api_key', language)}
          </div>
        )}

        {/* Prominent Animated Microphone Button */}
        <div className="relative my-7 flex items-center justify-center">
          {isListening && (
            <span
              aria-hidden="true"
              className="absolute w-28 h-28 rounded-full bg-rose-400/35 animate-mic-ring"
            />
          )}
          <button
            type="button"
            disabled={processing}
            onClick={() => void toggleMicrophone()}
            aria-label={isListening ? 'Stop recording and send' : 'Start voice command'}
            className={`relative z-10 w-24 h-24 min-w-[96px] min-h-[96px] rounded-full flex items-center justify-center transition-transform active:scale-95 touch-manipulation select-none shadow-lg disabled:opacity-60 ${
              isListening
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : 'bg-emerald-700 hover:bg-emerald-800 text-white'
            }`}
          >
            {processing ? (
              <Loader2 className="w-9 h-9 animate-spin" />
            ) : isListening ? (
              <MicOff className="w-9 h-9" />
            ) : (
              <Mic className="w-9 h-9" />
            )}
          </button>
        </div>

        <p className="text-sm font-medium text-emerald-800">
          {processing
            ? t.actions.processing
            : isListening
              ? `${t.actions.listening} (${formatRecordingDuration(recordingSeconds)})`
              : captureMode !== 'none'
                ? t.actions.tapToSpeak
                : t.voicePlaceholder}
        </p>

        {isListening && captureMode === 'audio' && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => stopRecording(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 touch-manipulation"
            >
              Stop &amp; Send
            </button>
            <button
              type="button"
              onClick={() => stopRecording(true)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 touch-manipulation"
            >
              {t.actions.cancel}
            </button>
          </div>
        )}

        {/* Text Command Input Bar (always available even if mic is unavailable) */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitCommand(transcript);
          }}
          className="mt-5 w-full flex items-center gap-2"
        >
          <input
            type="text"
            dir="auto"
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder={t.voicePlaceholder}
            aria-label="Voice or text command"
            className="flex-1 min-w-0 min-h-[44px] px-4 py-3 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
          />
          <button
            type="submit"
            disabled={processing || isListening || !transcript.trim()}
            aria-label="Send command"
            className="min-h-[44px] px-4 py-3 rounded-xl bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800 disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap shrink-0 touch-manipulation"
          >
            {processing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>{t.actions.send}</span>
          </button>
        </form>

        {errorMsg && (
          <div
            role="alert"
            dir="auto"
            className="mt-4 w-full text-left px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800 flex items-center justify-between gap-3"
          >
            <span>{errorMsg}</span>
            {lastFailedCommand && (
              <button
                type="button"
                onClick={handleRetry}
                disabled={processing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>{t.actions.retry}</span>
              </button>
            )}
          </div>
        )}

        {/* AI Reply Bubble */}
        {lastAiReply && (
          <div
            data-testid="voice-ai-reply"
            dir="auto"
            className="mt-5 w-full text-left p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="text-xs font-medium text-emerald-800">
                VyapaarVoice Reply · {getLanguageOption(lastReplyLang).short}
              </div>
              <p className="mt-1 text-sm font-medium text-slate-900 whitespace-pre-wrap break-words">
                {lastAiReply}
              </p>
            </div>
            <button
              type="button"
              onClick={() => speakMessage(lastAiReply, lastReplyLang)}
              aria-label="Speak AI reply aloud"
              className="p-2 rounded-lg text-emerald-700 hover:bg-emerald-100 shrink-0"
            >
              <Volume2 className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Financial / Stock Transaction Confirmation Card */}
        {pendingAction && (
          <div
            data-testid="voice-confirmation-card"
            dir="auto"
            className="mt-5 w-full text-left p-5 rounded-2xl bg-[#f4faf6] border border-emerald-300 space-y-4"
          >
            <div>
              <div className="text-xs font-medium text-emerald-800">
                Confirmation Required · {pendingAction.parsed.intent.replace(/_/g, ' ')}
              </div>
              <h2 className="mt-0.5 text-base font-display font-bold text-slate-900">
                {pendingAction.parsed.summaryTitle}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {pendingAction.parsed.intent !== 'add_inventory' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Amount (₹)
                  </label>
                  <input
                    type="number"
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums"
                  />
                </div>
              )}

              {pendingAction.parsed.intent === 'add_inventory' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Quantity ({pendingAction.parsed.extractedData.unit || 'units'})
                  </label>
                  <input
                    type="number"
                    value={editQty}
                    onChange={(e) => setEditQty(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums"
                  />
                </div>
              )}

              {(pendingAction.parsed.intent === 'record_credit' ||
                pendingAction.parsed.intent === 'receive_credit_payment' ||
                pendingAction.parsed.intent === 'record_sale') && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    dir="auto"
                    value={editParty}
                    onChange={(e) => setEditParty(e.target.value)}
                    placeholder="Optional for counter sale"
                    className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Item / Description
                </label>
                <input
                  type="text"
                  dir="auto"
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void handleCancelTransaction()}
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 touch-manipulation"
              >
                <XCircle className="w-4 h-4 shrink-0" />
                <span>{t.actions.cancel}</span>
              </button>
              <button
                type="button"
                disabled={savingConfirm}
                onClick={() => void handleConfirmTransaction()}
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 disabled:opacity-50 touch-manipulation"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{savingConfirm ? 'Saving…' : t.actions.confirmSave}</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Right Column: Sample Commands + Recent Voice Log */}
      <aside className="lg:col-span-5 space-y-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <h2 className="text-base font-display font-semibold text-slate-900">
            Try Multilingual Commands
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Tap any example in Telugu, Hindi, Tamil, English, or Tenglish — or type in any language.
          </p>
          <div className="mt-3 space-y-2">
            {SAMPLE_VOICE_COMMANDS.map((sample) => (
              <button
                key={sample.text}
                type="button"
                disabled={processing || isListening}
                onClick={() => {
                  setTranscript(sample.text);
                  void submitCommand(sample.text);
                }}
                className="w-full min-h-[44px] text-left p-3 rounded-xl border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/50 transition-colors disabled:opacity-60 touch-manipulation"
              >
                <div className="text-[11px] font-medium text-emerald-700">
                  {sample.label}
                </div>
                <div className="mt-0.5 text-sm font-medium text-slate-900">
                  “{sample.text}”
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <h2 className="text-base font-display font-semibold text-slate-900 mb-3">
            Recent Voice Activity
          </h2>
          {voiceLogs.length === 0 ? (
            <p className="text-sm text-slate-500">No voice interactions yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {voiceLogs.slice(0, 6).map((log) => (
                <div key={log.id} className="py-2.5" dir="auto">
                  <div className="text-xs text-slate-500">
                    {String(log.language).toUpperCase()} · {log.intent.replace(/_/g, ' ')} ·{' '}
                    {log.confirmed ? 'Confirmed' : 'Cancelled'}
                  </div>
                  <div className="mt-0.5 text-sm font-medium text-slate-900 break-words">
                    “{log.transcript}”
                  </div>
                  <div className="mt-0.5 text-xs text-emerald-800 break-words">{log.replyText}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
