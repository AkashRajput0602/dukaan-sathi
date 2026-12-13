import { useCallback, useEffect, useRef, useState } from 'react';

const MAX_MS = 28000; // the speech service accepts up to 30 seconds
/** Records one push-to-talk clip. The microphone is open only between start and stop, and the clip is not kept. */
export function useRecorder({ onClip }) {
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState(null);
  const ref = useRef({});
  const cb = useRef(onClip); cb.current = onClip;
  const release = () => { clearTimeout(ref.current.timer); ref.current.stream?.getTracks().forEach((t) => t.stop()); ref.current = {}; };
  const stop = useCallback(() => { if (ref.current.rec?.state === 'recording') ref.current.rec.stop(); }, []);
  const abort = useCallback(() => { if (ref.current.rec) { ref.current.rec.onstop = null; stop(); } release(); setRecording(false); }, [stop]);
  const start = useCallback(async () => {
    setError(null);
    if (!window.isSecureContext) return setError('insecure');
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return setError('unsupported');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((m) => MediaRecorder.isTypeSupported(m));
      const rec = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 }), chunks = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => { const blob = new Blob(chunks, { type: rec.mimeType }); release(); setRecording(false); cb.current(blob); };
      ref.current = { rec, stream, timer: setTimeout(stop, MAX_MS) };
      rec.start(); setRecording(true);
    } catch (e) { release(); setError(e.name === 'NotFoundError' ? 'audio-capture' : 'not-allowed'); }
    return undefined;
  }, [stop]);
  useEffect(() => abort, [abort]);
  return { recording, error, start, stop, abort, clearError: () => setError(null) };
}
