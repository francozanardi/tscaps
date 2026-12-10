import { describe, expect, it } from 'vitest';
import { Line, Segment, StructureTag, Tag, TagConditionParser, TimeFragment, Word } from '@tscaps/engine';
import { ApplyTimeRuleRegistry } from '@core/apply-time-rules/services/ApplyTimeRuleRegistry';
import type { ApplyTimeRule, ApplyTimeRuleContext } from '@core/apply-time-rules/domain/ApplyTimeRule';

const registry = new ApplyTimeRuleRegistry(new TagConditionParser());

function cooldown(minPlainBetween: number, fill?: { tag: string; belowFraction: number }): ApplyTimeRule {
  return registry.build({ type: 'cooldown', tagCondition: 'isolated-word', minPlainBetween, ...(fill ? { fill } : {}) } as { type: string });
}

/** A caption of one word, lifted or not, said for `seconds`, its word carrying `tags`. */
function caption(id: string, lifted: boolean, options: { seconds?: number; hidden?: boolean; tags?: string[] } = {}): Segment {
  const word = new Word({
    text: id,
    time: new TimeFragment(0, options.seconds ?? 0.5),
    structureTags: new Set(lifted ? [Tag.of(StructureTag.ISOLATED_WORD)] : []),
    semanticTags: new Set((options.tags ?? []).map((name) => Tag.of(name))),
  });
  return new Segment({ id, lines: [new Line({ words: [word] })], hidden: options.hidden ?? false });
}

function context(overrides: Partial<ApplyTimeRuleContext> = {}): ApplyTimeRuleContext {
  return { fixed: new Set(), tagged: new Map(), pass: 1, ...overrides };
}

function tagsOf(decision: ReadonlyMap<string, string>): Record<string, string> {
  return Object.fromEntries([...decision].sort(([a], [b]) => a.localeCompare(b)));
}

describe('CooldownApplyTimeRule', () => {
  it('rests the lifted captions too close to a kept one, and every caption that lifts nothing', () => {
    const decision = cooldown(1).decide([caption('a', true), caption('b', true), caption('c', false), caption('d', true)], context());
    expect(tagsOf(decision)).toEqual({ b: 'rest', c: 'rest' });
  });

  it('keeps the lifted word said longest when only one of two neighbours can stay', () => {
    const decision = cooldown(1).decide([caption('a', true, { seconds: 0.3 }), caption('b', true, { seconds: 0.9 })], context());
    expect(tagsOf(decision)).toEqual({ a: 'rest' });
  });

  it('never tags a caption the person shaped, and keeps its neighbours away from it', () => {
    const decision = cooldown(1).decide([caption('a', true), caption('b', true), caption('c', true)], context({ fixed: new Set(['b']) }));
    expect(tagsOf(decision)).toEqual({ a: 'rest', c: 'rest' });
  });

  it('skips hidden captions, neither counting nor tagging them', () => {
    const decision = cooldown(1).decide([caption('a', true), caption('hidden', false, { hidden: true }), caption('b', true)], context());
    expect(tagsOf(decision)).toEqual({ b: 'rest' });
  });

  describe('with a fill', () => {
    const filling = cooldown(1, { tag: 'loose', belowFraction: 0.3 });
    const plain = ['b', 'c', 'd', 'e', 'f', 'g'].map((id) => caption(id, false));

    it('gives the plain captions with room a second look where too few stand out', () => {
      const decision = filling.decide([caption('a', true), ...plain], context());
      expect(tagsOf(decision)).toEqual({ b: 'rest', c: 'loose', d: 'loose', e: 'loose', f: 'loose', g: 'loose' });
    });

    it('keeps a spaced set of those that stand out on the second look, and rests the others', () => {
      const secondLook = [
        caption('a', true),
        caption('b', false, { tags: ['rest'] }),
        caption('c', true, { tags: ['loose'] }),
        caption('d', true, { tags: ['loose'] }),
        caption('e', false, { tags: ['loose'] }),
        caption('f', true, { tags: ['loose'], seconds: 0.9 }),
        caption('g', false, { tags: ['loose'] }),
      ];
      const decision = filling.decide(secondLook, context({ pass: 2 }));
      expect(tagsOf(decision)).toEqual({ b: 'rest', c: 'loose', d: 'rest', e: 'rest', f: 'loose', g: 'rest' });
      expect(tagsOf(filling.decide(secondLook.map((entry) => entry), context({ pass: 3 })))).toEqual(tagsOf(decision));
    });

    it('gives nothing a second look where enough stand out', () => {
      const decision = filling.decide([caption('a', true), caption('b', false), caption('c', true)], context());
      expect(tagsOf(decision)).toEqual({ b: 'rest' });
    });
  });

  it('refuses a config without a tag condition, with a negative distance, or with a fill it cannot set', () => {
    expect(() => registry.build({ type: 'cooldown', minPlainBetween: 1 } as { type: string })).toThrow(/tagCondition/);
    expect(() => registry.build({ type: 'cooldown', tagCondition: 'isolated-word', minPlainBetween: -1 } as { type: string })).toThrow(/minPlainBetween/);
    expect(() => registry.build({ type: 'cooldown', tagCondition: 'isolated-word', minPlainBetween: 1, fill: { tag: 'rest', belowFraction: 0.2 } } as { type: string })).toThrow(/fill/);
    expect(() => registry.build({ type: 'cooldown', tagCondition: 'isolated-word', minPlainBetween: 1, fill: { tag: 'loose', belowFraction: 2 } } as { type: string })).toThrow(/belowFraction/);
    expect(() => registry.build({ type: 'nope' })).toThrow(/Unknown apply-time rule/);
  });
});
