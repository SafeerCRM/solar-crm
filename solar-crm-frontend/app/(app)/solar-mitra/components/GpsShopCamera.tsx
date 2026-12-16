'use client';

import {
  useRef,
  useState,
  type ChangeEvent,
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
  const cameraInputRef =
    useRef<HTMLInputElement>(null);

  const busyRef = useRef(false);

  const [busy, setBusy] =
    useState(false);

  const [status, setStatus] =
    useState('');

  const [error, setError] =
    useState('');

  const [preview, setPreview] =
    useState('');

  const openCamera = () => {
    if (busyRef.current) return;

    setError('');
    setStatus('');

    const input =
      cameraInputRef.current;

    if (!input) {
      setError(
        'Camera input is unavailable. Please reopen and retry.',
      );

      return;
    }

    input.value = '';
    input.click();
  };

  const createPhotoFrame = async (
    file: File,
  ): Promise<HTMLCanvasElement> => {
    const imageUrl =
      URL.createObjectURL(file);

    try {
      const image =
        await new Promise<HTMLImageElement>(
          (resolve, reject) => {
            const img = new Image();

            img.onload = () =>
              resolve(img);

            img.onerror = () =>
              reject(
                new Error(
                  'Unable to read the captured photograph. Please retake it.',
                ),
              );

            img.src = imageUrl;
          },
        );

      if (
        !image.naturalWidth ||
        !image.naturalHeight
      ) {
        throw new Error(
          'Invalid shop photograph.',
        );
      }

      const scale = Math.min(
        1,
        1600 /
          Math.max(
            image.naturalWidth,
            image.naturalHeight,
          ),
      );

      const frame =
        document.createElement('canvas');

      frame.width = Math.max(
        1,
        Math.round(
          image.naturalWidth * scale,
        ),
      );

      frame.height = Math.max(
        1,
        Math.round(
          image.naturalHeight * scale,
        ),
      );

      const context =
        frame.getContext('2d');

      if (!context) {
        throw new Error(
          'Unable to process shop photograph.',
        );
      }

      context.fillStyle = '#ffffff';

      context.fillRect(
        0,
        0,
        frame.width,
        frame.height,
      );

      context.drawImage(
        image,
        0,
        0,
        frame.width,
        frame.height,
      );

      return frame;
    } finally {
      URL.revokeObjectURL(imageUrl);
    }
  };

  const handlePhotoChange = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file =
      event.target.files?.[0] || null;

    event.target.value = '';

    if (!file || busyRef.current) {
      return;
    }

    if (
      file.type &&
      !file.type.startsWith('image/')
    ) {
      setError(
        'Please capture a valid shop photograph.',
      );

      return;
    }

    busyRef.current = true;

    setBusy(true);
    setError('');
    setPreview('');

    let completed = false;

    try {
      setStatus(
        'Processing captured shop photo...',
      );

      const frame =
        await createPhotoFrame(file);

      setPreview(
        frame.toDataURL(
          'image/jpeg',
          0.85,
        ),
      );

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

      completed = true;
    } catch (err: any) {
      const message =
        err?.response?.data?.message ||
        err?.message ||
        'Unable to capture GPS shop photo.';

      setError(
        Array.isArray(message)
          ? message.join(', ')
          : String(message),
      );

      setStatus(
        'Please retake the photo and try again.',
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }

    if (completed) {
      onClose();
    }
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
              Capture the shop photograph with
              its current geographical location.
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
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            disabled={busy}
            onChange={handlePhotoChange}
          />

          {preview ? (
            <div className="overflow-hidden rounded-xl bg-black">
              <img
                src={preview}
                alt="Captured shop photo"
                className="max-h-[50dvh] w-full object-contain"
              />
            </div>
          ) : (
            <div className="flex min-h-44 flex-col items-center justify-center rounded-xl border-2 border-dashed border-blue-200 bg-blue-50 p-5 text-center">
              <span className="text-4xl">
                📷
              </span>

              <p className="mt-3 text-sm font-black text-blue-900">
                Capture Shop Photograph
              </p>

              <p className="mt-1 text-xs text-blue-700">
                Stand at the shop location and
                capture a clear photograph using
                the rear camera.
              </p>
            </div>
          )}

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
              <span>✓ Available area and locality</span>
              <span>✓ GPS address</span>
              <span>✓ Latitude and longitude</span>
              <span>✓ GPS date and time</span>
              <span>✓ GPS accuracy</span>
              <span>✓ Aditya Solars stamp</span>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={openCamera}
            className="w-full rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-black text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy
              ? 'Processing GPS Shop Photo...'
              : preview || error
                ? '📷 Retake Shop Photo'
                : '📷 Open Camera'}
          </button>

          <p className="text-center text-xs text-gray-500">
            Please capture a fresh photograph
            while physically present at the shop.
            Location access is required to generate
            the GPS photo.
          </p>
        </div>
      </div>
    </div>
  );
}