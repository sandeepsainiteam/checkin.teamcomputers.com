'use client';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';

type Detector = { detect: (s: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/**
 * Live camera QR scanner. Uses the phone's built-in BarcodeDetector where available
 * (Android Chrome) and falls back to jsQR (iPhone Safari). Calls onCode once per code,
 * ignoring repeats of the same code for a few seconds.
 */
export function CameraScanner({ onCode, paused }: { onCode: (code: string) => void; paused?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState('');
  const [torch, setTorch] = useState<MediaStreamTrack | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const last = useRef({ code: '', at: 0 });
  const cb = useRef(onCode);
  cb.current = onCode;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    let stream: MediaStream | null = null, raf = 0, stop = false;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    const W = window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector };
    const detector = W.BarcodeDetector ? new W.BarcodeDetector({ formats: ['qr_code'] }) : null;
    let lastScan = 0;

    const hit = (code: string) => {
      const now = Date.now();
      if (code === last.current.code && now - last.current.at < 4000) return;
      last.current = { code, at: now };
      navigator.vibrate?.(80);
      cb.current(code);
    };

    const tick = async () => {
      if (stop) return;
      const v = video.current;
      if (v && v.readyState >= 2 && !pausedRef.current && Date.now() - lastScan > 180) {
        lastScan = Date.now();
        try {
          if (detector) {
            const r = await detector.detect(v);
            if (r[0]?.rawValue) hit(r[0].rawValue);
          } else {
            const s = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
            canvas.width = v.videoWidth * s; canvas.height = v.videoHeight * s;
            ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
            const r = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' });
            if (r?.data) hit(r.data);
          }
        } catch { /* keep scanning */ }
      }
      raf = requestAnimationFrame(tick);
    };

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (stop) return stream.getTracks().forEach((t) => t.stop());
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        const track = stream.getVideoTracks()[0];
        const caps = (track.getCapabilities?.() || {}) as { torch?: boolean };
        if (caps.torch) setTorch(track);
        raf = requestAnimationFrame(tick);
      } catch (e) {
        setErr((e as Error).name === 'NotAllowedError'
          ? 'Camera permission was refused. Allow camera access for this app in your phone’s settings, then reopen this screen.'
          : 'No camera is available on this device. Use the USB scanner or delegate lookup instead.');
      }
    })();

    return () => { stop = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  const toggleTorch = async () => {
    if (!torch) return;
    await torch.applyConstraints({ advanced: [{ torch: !torchOn } as MediaTrackConstraintSet] });
    setTorchOn(!torchOn);
  };

  if (err) return <div className="scan-err">{err}</div>;
  return (
    <div className="cam">
      <video ref={video} playsInline muted />
      <div className="cam-frame" aria-hidden="true"><i /><i /><i /><i /></div>
      {torch && <button className="ghost sm cam-torch" onClick={toggleTorch}>{torchOn ? 'Light off' : 'Light on'}</button>}
    </div>
  );
}

/**
 * USB scanners act as keyboards: they type the code and press Enter.
 * This field keeps focus so every scan lands, even after a click elsewhere (kiosk mode).
 */
export function UsbScanner({ onCode, keepFocus }: { onCode: (code: string) => void; keepFocus?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current?.focus();
    if (!keepFocus) return;
    const t = setInterval(() => {
      if (document.activeElement !== ref.current && !document.querySelector('dialog[open]')) ref.current?.focus();
    }, 800);
    return () => clearInterval(t);
  }, [keepFocus]);
  return (
    <input
      ref={ref}
      className="usb"
      autoComplete="off"
      inputMode="none"
      placeholder="Waiting for scan…"
      aria-label="Scanner input"
      {...scanKeys(onCode)}
    />
  );
}

/**
 * Some USB scanners press Enter in the middle of a code (e.g. "TC/dn3V/" Enter "yz44z2"). Treat Enter as
 * "maybe done": the code is sent only after 300 ms without more typing, so split codes are joined back up.
 * Scanners type far faster than that; for a person typing, the wait is not noticeable.
 */
export function scanKeys(onCode: (code: string) => void) {
  let t: ReturnType<typeof setTimeout> | null = null;
  const arm = (el: HTMLInputElement) => {
    if (t) clearTimeout(t);
    t = setTimeout(() => { t = null; const v = el.value.trim(); el.value = ''; el.dispatchEvent(new Event('scan-sent')); if (v) onCode(v); }, 300);
  };
  return {
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') { e.preventDefault(); arm(e.currentTarget); } },
    onInput: (e: React.FormEvent<HTMLInputElement>) => { if (t) arm(e.currentTarget); },
  };
}
