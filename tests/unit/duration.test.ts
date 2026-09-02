import { describe, expect, it } from 'vitest';
import { formatDuration, parseDuration } from '~/lib/instruction/duration';

describe('parseDuration', () => {
  it('parses minutes only', () => {
    expect(parseDuration('10m')).toBe(600);
  });

  it('parses hours and minutes', () => {
    expect(parseDuration('1h30m')).toBe(5400);
  });

  it('parses seconds only', () => {
    expect(parseDuration('45s')).toBe(45);
  });

  it('parses all components', () => {
    expect(parseDuration('2h15m30s')).toBe(8130);
  });

  it('parses hours only', () => {
    expect(parseDuration('3h')).toBe(10800);
  });

  it('parses zero duration', () => {
    expect(parseDuration('0s')).toBe(0);
  });

  it('parses zero minutes and seconds', () => {
    expect(parseDuration('0m')).toBe(0);
  });

  it('throws on empty string', () => {
    expect(() => parseDuration('')).toThrow('Invalid duration format');
  });

  it('throws on plain number string', () => {
    expect(() => parseDuration('600')).toThrow('Invalid duration format');
  });

  it('throws on text after duration', () => {
    expect(() => parseDuration('10min')).toThrow('Invalid duration format');
  });

  it('throws on mixed invalid format', () => {
    expect(() => parseDuration('1h30')).toThrow('Invalid duration format');
  });
});

describe('formatDuration', () => {
  it('formats minutes only', () => {
    expect(formatDuration(600)).toBe('10m');
  });

  it('formats hours and minutes', () => {
    expect(formatDuration(5400)).toBe('1h30m');
  });

  it('formats seconds only', () => {
    expect(formatDuration(45)).toBe('45s');
  });

  it('formats all components', () => {
    expect(formatDuration(8130)).toBe('2h15m30s');
  });

  it('formats hours only', () => {
    expect(formatDuration(10800)).toBe('3h');
  });

  it('formats zero', () => {
    expect(formatDuration(0)).toBe('0s');
  });

  it('formats negative as zero', () => {
    expect(formatDuration(-5)).toBe('0s');
  });

  it('formats 1 second', () => {
    expect(formatDuration(1)).toBe('1s');
  });

  it('formats 1 minute', () => {
    expect(formatDuration(60)).toBe('1m');
  });

  it('formats 1 hour', () => {
    expect(formatDuration(3600)).toBe('1h');
  });
});

describe('round-trip', () => {
  it('round-trips 10m', () => {
    expect(formatDuration(parseDuration('10m'))).toBe('10m');
  });

  it('round-trips 1h30m', () => {
    expect(formatDuration(parseDuration('1h30m'))).toBe('1h30m');
  });

  it('round-trips 45s', () => {
    expect(formatDuration(parseDuration('45s'))).toBe('45s');
  });

  it('round-trips 2h15m30s', () => {
    expect(formatDuration(parseDuration('2h15m30s'))).toBe('2h15m30s');
  });

  it('round-trips 0s', () => {
    expect(formatDuration(parseDuration('0s'))).toBe('0s');
  });
});
