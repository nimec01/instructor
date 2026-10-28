export const DURATION_PATTERN = /^(\d+h)?(\d+m)?(\d+s)?$/;

export function parseDuration(input: string): number {
  if (input.length === 0) {
    throw new Error(
      `Invalid duration format: "${input}". Expected format like "10m", "1h30m", or "45s".`,
    );
  }

  const match = DURATION_PATTERN.exec(input);

  if (!match) {
    throw new Error(
      `Invalid duration format: "${input}". Expected format like "10m", "1h30m", or "45s".`,
    );
  }

  const hours = match[1]
    ? Number.parseInt(match[1], 10)
    : 0;
  const minutes = match[2]
    ? Number.parseInt(match[2], 10)
    : 0;
  const seconds = match[3]
    ? Number.parseInt(match[3], 10)
    : 0;

  return hours * 3600 + minutes * 60 + seconds;
}

export function formatDuration(totalSeconds: number): string {
  if (totalSeconds <= 0) {
    return '0s';
  }

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  let result = '';
  if (hours > 0)
    result += `${hours}h`;
  if (minutes > 0)
    result += `${minutes}m`;
  if (seconds > 0)
    result += `${seconds}s`;

  return result;
}
