import type { InstructionSummary } from '~/composables/use-instructions';
import { describe, expect, it } from 'vitest';
import { filterSummaries } from '~/composables/use-instructions';

function summary(id: string, overrides: Partial<InstructionSummary> = {}): InstructionSummary {
  return {
    id,
    name: id,
    stepCount: 0,
    ...overrides,
  };
}

describe('filterSummaries', () => {
  it('returns all summaries when no filters are set', () => {
    const summaries = [
      summary('a', {
        name: 'Alpha',
        tags: ['cooking'],
      }),
      summary('b', { name: 'Beta', estimatedDuration: '10m' }),
    ];

    expect(filterSummaries(summaries, {})).toEqual(summaries);
  });

  it('filters by name case-insensitively', () => {
    const summaries = [
      summary('a', { name: 'Alphabet Soup' }),
      summary('b', { name: 'Bread' }),
    ];

    const result = filterSummaries(summaries, { query: 'alphabet' });

    expect(result.map(s => s.id)).toEqual(['a']);
  });

  it('trims whitespace around the query', () => {
    const summaries = [
      summary('a', { name: 'Alphabet Soup' }),
      summary('b', { name: 'Bread' }),
    ];

    expect(filterSummaries(summaries, { query: '  alphabet  ' }).map(s => s.id)).toEqual(['a']);
  });

  it('keeps every summary when the tag filter is empty', () => {
    const summaries = [
      summary('a', { name: 'Alpha' }),
      summary('b', {
        name: 'Beta',
        tags: ['cooking'],
      }),
    ];

    expect(filterSummaries(summaries, { tags: [] }).map(s => s.id)).toEqual(['a', 'b']);
  });

  it('filters by a single tag', () => {
    const summaries = [
      summary('a', {
        name: 'Alpha',
        tags: ['cooking', 'quick'],
      }),
      summary('b', {
        name: 'Beta',
        tags: ['quick'],
      }),
      summary('c', {
        name: 'Gamma',
        tags: ['baking'],
      }),
      summary('d', { name: 'Delta' }),
    ];

    const result = filterSummaries(summaries, {
      tags: ['quick'],
    });

    expect(result.map(s => s.id)).toEqual(['a', 'b']);
  });

  it('requires all selected tags for a match', () => {
    const summaries = [
      summary('a', {
        name: 'Alpha',
        tags: ['cooking', 'quick'],
      }),
      summary('b', {
        name: 'Beta',
        tags: ['quick'],
      }),
    ];

    const result = filterSummaries(summaries, {
      tags: ['cooking', 'quick'],
    });

    expect(result.map(s => s.id)).toEqual(['a']);
  });

  it('treats summaries without tags as not matching a tag filter', () => {
    const summaries = [
      summary('a', { name: 'Alpha' }),
      summary('b', {
        name: 'Beta',
        tags: ['quick'],
      }),
    ];

    expect(filterSummaries(summaries, {
      tags: ['quick'],
    }).map(s => s.id)).toEqual(['b']);
  });

  it('filters into the under15 range up to and including 15 minutes', () => {
    const summaries = [
      summary('a', { name: 'Alpha', estimatedDuration: '15m' }),
      summary('b', { name: 'Beta', estimatedDuration: '14m59s' }),
      summary('c', { name: 'Gamma', estimatedDuration: '16m' }),
    ];

    const result = filterSummaries(summaries, { durationRange: 'under15' });

    expect(result.map(s => s.id)).toEqual(['a', 'b']);
  });

  it('filters into the 15to30 range above 15 and up to 30 minutes', () => {
    const summaries = [
      summary('a', { name: 'Alpha', estimatedDuration: '15m' }),
      summary('b', { name: 'Beta', estimatedDuration: '30m' }),
      summary('c', { name: 'Gamma', estimatedDuration: '45m' }),
    ];

    const result = filterSummaries(summaries, { durationRange: '15to30' });

    expect(result.map(s => s.id)).toEqual(['b']);
  });

  it('filters into the 30to60 range above 30 and up to 60 minutes', () => {
    const summaries = [
      summary('a', { name: 'Alpha', estimatedDuration: '30m' }),
      summary('b', { name: 'Beta', estimatedDuration: '1h' }),
      summary('c', { name: 'Gamma', estimatedDuration: '45m' }),
    ];

    const result = filterSummaries(summaries, { durationRange: '30to60' });

    expect(result.map(s => s.id)).toEqual(['b', 'c']);
  });

  it('filters into the over60 range above 60 minutes', () => {
    const summaries = [
      summary('a', { name: 'Alpha', estimatedDuration: '1h' }),
      summary('b', { name: 'Beta', estimatedDuration: '2h30m' }),
      summary('c', { name: 'Gamma', estimatedDuration: '60m' }),
    ];

    const result = filterSummaries(summaries, { durationRange: 'over60' });

    expect(result.map(s => s.id)).toEqual(['b']);
  });

  it('excludes summaries without a duration when a range is selected', () => {
    const summaries = [
      summary('a', { name: 'Alpha', estimatedDuration: '10m' }),
      summary('b', { name: 'Beta' }),
    ];

    expect(filterSummaries(summaries, { durationRange: 'under15' }).map(s => s.id)).toEqual(['a']);
  });

  it('excludes summaries with an unparseable duration when a range is selected', () => {
    const summaries = [
      summary('a', { name: 'Alpha', estimatedDuration: 'forever' }),
    ];

    expect(filterSummaries(summaries, { durationRange: 'under15' })).toEqual([]);
  });

  it('combines the name, tag, and duration filters', () => {
    const summaries = [
      summary('a', {
        name: 'Quick Pasta',
        tags: ['cooking', 'quick'],
        estimatedDuration: '10m',
      }),
      summary('b', {
        name: 'Quick Pasta',
        tags: ['cooking', 'quick'],
        estimatedDuration: '1h',
      }),
      summary('c', {
        name: 'Quick Pasta',
        tags: ['quick'],
        estimatedDuration: '10m',
      }),
    ];

    const result = filterSummaries(summaries, {
      query: 'pasta',
      tags: ['cooking', 'quick'],
      durationRange: 'under15',
    });

    expect(result.map(s => s.id)).toEqual(['a']);
  });
});
