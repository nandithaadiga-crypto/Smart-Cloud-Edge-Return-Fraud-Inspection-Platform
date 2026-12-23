'use client';

/**
 * BarcodeScanner.tsx
 * Camera + image-file barcode / QR scanner using html5-qrcode.
 * Uses native BarcodeDetector when available, handles StrictMode & Windows
 * exclusive camera access cleanly, and supports switching cameras or
 * scanning from an image file.
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import { X, Camera, CameraOff, Zap, AlertTriangle, Upload, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';

interface BarcodeScannerProps {
  onScan: (value: string) => void;
  onClose: () => void;
}

interface CameraDevice {
  id: string;
  label: string;
}

export default function BarcodeScanner({ onScan, onClose }: BarcodeScannerProps) {
  const scannerRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const hasScanned = useRef(false);
  const mountedRef = useRef(true);
  const onScanRef = useRef(onScan);
  const onCloseRef = useRef(onClose);

  onScanRef.current = onScan;
  onCloseRef.current = onClose;

  const [status, setStatus] = useState<'starting' | 'active' | 'error'>('starting');
  const [errorMsg, setErrorMsg] = useState('');
  const [lastScanned, setLastScanned] = useState('');
  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');

  const stopScanner = useCallback(async () => {
    const qr = scannerRef.current;
    scannerRef.current = null;
    if (!qr) return;
    try {
      const state = qr.getState?.();
      // 2 = SCANNING, 3 = PAUSED
      if (state === 2 || state === 3 || state === undefined) {
        await qr.stop();
      }
    } catch {
      // ignore stop errors when already stopped
    }
    try {
      qr.clear();
    } catch {
      // ignore clear errors
    }
  }, []);

  const finishScan = useCallback(async (decodedText: string) => {
    const cleaned = decodedText.trim();
    if (!cleaned || hasScanned.current) return;
    hasScanned.current = true;
    setLastScanned(cleaned);

    await stopScanner();
    if (mountedRef.current) {
      setTimeout(() => {
        onScanRef.current(cleaned);
      }, 350);
    }
  }, [stopScanner]);

  const startScanner = useCallback(async (preferredCameraId?: string) => {
    setStatus('starting');
    setErrorMsg('');
    hasScanned.current = false;

    await stopScanner();

    const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');
    if (!mountedRef.current) return;

    const formatsToSupport = [
      Html5QrcodeSupportedFormats.CODE_128,
      Html5QrcodeSupportedFormats.CODE_39,
      Html5QrcodeSupportedFormats.CODE_93,
      Html5QrcodeSupportedFormats.CODABAR,
      Html5QrcodeSupportedFormats.EAN_13,
      Html5QrcodeSupportedFormats.EAN_8,
      Html5QrcodeSupportedFormats.UPC_A,
      Html5QrcodeSupportedFormats.UPC_E,
      Html5QrcodeSupportedFormats.ITF,
      Html5QrcodeSupportedFormats.QR_CODE,
      Html5QrcodeSupportedFormats.DATA_MATRIX,
      Html5QrcodeSupportedFormats.AZTEC,
    ];

    let cameraTarget: string | { facingMode: string } = { facingMode: 'environment' };
    try {
      const devices = await Html5Qrcode.getCameras();
      if (!mountedRef.current) return;
      if (devices && devices.length > 0) {
        setCameras(devices.map((d, i) => ({ id: d.id, label: d.label || `Camera ${i + 1}` })));
        const chosen = preferredCameraId
          || devices.find((d) => /back|rear|environment/i.test(d.label))?.id
          || devices[0].id;
        setSelectedCameraId(chosen);
        cameraTarget = chosen;
      }
    } catch {
      // Fall back to facingMode constraint if getCameras fails before permission grant
    }

    const containerEl = document.getElementById('barcode-scanner-container');
    if (!containerEl || !mountedRef.current) return;

    const qr = new Html5Qrcode('barcode-scanner-container', {
      formatsToSupport,
      experimentalFeatures: {
        useBarCodeDetectorIfSupported: true,
      },
      verbose: false,
    });
    scannerRef.current = qr;

    const config = {
      fps: 20,
      qrbox: (viewfinderWidth: number, viewfinderHeight: number) => ({
        width: Math.max(220, Math.floor(viewfinderWidth * 0.88)),
        height: Math.max(120, Math.floor(viewfinderHeight * 0.55)),
      }),
      aspectRatio: 1.5,
      disableFlip: false,
    };

    try {
      await qr.start(
        cameraTarget,
        config,
        (decodedText: string) => {
          void finishScan(decodedText);
        },
        () => {
          // Normal per-frame miss
        }
      );
      if (mountedRef.current) {
        setStatus('active');
      } else {
        await stopScanner();
      }
    } catch (err: any) {
      // Retry once with user-facing camera if environment failed
      if (typeof cameraTarget !== 'string') {
        try {
          await qr.start(
            { facingMode: 'user' },
            config,
            (decodedText: string) => {
              void finishScan(decodedText);
            },
            () => {}
          );
          if (mountedRef.current) {
            setStatus('active');
            return;
          }
        } catch {
          // Fall through to error display
        }
      }
      if (mountedRef.current) {
        setStatus('error');
        setErrorMsg(
          err?.message?.includes('Permission') || err?.name === 'NotAllowedError'
            ? 'Camera permission denied. Allow camera access in your browser, or upload a barcode image below.'
            : err?.message || 'Could not start camera. Try another camera or upload a barcode image below.'
        );
      }
    }
  }, [finishScan, stopScanner]);

  useEffect(() => {
    mountedRef.current = true;
    void startScanner();
    return () => {
      mountedRef.current = false;
      void stopScanner();
    };
  }, [startScanner, stopScanner]);

  const handleCameraSwitch = (cameraId: string) => {
    setSelectedCameraId(cameraId);
    void startScanner(cameraId);
  };

  const handleFileScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg('');
    try {
      await stopScanner();
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');
      const fileScanner = new Html5Qrcode('barcode-file-scanner-temp', {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.CODE_93,
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.QR_CODE,
          Html5QrcodeSupportedFormats.DATA_MATRIX,
        ],
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        verbose: false,
      });
      const decodedText = await fileScanner.scanFile(file, false);
      fileScanner.clear();
      await finishScan(decodedText);
    } catch {
      setStatus('error');
      setErrorMsg('No barcode detected in that image. Try a clearer image or hold the barcode steady in front of the camera.');
    }
  };

  const handleClose = async () => {
    await stopScanner();
    onCloseRef.current();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div className="relative w-full max-w-md bg-[#0d1117] border border-white/[0.1] rounded-3xl overflow-hidden shadow-2xl">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2">
            <div className={cn(
              'w-2 h-2 rounded-full',
              status === 'active' ? 'bg-emerald-400 animate-pulse' :
              status === 'starting' ? 'bg-amber-400 animate-pulse' :
              'bg-red-400'
            )} />
            <span className="text-sm font-semibold text-white">
              {lastScanned ? 'Barcode Fetched!' :
               status === 'active' ? 'Scanner Active' :
               status === 'starting' ? 'Starting Camera…' :
               'Scanner Notice'}
            </span>
          </div>
          <button
            onClick={handleClose}
            className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.15] flex items-center justify-center transition"
          >
            <X size={15} className="text-slate-400" />
          </button>
        </div>

        {/* Camera selector when multiple cameras exist */}
        {cameras.length > 1 && (
          <div className="px-5 py-2 border-b border-white/[0.06] bg-white/[0.02] flex items-center gap-2">
            <Camera size={12} className="text-cyan-400 flex-shrink-0" />
            <select
              value={selectedCameraId}
              onChange={(e) => handleCameraSwitch(e.target.value)}
              className="flex-1 bg-[#0a0f1e] border border-white/[0.1] rounded-lg px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-cyan-500/50"
            >
              {cameras.map((cam) => (
                <option key={cam.id} value={cam.id}>{cam.label}</option>
              ))}
            </select>
          </div>
        )}

        {/* Scanner viewport */}
        <div className="relative bg-black" style={{ minHeight: 280 }}>
          <div id="barcode-scanner-container" className="w-full" />
          <div id="barcode-file-scanner-temp" className="hidden" />

          {/* Scan overlay corners */}
          {status === 'active' && !lastScanned && (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="relative w-72 h-44">
                <div className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-cyan-400 rounded-tl" />
                <div className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-cyan-400 rounded-tr" />
                <div className="absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 border-cyan-400 rounded-bl" />
                <div className="absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 border-cyan-400 rounded-br" />
                <div
                  className="absolute inset-x-0 h-0.5 bg-gradient-to-r from-transparent via-cyan-400 to-transparent"
                  style={{ animation: 'scanline 2s ease-in-out infinite' }}
                />
              </div>
            </div>
          )}

          {/* Starting state */}
          {status === 'starting' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/60">
              <Camera size={36} className="text-cyan-400 animate-pulse" />
              <p className="text-sm text-slate-400">Initializing camera…</p>
            </div>
          )}

          {/* Error state */}
          {status === 'error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/85 p-6">
              <CameraOff size={34} className="text-red-400" />
              <p className="text-xs text-red-300 text-center leading-relaxed">{errorMsg}</p>
              <button
                onClick={() => void startScanner(selectedCameraId || undefined)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-400 text-xs font-semibold hover:bg-cyan-500/30 transition"
              >
                <RefreshCw size={12} /> Retry Camera
              </button>
            </div>
          )}

          {/* Success flash */}
          {lastScanned && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-emerald-500/20 backdrop-blur-[2px] pointer-events-none">
              <Zap size={32} className="text-emerald-400" />
              <span className="px-3 py-1 rounded-full bg-black/70 border border-emerald-400/40 text-xs font-mono text-emerald-300">
                {lastScanned}
              </span>
            </div>
          )}
        </div>

        {/* Footer instructions & image upload fallback */}
        <div className="px-5 py-4 space-y-3">
          <div className="flex items-start gap-2 text-xs text-slate-400">
            <Zap size={12} className="text-cyan-500 mt-0.5 flex-shrink-0" />
            <span>Hold barcode steady 15–25 cm from camera. Works with Code-128, QR, EAN-13, UPC-A, and Code-39.</span>
          </div>

          {lastScanned && (
            <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center gap-2">
              <Zap size={12} className="text-emerald-400 flex-shrink-0" />
              <span className="text-xs text-emerald-300 font-mono truncate">Auto-filling: {lastScanned}</span>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileScan}
          />

          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="py-2.5 px-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-semibold hover:bg-cyan-500/20 transition flex items-center justify-center gap-1.5"
            >
              <Upload size={13} /> Scan Image File
            </button>
            <button
              onClick={handleClose}
              className="py-2.5 px-3 rounded-xl bg-white/[0.05] border border-white/[0.1] text-slate-400 text-xs font-medium hover:bg-white/[0.08] transition"
            >
              Cancel Scan
            </button>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-amber-500/70">
            <AlertTriangle size={11} className="flex-shrink-0" />
            <span>Open in Chrome/Edge on localhost:3004 for webcam permissions.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
