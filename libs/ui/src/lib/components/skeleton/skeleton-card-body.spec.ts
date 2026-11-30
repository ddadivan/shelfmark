import { describe, expect, it } from 'vitest';
import { compileScss } from '../../../testing/scss';

describe('SkeletonComponent --ui-skeleton-card-body-height', () => {
  const css = compileScss('lib/components/skeleton/skeleton.component.scss');
  const body = /\.ui-skeleton__card-body\s*{([^}]*)}/.exec(css)?.[1] ?? '';

  it('fixes the card body when set and leaves it to its rows otherwise', () => {
    expect(body).toContain('block-size: var(--ui-skeleton-card-body-height, auto)');
  });

  it('clips the rows to a fixed body (nothing to clip while the height is auto)', () => {
    expect(body).toContain('overflow: hidden');
  });

  it('keeps the card body the density-padded column of the shared card geometry', () => {
    expect(body).toContain('flex-direction: column');
    expect(body).toContain('var(--density-card-padding)');
  });
});
