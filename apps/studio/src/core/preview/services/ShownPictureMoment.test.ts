import { describe, expect, it } from 'vitest';
import { ShownPictureMoment } from '@core/preview/services/ShownPictureMoment';

describe('ShownPictureMoment', () => {
  const moment = new ShownPictureMoment();

  it('is the frame shown while the playhead has run past it, short of the next', () => {
    // 30 fps, a shot starting at 12.345 s: the playhead is past the cut, the picture still the frame before it.
    expect(moment.momentAt(12.35, 12.3333)).toBe(12.3333);
  });

  it('is the frame shown while a late picture has not caught up yet', () => {
    expect(moment.momentAt(12.5, 12.3333)).toBe(12.3333);
  });

  it('is the frame shown when it is a little ahead of the playhead', () => {
    expect(moment.momentAt(0, 0.0333)).toBe(0.0333);
  });

  it('is the playhead where the frame shown is one a seek left behind', () => {
    expect(moment.momentAt(40, 12.3333)).toBe(40);
    expect(moment.momentAt(12.3333, 40)).toBe(12.3333);
  });

  it('is the playhead where no frame is known to be shown', () => {
    expect(moment.momentAt(12.35, null)).toBe(12.35);
    expect(moment.momentAt(12.35, Number.NaN)).toBe(12.35);
  });
});
