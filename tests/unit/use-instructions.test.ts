import { describe, expect, it } from 'vitest';
import { buildSummaries } from '~/composables/use-instructions';

function record(id: string, yaml: string): { id: string; yaml: string } {
  return { id, yaml };
}

describe('buildSummaries', () => {
  it('parses instruction records into summaries', () => {
    const records = [
      record('a', 'id: a\nname: Alpha\nsteps:\n  - id: s1\n    text: Do something'),
      record('b', 'id: b\nname: Beta\ntype: recipe\ntags:\n  - cooking\ningredients:\n  - Flour\nsteps:\n  - id: s1\n    text: Step one\n  - id: s2\n    text: Step two\nestimated_duration: 10m'),
    ];

    const summaries = buildSummaries(records);

    expect(summaries).toHaveLength(2);
    expect(summaries[0]).toEqual({
      id: 'a',
      name: 'Alpha',
      type: undefined,
      tags: undefined,
      stepCount: 1,
      estimatedDuration: undefined,
    });
    expect(summaries[1]).toEqual({
      id: 'b',
      name: 'Beta',
      type: 'recipe',
      tags: ['cooking'],
      stepCount: 2,
      estimatedDuration: '10m',
    });
  });

  it('returns an empty array for an empty input', () => {
    expect(buildSummaries([])).toEqual([]);
  });

  it('skips records with invalid YAML', () => {
    const records = [
      record('bad', 'not: valid: yaml: ['),
      record('good', 'id: good\nname: Good\nsteps:\n  - id: s1\n    text: ok'),
    ];

    const summaries = buildSummaries(records);

    expect(summaries).toHaveLength(1);
    const first = summaries[0];
    expect(first).toBeDefined();
    expect(first!.id).toBe('good');
  });

  it('preserves the original record id', () => {
    const records = [record('my-id', 'id: my-id\nname: My Instruction\nsteps:\n  - id: s1\n    text: First')];

    const summaries = buildSummaries(records);

    const first = summaries[0];
    expect(first).toBeDefined();
    expect(first!.id).toBe('my-id');
  });
});
