export function nextCascadingTimestamp(current: Date | string, requested: Date | string): Date {
  const currentMilliseconds = toMilliseconds(current);
  const requestedMilliseconds = toMilliseconds(requested);
  return new Date(Math.max(requestedMilliseconds, currentMilliseconds + 1));
}

function toMilliseconds(value: Date | string): number {
  return value instanceof Date
    ? value.getTime()
    : new Date(value).getTime();
}
