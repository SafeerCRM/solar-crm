export function parseMeetingWhatsappTimestamp(
  value: unknown,
): Date | null {
  if (
    typeof value !== 'string' &&
    typeof value !== 'number'
  ) {
    return null;
  }

  const raw = String(value).trim();

  if (!/^\d{1,12}$/.test(raw)) {
    return null;
  }

  const seconds = Number(raw);

  if (
    !Number.isSafeInteger(seconds) ||
    seconds <= 0
  ) {
    return null;
  }

  const timestamp = new Date(
    seconds * 1000,
  );

  if (
    !Number.isFinite(
      timestamp.getTime(),
    ) ||
    timestamp.getTime() > Date.now()
  ) {
    return null;
  }

  return timestamp;
}