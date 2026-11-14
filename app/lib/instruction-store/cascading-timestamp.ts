export function nextCascadingTimestamp(current: Date | string, requested: Date | string): Date {
  const currentMilliseconds = toMilliseconds(current);
  const requestedMilliseconds = toMilliseconds(requested);
  return new Date(Math.max(requestedMilliseconds, currentMilliseconds + 1));
}

export function nextCascadingTimestampAfterReferences(
  current: Date | string,
  referenceTimestamps: readonly number[],
): Date {
  if (referenceTimestamps.length === 0)
    throw new Error('At least one referenced instruction timestamp is required');

  const latestReferenceTimestamp = referenceTimestamps.reduce(
    (latest, timestamp) => Math.max(latest, timestamp),
    Number.NEGATIVE_INFINITY,
  );
  return nextCascadingTimestamp(current, new Date(latestReferenceTimestamp));
}

export function latestCascadingTimestamp(
  current: Date | string,
  referenceTimestamps: readonly (Date | string)[],
): Date {
  const latestTimestamp = referenceTimestamps.reduce(
    (latest, timestamp) => Math.max(latest, toMilliseconds(timestamp)),
    toMilliseconds(current),
  );
  return new Date(latestTimestamp);
}

function toMilliseconds(value: Date | string): number {
  return value instanceof Date
    ? value.getTime()
    : new Date(value).getTime();
}
