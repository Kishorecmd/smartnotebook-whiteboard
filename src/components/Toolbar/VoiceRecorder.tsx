import React, { useEffect, useRef, useState } from 'react';
import { Check, Mic, RotateCcw, Square, X } from 'lucide-react';

const MAX_SECONDS = 180;
const TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];

export const canRecordVoice = (): boolean => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

const explain = (error: unknown): string => {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'The microphone is blocked. Allow it for this site in the browser, then try again.';
  if (name === 'NotFoundError') return 'No microphone was found on this device.';
  if (name === 'NotReadableError') return 'Another app is using the microphone. Close it, then try again.';
  return 'The recording could not start. Please try again.';
};

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

interface VoiceRecorderProps {
  onClose: () => void;
  onAdd: (file: File) => Promise<void>;
}

/** Records a word, a sound or an instruction and puts it on the board as a sound the class can tap to hear. */
export const VoiceRecorder: React.FC<VoiceRecorderProps> = ({ onClose, onAdd }) => {
  const [phase, setPhase] = useState<'ready' | 'starting' | 'recording' | 'done' | 'adding'>('ready');
  const [seconds, setSeconds] = useState(0);
  const [name, setName] = useState('My recording');
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ blob: Blob; url: string } | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const open = useRef(true);

  const release = () => { stream.current?.getTracks().forEach((track) => track.stop()); stream.current = null; };

  // Closing the panel always lets go of the microphone, even while the browser is still asking for it.
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; if (recorder.current?.state === 'recording') recorder.current.stop(); release(); };
  }, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);
  useEffect(() => {
    if (phase !== 'recording') return;
    const startedAt = Date.now();
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setSeconds(elapsed);
      if (elapsed >= MAX_SECONDS && recorder.current?.state === 'recording') recorder.current.stop();
    }, 250);
    return () => clearInterval(timer);
  }, [phase]);

  const start = async () => {
    setError(null); setPreview(null); setSeconds(0); setPhase('starting');
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!open.current) { media.getTracks().forEach((track) => track.stop()); return; }
      stream.current = media;
      const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type));
      const next = new MediaRecorder(media, mimeType ? { mimeType } : undefined);
      const parts: Blob[] = [];
      next.ondataavailable = (event) => { if (event.data.size) parts.push(event.data); };
      next.onstop = () => {
        release();
        if (!open.current) return;
        const blob = new Blob(parts, { type: (next.mimeType || 'audio/webm').split(';')[0] });
        if (!blob.size) { setError('Nothing was recorded. Please try again.'); setPhase('ready'); return; }
        setPreview({ blob, url: URL.createObjectURL(blob) });
        setPhase('done');
      };
      recorder.current = next;
      next.start();
      setPhase('recording');
    } catch (err) {
      release();
      if (!open.current) return;
      setError(explain(err)); setPhase('ready');
    }
  };

  const add = async () => {
    if (!preview) return;
    setPhase('adding');
    const type = preview.blob.type;
    const extension = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
    try {
      await onAdd(new File([preview.blob], `${name.trim() || 'My recording'}.${extension}`, { type }));
      onClose();
    } catch {
      setError('The recording could not be added. Please try again.'); setPhase('done');
    }
  };

  return (
    <div className="wb-sheet-shade" onPointerDown={(event) => event.stopPropagation()} onKeyDown={(event) => { event.stopPropagation(); if (event.key === 'Escape') onClose(); }}>
      <div className="wb-sheet" role="dialog" aria-modal="true" aria-labelledby="voice-title">
        <header><h2 id="voice-title">Record your voice</h2><button type="button" aria-label="Close recorder" onClick={onClose}><X size={20} /></button></header>
        <p>{phase === 'recording' ? 'Listening… speak now.' : preview ? 'Listen to it, then add it to the board.' : 'Record a word, a sound or an instruction. Children tap it on the board to hear it.'}</p>
        {(phase === 'recording' || phase === 'starting') && <div className="wb-record-time" role="timer">{clock(seconds)}</div>}
        {preview && <>
          <audio controls src={preview.url} />
          <label>Name<input value={name} maxLength={60} onChange={(event) => setName(event.target.value)} /></label>
        </>}
        {error && <p role="alert" className="wb-sheet-error">{error}</p>}
        <footer>
          {phase === 'recording'
            ? <button type="button" className="wb-sheet-main is-recording" autoFocus onClick={() => recorder.current?.stop()}><Square size={18} />Stop</button>
            : preview
              ? <><button type="button" disabled={phase === 'adding'} onClick={() => void start()}><RotateCcw size={18} />Record again</button><button type="button" className="wb-sheet-main" disabled={phase === 'adding'} onClick={() => void add()}><Check size={18} />Add to board</button></>
              : <button type="button" className="wb-sheet-main" autoFocus disabled={phase === 'starting'} onClick={() => void start()}><Mic size={18} />{phase === 'starting' ? 'Starting…' : 'Start recording'}</button>}
        </footer>
      </div>
    </div>
  );
};
