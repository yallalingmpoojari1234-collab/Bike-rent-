import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Camera, RefreshCw, RotateCcw, Upload, X, Check } from 'lucide-react';
import {
  captureVideoFrameToDataUrl,
  compressImageFileToDataUrl,
} from '../lib/mediaStore';

interface CameraCaptureFieldProps {
  label: string;
  helperText: string;
  guideType: 'card' | 'selfie';
  value?: string;
  onChange: (dataUrl: string | undefined) => void;
  defaultFacingMode?: 'user' | 'environment';
  allowTimer?: boolean;
}

export function CameraCaptureField({
  label,
  helperText,
  guideType,
  value,
  onChange,
  defaultFacingMode = 'environment',
  allowTimer = false,
}: CameraCaptureFieldProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>(defaultFacingMode);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    return () => {
      stopStream();
    };
  }, []);

  const startCamera = async (requestedFacing: 'user' | 'environment' = facingMode) => {
    setCameraError(null);
    setIsStarting(true);
    stopStream();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera access is unavailable in this browser. Please upload a photo instead.');
      setIsStarting(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: requestedFacing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setFacingMode(requestedFacing);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {
            // Autoplay fallback ignored safely
          });
        }
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('permission')) {
        setCameraError('Camera permission was blocked. Allow camera access or upload a photo from your device.');
      } else {
        setCameraError('Could not connect to a camera on this device. Use Upload Photo to continue.');
      }
      setCameraOpen(false);
    } finally {
      setIsStarting(false);
    }
  };

  const performCapture = () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) {
      setCameraError('Camera frame is still warming up. Please try again in a moment.');
      return;
    }
    try {
      const mirror = facingMode === 'user' && guideType === 'selfie';
      const dataUrl = captureVideoFrameToDataUrl(video, mirror);
      onChange(dataUrl);
      stopStream();
      setCameraOpen(false);
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Unable to capture photo.');
    }
  };

  const handleCaptureClick = (withTimer: boolean) => {
    if (!withTimer) {
      performCapture();
      return;
    }
    setCountdown(3);
  };

  useEffect(() => {
    if (countdown === null) return;
    if (countdown === 0) {
      setCountdown(null);
      performCapture();
      return;
    }
    const timer = window.setTimeout(() => {
      setCountdown((prev) => (prev === null ? null : prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdown]);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setCameraError(null);
    if (!file.type.startsWith('image/')) {
      setCameraError('Please select a valid image file (JPG, PNG, or WebP).');
      return;
    }
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      onChange(dataUrl);
      stopStream();
      setCameraOpen(false);
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      event.target.value = '';
    }
  };

  const closeCamera = () => {
    setCountdown(null);
    stopStream();
    setCameraOpen(false);
  };

  const switchCamera = () => {
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    void startCamera(nextFacing);
  };

  return (
    <div className="border border-[#E4E7EC] rounded-lg bg-white p-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[#111827]">{label}</p>
          <p className="mt-0.5 text-xs text-[#667085]">{helperText}</p>
        </div>
        {value ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#15803D] whitespace-nowrap shrink-0">
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            Captured
          </span>
        ) : (
          <span className="text-xs text-[#667085] whitespace-nowrap shrink-0">Required</span>
        )}
      </div>

      {value && !cameraOpen ? (
        <div className="mt-3">
          <div
            className={`relative overflow-hidden rounded-md border border-[#E4E7EC] bg-[#EFF2F6] ${
              guideType === 'selfie' ? 'aspect-[4/3] max-w-xs mx-auto' : 'aspect-[16/10]'
            }`}
          >
            <img
              src={value}
              alt={`${label} preview`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void startCamera(facingMode)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#111827] bg-white border border-[#E4E7EC] hover:bg-[#F7F8FA] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Retake with Camera
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#111827] bg-white border border-[#E4E7EC] hover:bg-[#F7F8FA] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Replace Photo
            </button>
            <button
              type="button"
              onClick={() => onChange(undefined)}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Remove
            </button>
          </div>
        </div>
      ) : cameraOpen ? (
        <div className="mt-3">
          <div
            className={`relative overflow-hidden rounded-md bg-[#0F172A] ${
              guideType === 'selfie' ? 'aspect-[4/3]' : 'aspect-[16/10]'
            }`}
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${
                facingMode === 'user' && guideType === 'selfie' ? 'scale-x-[-1]' : ''
              }`}
            />
            {guideType === 'card' ? (
              <div className="pointer-events-none absolute inset-4 sm:inset-6 border-2 border-dashed border-white/80 rounded-lg flex items-end justify-center pb-2">
                <span className="text-[11px] font-medium text-white bg-black/55 px-2.5 py-1 rounded">
                  Fit all four corners inside frame
                </span>
              </div>
            ) : (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="w-40 h-52 sm:w-44 sm:h-56 border-2 border-dashed border-white/85 rounded-full shadow-[0_0_0_9999px_rgba(15,23,42,0.35)]" />
              </div>
            )}
            {countdown !== null && (
              <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                <span className="text-6xl font-bold font-mono text-white tabular-nums">
                  {countdown}
                </span>
              </div>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCaptureClick(false)}
                disabled={countdown !== null}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                Take Photo
              </button>
              {allowTimer && (
                <button
                  type="button"
                  onClick={() => handleCaptureClick(true)}
                  disabled={countdown !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#111827] bg-white border border-[#E4E7EC] hover:bg-[#F7F8FA] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  3s Timer
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={switchCamera}
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-[#4B5563] hover:text-[#111827] hover:bg-[#F7F8FA] rounded-md transition-colors whitespace-nowrap shrink-0"
                aria-label="Switch camera"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Flip
              </button>
              <button
                type="button"
                onClick={closeCamera}
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-[#4B5563] hover:text-[#111827] hover:bg-[#F7F8FA] rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={() => void startCamera(defaultFacingMode)}
            disabled={isStarting}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Camera className="w-4 h-4" aria-hidden="true" />
            {isStarting ? 'Opening Camera…' : 'Open Camera'}
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-[#111827] bg-white border border-[#E4E7EC] hover:bg-[#F7F8FA] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            Upload Photo
          </button>
        </div>
      )}

      {cameraError && (
        <p className="mt-2.5 text-xs text-[#B91C1C]" role="alert">
          {cameraError}
        </p>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture={guideType === 'selfie' ? 'user' : 'environment'}
        onChange={handleFileChange}
        className="hidden"
        aria-label={`Upload ${label}`}
      />
    </div>
  );
}
