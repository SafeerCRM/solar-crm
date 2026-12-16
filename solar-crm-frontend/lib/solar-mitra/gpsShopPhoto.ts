export type ShopPhotoLocation = {
  latitude: number;
  longitude: number;
  accuracy: number;
  address: string;
  locality: string;
  capturedAt: string;
};

export async function captureShopPhotoLocation(): Promise<ShopPhotoLocation> {
  if (!navigator.geolocation) {
    throw new Error(
      'GPS location is not supported on this device.',
    );
  }

  const position =
    await new Promise<GeolocationPosition>(
      (resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          resolve,
          () =>
            reject(
              new Error(
                'Unable to capture GPS. Please enable location and allow permission.',
              ),
            ),
          {
            enableHighAccuracy: true,
            timeout: 20000,
            maximumAge: 0,
          },
        );
      },
    );

  const {
    latitude,
    longitude,
    accuracy,
  } = position.coords;

  if (
  !Number.isFinite(latitude) ||
  !Number.isFinite(longitude) ||
  !Number.isFinite(accuracy) ||
  Math.abs(latitude) > 90 ||
  Math.abs(longitude) > 180 ||
  accuracy < 0
) {
  throw new Error(
    'Invalid GPS location received. Please try again.',
  );
}

if (accuracy > 100) {
  throw new Error(
    `GPS accuracy is currently ${Math.round(accuracy)} metres. Please move to an open area, enable precise location and try again.`,
  );
}

  const capturedAt = new Date(
    position.timestamp,
  ).toISOString();

    const { address, locality } =
    await reverseGeocodeShopLocation(
      latitude,
      longitude,
    );

  return {
    latitude,
    longitude,
    accuracy,
    address,
    locality,
    capturedAt,
  };
}

export async function reverseGeocodeShopLocation(
  latitude: number,
  longitude: number,
): Promise<{
  address: string;
  locality: string;
}> {
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180 ||
    (latitude === 0 && longitude === 0)
  ) {
    throw new Error(
      'Valid GPS coordinates are required.',
    );
  }

  const params = new URLSearchParams({
    format: 'jsonv2',
    lat: String(latitude),
    lon: String(longitude),
    addressdetails: '1',
    zoom: '18',
    'accept-language': 'en',
  });

  const controller = new AbortController();

  const timeout = window.setTimeout(
    () => controller.abort(),
    15000,
  );

  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?${params.toString()}`,
      {
        signal: controller.signal,
      },
    );

    if (!response.ok) {
      throw new Error(
        'Unable to fetch GPS address. Please try again.',
      );
    }

    const data = await response.json();

    const details = data.address || {};

    const address = String(
      data.display_name || '',
    ).trim();

    const locality = Array.from(
      new Set(
        [
          details.neighbourhood,
          details.quarter,
          details.suburb,
          details.residential,
          details.hamlet,
          details.locality,
          details.city_district,
          details.village,
          details.town,
          details.municipality,
          details.city,
        ]
          .map((value) =>
            String(value || '').trim(),
          )
          .filter(Boolean),
      ),
    ).join(', ');

    if (!address) {
      throw new Error(
        'The geographical address could not be found for these GPS coordinates.',
      );
    }

    return {
      address,
      locality,
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function stampShopPhoto(
  source: HTMLCanvasElement,
  location: ShopPhotoLocation,
): Promise<File> {
  if (!source.width || !source.height) {
    throw new Error(
      'Camera is not ready. Please try again.',
    );
  }

  const scale = Math.min(
    1,
    1600 /
      Math.max(
        source.width,
        source.height,
      ),
  );

  const width = Math.round(
    source.width * scale,
  );

  const photoHeight = Math.round(
    source.height * scale,
  );

  const canvas =
    document.createElement('canvas');

  canvas.width = width;

  const ctx = canvas.getContext('2d');

  if (!ctx) {
    throw new Error(
      'Unable to process shop photo.',
    );
  }

  const padding = Math.max(
    12,
    Math.round(width * 0.025),
  );

  const fontSize = Math.max(
    14,
    Math.round(width * 0.028),
  );

  const lineHeight = Math.ceil(
    fontSize * 1.45,
  );

  const font = `${fontSize}px Arial, sans-serif`;

  ctx.font = font;

  const wrapText = (value: string) => {
    const lines: string[] = [];
    let line = '';

    for (const word of value.split(/\s+/)) {
      const next = line
        ? `${line} ${word}`
        : word;

      if (
        line &&
        ctx.measureText(next).width >
          width - padding * 2
      ) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }

    if (line) lines.push(line);

    return lines;
  };

  const dateTime = new Date(
    location.capturedAt,
  ).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  const lines = [
    'ADITYA SOLARS | GPS SHOP PHOTO',

    ...(location.locality
      ? wrapText(
          `Locality: ${location.locality}`,
        )
      : []),

    ...wrapText(
      `Address: ${location.address}`,
    ),

    ...wrapText(
      `GPS: ${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}`,
    ),

    ...wrapText(
      `GPS Accuracy: ${Math.round(location.accuracy)} metres`,
    ),

    ...wrapText(
      `GPS Captured: ${dateTime} IST`,
    ),

    ...wrapText(
      'Address data: © OpenStreetMap contributors',
    ),
  ];

  const stampHeight =
    padding * 2 +
    lines.length * lineHeight;

  canvas.height =
    photoHeight + stampHeight;

  ctx.drawImage(
    source,
    0,
    0,
    width,
    photoHeight,
  );

  ctx.fillStyle = '#111827';

  ctx.fillRect(
    0,
    photoHeight,
    width,
    stampHeight,
  );

  ctx.font = font;
  ctx.textBaseline = 'top';

  lines.forEach((line, index) => {
    ctx.fillStyle =
      index === 0
        ? '#facc15'
        : '#ffffff';

    ctx.fillText(
      line,
      padding,
      photoHeight +
        padding +
        index * lineHeight,
    );
  });

  const blob = await new Promise<Blob>(
    (resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (!result) {
            reject(
              new Error(
                'Unable to generate GPS shop photo.',
              ),
            );

            return;
          }

          resolve(result);
        },
        'image/jpeg',
        0.85,
      );
    },
  );

  return new File(
    [blob],
    `gps-shop-photo-${Date.now()}.jpg`,
    {
      type: 'image/jpeg',
      lastModified: Date.now(),
    },
  );
}