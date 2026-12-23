import { useEffect, useState, type RefObject } from "react";

export interface BufferRequest { id: number; seconds: number }
export const validBufferSeconds = (seconds: number) => Number.isFinite(seconds) && seconds >= 1;
export function bufferedAhead(video: Pick<HTMLVideoElement, "buffered" | "currentTime">) {
  for (let i = 0; i < video.buffered.length; i++) {
    if (video.buffered.start(i) <= video.currentTime && video.buffered.end(i) >= video.currentTime) {
      return Math.max(0, video.buffered.end(i) - video.currentTime);
    }
  }
  return 0;
}

export function useVideoBuffer(ref: RefObject<HTMLVideoElement>, url: string, request: BufferRequest | null) {
  const [status, setStatus] = useState({ active: false, remaining: 0, ahead: 0, stalled: false });
  const [cancelled, setCancelled] = useState(0);
  const cancel = () => setCancelled(request?.id ?? 0);

  useEffect(() => {
    const video = ref.current;
    setStatus({ active: false, remaining: 0, ahead: 0, stalled: false });
    if (!video) return;
    const active = !!request && request.id !== cancelled && validBufferSeconds(request.seconds);
    let running = active;
    let disposed = false;
    let starting = false;
    const deadline = Date.now() + (request?.seconds ?? 0) * 1000;
    const update = () => {
      if (disposed) return;
      const remaining = running ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : 0;
      const ahead = bufferedAhead(video);
      setStatus(s => ({ ...s, active: running, remaining, ahead }));
      if (running && remaining === 0 && video.readyState >= 3 && !starting) {
        starting = true;
        video.play().then(() => {
          if (!disposed) { running = false; setStatus(s => ({ ...s, active: false })); }
        }).catch(() => {
          if (!disposed) { running = false; setStatus(s => ({ ...s, active: false })); }
        });
      }
    };
    const onPlay = () => { running = false; setStatus(s => ({ ...s, active: false, remaining: 0 })); };
    const onPause = () => { if (running) video.pause(); };
    const onStall = () => setStatus(s => ({ ...s, stalled: true }));
    const onProgress = () => { setStatus(s => ({ ...s, stalled: false })); update(); };
    const onError = () => { running = false; setStatus(s => ({ ...s, active: false, stalled: true })); };
    video.addEventListener("play", onPlay);
    video.addEventListener("loadedmetadata", onPause);
    video.addEventListener("progress", onProgress);
    video.addEventListener("canplay", onProgress);
    video.addEventListener("timeupdate", update);
    video.addEventListener("stalled", onStall);
    video.addEventListener("error", onError);
    if (active) { video.pause(); video.preload = "auto"; if (video.readyState === 0) video.load(); }
    update();
    const timer = window.setInterval(update, 250);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("loadedmetadata", onPause);
      video.removeEventListener("progress", onProgress);
      video.removeEventListener("canplay", onProgress);
      video.removeEventListener("timeupdate", update);
      video.removeEventListener("stalled", onStall);
      video.removeEventListener("error", onError);
    };
  }, [ref, url, request, cancelled]);
  return { ...status, cancel };
}
