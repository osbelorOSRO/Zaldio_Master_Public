import React, { useEffect, useRef, useState } from "react";
import { Mic, Square, Send, Trash2, X } from "lucide-react";

interface VoiceRecorderProps {
  onAudioReady: (archivo: File, url: string) => void;
  onClose: () => void;
}

function formatTime(s: number) {
  const m = Math.floor(s / 60).toString().padStart(2, "0");
  const sec = (s % 60).toString().padStart(2, "0");
  return `${m}:${sec}`;
}

const getUserMedia = async (): Promise<MediaStream> => {
  if (navigator.mediaDevices?.getUserMedia) {
    return navigator.mediaDevices.getUserMedia({ audio: true });
  }
  throw new Error(
    window.isSecureContext
      ? "Tu navegador no soporta grabación de audio."
      : "Micrófono bloqueado: abre el panel en HTTPS o localhost."
  );
};

const VoiceRecorder: React.FC<VoiceRecorderProps> = ({ onAudioReady, onClose }) => {
  const [state, setState] = useState<"idle" | "recording" | "preview">("idle");
  const [segundos, setSegundos] = useState(0);
  const audioBlobRef = useRef<Blob | null>(null);
  const [audioURL, setAudioURL] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fallbackRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (state === "recording") {
      setSegundos(0);
      intervalRef.current = setInterval(() => setSegundos((p) => p + 1), 1000);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [state]);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const iniciar = async () => {
    try {
      setErrorMsg(null);
      const stream = await getUserMedia();
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => { if (e.data?.size > 0) chunks.push(e.data); };
      recorder.onstop = () => {
        const mime = chunks[0]?.type || "audio/webm";
        const blob = new Blob(chunks, { type: mime });
        audioBlobRef.current = blob;
        setAudioURL(URL.createObjectURL(blob));
        setState("preview");
        stopStream();
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setState("recording");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "No se pudo acceder al micrófono.");
      fallbackRef.current?.click();
    }
  };

  const detener = () => {
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
    }
  };

  const descartar = () => {
    if (mediaRecorderRef.current?.state === "recording") mediaRecorderRef.current.stop();
    stopStream();
    audioBlobRef.current = null;
    setAudioURL(null);
    setErrorMsg(null);
    setState("idle");
  };

  const handleClose = () => {
    descartar();
    onClose();
  };

  const enviar = () => {
    const audioBlob = audioBlobRef.current;
    if (!audioBlob || !audioURL) return;
    const file = new File([audioBlob], `nota_voz_${Date.now()}.webm`, { type: audioBlob.type || "audio/webm" });
    onAudioReady(file, audioURL);
    audioBlobRef.current = null;
    setAudioURL(null);
    setState("idle");
  };

  return (
    <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 z-50 w-[300px]">
      <div className="bg-card border border-border rounded-2xl shadow-xl p-4 flex flex-col gap-3">

        {/* Header */}
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            {state === "idle" && "Nota de voz"}
            {state === "recording" && "Grabando…"}
            {state === "preview" && "Vista previa"}
          </span>
          <button
            type="button"
            onClick={handleClose}
            className="text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Cerrar"
          >
            <X size={16} />
          </button>
        </div>

        {/* Estado: idle */}
        {state === "idle" && (
          <div className="flex flex-col items-center gap-3 py-2">
            <button
              type="button"
              onClick={iniciar}
              className="w-14 h-14 rounded-full bg-primary hover:bg-primary/80 flex items-center justify-center transition-colors shadow-md"
              aria-label="Iniciar grabación"
            >
              <Mic size={24} className="text-primary-foreground" />
            </button>
            <span className="text-xs text-muted-foreground">Toca para grabar</span>
            {errorMsg && <p className="text-xs text-destructive text-center">{errorMsg}</p>}
          </div>
        )}

        {/* Estado: recording */}
        {state === "recording" && (
          <div className="flex flex-col items-center gap-3 py-2">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-destructive animate-pulse" />
              <span className="text-sm font-mono font-bold text-destructive">{formatTime(segundos)}</span>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={descartar}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs text-muted-foreground hover:text-foreground border border-border hover:border-foreground/30 transition-colors"
              >
                <Trash2 size={13} /> Descartar
              </button>
              <button
                type="button"
                onClick={detener}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs bg-destructive/10 text-destructive hover:bg-destructive/20 border border-destructive/30 transition-colors"
              >
                <Square size={13} /> Detener
              </button>
            </div>
          </div>
        )}

        {/* Estado: preview */}
        {state === "preview" && audioURL && (
          <div className="flex flex-col gap-3">
            {/* eslint-disable-next-line jsx-a11y/media-has-caption -- nota de voz grabada en vivo, no existe transcripción disponible */}
            <audio src={audioURL} controls aria-label="Reproducir nota de voz grabada" className="w-full h-8" />
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={descartar}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs text-muted-foreground hover:text-foreground border border-border hover:border-foreground/30 transition-colors"
              >
                <Trash2 size={13} /> Descartar
              </button>
              <button
                type="button"
                onClick={enviar}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs bg-primary text-primary-foreground hover:bg-primary/80 transition-colors"
              >
                <Send size={13} /> Enviar
              </button>
            </div>
          </div>
        )}

        {/* Fallback file input */}
        <input
          ref={fallbackRef}
          type="file"
          accept="audio/*"
          capture="user"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            onAudioReady(file, URL.createObjectURL(file));
            e.currentTarget.value = "";
            onClose();
          }}
        />
      </div>
    </div>
  );
};

export default VoiceRecorder;
