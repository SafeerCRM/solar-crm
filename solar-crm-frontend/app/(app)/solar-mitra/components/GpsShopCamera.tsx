'use client';

import {
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  captureShopPhotoLocation,
  stampShopPhoto,
  type ShopPhotoLocation,
} from '@/lib/solar-mitra/gpsShopPhoto';

type Props = {
  onCapture: (
    file: File,
    location: ShopPhotoLocation,
  ) => Promise<void>;

  onClose: () => void;
};

export default function GpsShopCamera({
  onCapture,
  onClose,
}: Props) {
  const videoRef =
    useRef<HTMLVideoElement>(null);

  const streamRef =
    useRef<MediaStream | null>(null);

  const frameRef =
    useRef<HTMLCanvasElement | null>(null);

  const busyRef = useRef(false);

  const [ready, setReady] =
    useState(false);

  const [busy, setBusy] =
    useState(false);

  const [status, setStatus] =
    useState('Starting camera...');

  const [error, setError] =
    useState('');

  const [preview, setPreview] =
    useState('');

  const [cameraAttempt, setCameraAttempt] =
    useState(0);

  const stopCamera = () => {
    streamRef.current
      ?.getTracks()
      .forEach((track) => track.stop());

    streamRef.current = null;

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    let cancelled = false;

    const startCamera = async () => {
      setReady(false);
      setError('');
      setStatus('Starting camera...');

      try {
        if (
          !navigator.mediaDevices
            ?.getUserMedia
        ) {
          throw new Error(
            'Live camera is not supported in this browser or app.',
          );
        }

        const stream =
          await navigator.mediaDevices.getUserMedia({
            audio: false,

            video: {
              facingMode: {
                ideal: 'environment',
              },

              width: {
                ideal: 1600,
              },

              height: {
                ideal: 1200,
              },
            },
          });

        if (cancelled) {
          stream
            .getTracks()
            .forEach((track) => track.stop());

          return;
        }

        streamRef.current = stream;

        const video = videoRef.current;

        if (!video) {
          throw new Error(
            'Camera preview is unavailable.',
          );
        }

        video.srcObject = stream;

        await video.play();

        if (cancelled) return;

        setReady(true);

        setStatus(
          'Position the shop clearly inside the camera frame.',
        );
      } catch (err: any) {
        if (cancelled) return;

        stopCamera();

        setError(
          err?.name === 'NotAllowedError'
            ? 'Camera permission denied. Please allow camera access and retry.'
            : err?.message ||
                'Unable to open camera.',
        );

        setStatus('');
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [cameraAttempt]);

  const capturePhoto = async () => {
    if (busyRef.current || !ready) return;

    const video = videoRef.current;

    if (
      !video ||
      !video.videoWidth ||
      !video.videoHeight
    ) {
      setError(
        'Camera is not ready. Please retry.',
      );

      return;
    }

    busyRef.current = true;
    setBusy(true);
    setError('');

    try {
      const frame =
        document.createElement('canvas');

      const scale = Math.min(
        1,
        1600 /
          Math.max(
            video.videoWidth,
            video.videoHeight,
          ),
      );

      frame.width = Math.round(
        video.videoWidth * scale,
      );

      frame.height = Math.round(
        video.videoHeight * scale,
      );

      const context =
        frame.getContext('2d');

      if (!context) {
        throw new Error(
          'Unable to capture shop photo.',
        );
      }

      context.drawImage(
        video,
        0,
        0,
        frame.width,
        frame.height,
      );

      frameRef.current = frame;

      setPreview(
        frame.toDataURL(
          'image/jpeg',
          0.85,
        ),
      );

      stopCamera();
      setReady(false);

      setStatus(
        'Capturing GPS and fetching locality and address...',
      );

      const location =
        await captureShopPhotoLocation();

      setStatus(
        'Adding GPS details to shop photo...',
      );

      const stampedFile =
        await stampShopPhoto(
          frame,
          location,
        );

      setStatus(
        'Uploading GPS shop photo...',
      );

      await onCapture(
        stampedFile,
        location,
      );

      setStatus(
        'GPS shop photo captured successfully.',
      );

      onClose();
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          'Unable to capture GPS shop photo.',
      );

      setStatus(
        'Please retake the photo and try again.',
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const retakePhoto = () => {
    if (busyRef.current) return;

    stopCamera();

    frameRef.current = null;

    setPreview('');
    setError('');
    setReady(false);

    setCameraAttempt(
      (previous) => previous + 1,
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Capture GPS shop photo"
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 p-3"
    >
      <div className="max-h-[94dvh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-gray-200 p-4">
          <div>
            <h2 className="text-lg font-black text-gray-900">
              GPS Shop Photo
            </h2>

            <p className="mt-1 text-xs text-gray-500">
              Live photo with geographical
              address and GPS coordinates
            </p>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-lg bg-gray-100 px-3 py-2 text-sm font-bold text-gray-700 disabled:opacity-40"
          >
            Close
          </button>
        </div>

        <div className="space-y-4 p-4">
          <div className="relative overflow-hidden rounded-xl bg-black">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className={`max-h-[55dvh] min-h-48 w-full object-contain ${
                preview ? 'hidden' : 'block'
              }`}
            />

            {preview && (
              <img
                src={preview}
                alt="Captured shop photo"
                className="max-h-[55dvh] w-full object-contain"
              />
            )}

            {ready && !preview && (
              <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/60 px-3 py-1.5 text-xs font-bold text-white">
                <span className="h-2 w-2 rounded-full bg-red-500" />
                LIVE CAMERA
              </div>
            )}
          </div>

          {status && (
            <div
              aria-live="polite"
              className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm font-semibold text-blue-800"
            >
              {busy && (
                <span className="mr-2 inline-block h-4 w-4 animate-spin rounded-full border-2 border-blue-600 border-t-transparent align-middle" />
              )}

              {status}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700"
            >
              {error}
            </div>
          )}

          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
            <p className="text-xs font-bold text-gray-800">
              Automatically included in photo
            </p>

            <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-gray-600">
              <span>✓ Area and locality</span>
              <span>✓ GPS address</span>
              <span>✓ Latitude and longitude</span>
              <span>✓ Date and time</span>
              <span>✓ GPS accuracy</span>
              <span>✓ Aditya Solars stamp</span>
            </div>
          </div>

          {ready && !preview && (
            <button
              type="button"
              disabled={busy}
              onClick={capturePhoto}
              className="w-full rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-black text-white hover:bg-blue-700 disabled:opacity-50"
            >
              📷 Capture GPS Shop Photo
            </button>
          )}

          {!busy && (preview || error) && (
            <button
              type="button"
              onClick={retakePhoto}
              className="w-full rounded-xl border border-blue-300 bg-blue-50 px-4 py-3 text-sm font-bold text-blue-700"
            >
              {preview
                ? 'Retake Photo'
                : 'Retry Camera'}
            </button>
          )}

          <p className="text-center text-xs text-gray-500">
            Camera and location permissions
            are required. Gallery uploads
            are not permitted.
          </p>
        </div>
      </div>
    </div>
  );
}