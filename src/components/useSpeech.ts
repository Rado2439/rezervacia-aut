
import { useCallback, useEffect, useRef, useState } from "react";

/* Minimálne typy Web Speech API (nie sú v lib.dom) */
interface SRResult { isFinal: boolean; 0: { transcript: string } }
interface SREvent { resultIndex: number; results: ArrayLike<SRResult> }
interface SR {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type SRCtor = new () => SR;

function getCtor(): SRCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const ERRORS: Record<string, string> = {
  "not-allowed": "Prístup k mikrofónu je zakázaný. Povoľte ho v prehliadači (ikona zámku v adresnom riadku).",
  "service-not-allowed": "Rozpoznávanie reči nie je v tomto prehliadači povolené.",
  "no-speech": "Nič som nepočul. Skúste to znova, prípadne napíšte vetu.",
  "audio-capture": "Nenašiel sa mikrofón.",
  network: "Rozpoznávanie reči potrebuje pripojenie na internet.",
};

/** Hlasové rozpoznávanie v slovenčine (Chrome, Edge, Safari). */
export function useSpeech() {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<SR | null>(null);

  useEffect(() => setSupported(!!getCtor()), []);

  const start = useCallback((onFinal: (text: string) => void) => {
    const Ctor = getCtor();
    if (!Ctor) return;
    rec.current?.abort();
    const r = new Ctor();
    r.lang = "sk-SK";
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 1;
    let finalText = "";
    r.onresult = (e) => {
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText += res[0].transcript;
        else live += res[0].transcript;
      }
      setInterim((finalText + " " + live).trim());
    };
    r.onerror = (e) => {
      if (e.error !== "aborted") setError(ERRORS[e.error] ?? `Chyba rozpoznávania reči (${e.error}).`);
    };
    r.onend = () => {
      setListening(false);
      rec.current = null;
      if (finalText.trim()) onFinal(finalText.trim());
    };
    setError(null);
    setInterim("");
    setListening(true);
    rec.current = r;
    try {
      r.start();
    } catch {
      setListening(false);
    }
  }, []);

  const stop = useCallback(() => rec.current?.stop(), []);
  const abort = useCallback(() => {
    rec.current?.abort();
    setListening(false);
  }, []);

  useEffect(() => () => rec.current?.abort(), []);

  return { supported, listening, interim, error, start, stop, abort, setError };
}
