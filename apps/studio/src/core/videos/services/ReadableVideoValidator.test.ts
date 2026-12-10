import { describe, expect, it } from 'vitest';
import type { VideoCandidate } from '@core/videos/domain/VideoCandidate';
import { ReadableVideoValidator } from '@core/videos/services/ReadableVideoValidator';

const validator = new ReadableVideoValidator();

function unmeasured(overrides: Partial<VideoCandidate>): VideoCandidate {
  return { durationSeconds: 0, isSourceReadable: true, sizeBytes: 1_000_000, ...overrides };
}

describe('ReadableVideoValidator', () => {
  it('accepts a video whose length was measured', async () => {
    const result = await validator.validate(unmeasured({ durationSeconds: 12 }));
    expect(result).toEqual({ state: 'accepted' });
  });

  it('calls a 0-byte file empty, even though reading it succeeds', async () => {
    const result = await validator.validate(unmeasured({ sizeBytes: 0, isSourceReadable: true }));
    expect(result).toEqual({ state: 'rejected', details: { type: 'unreadable', reason: 'source-empty' } });
  });

  it('tells a file the device would not hand over from one it could not understand', async () => {
    const unreachable = await validator.validate(unmeasured({ isSourceReadable: false }));
    const ununderstood = await validator.validate(unmeasured({ isSourceReadable: true }));
    expect(unreachable).toEqual({ state: 'rejected', details: { type: 'unreadable', reason: 'source-unreadable' } });
    expect(ununderstood).toEqual({ state: 'rejected', details: { type: 'unreadable', reason: 'container-unreadable' } });
  });
});
