import { SIGN_IN_DRIFT_CARDS } from './models/sign-in-drift-cards.const';
import { signInPreviewImage } from './sign-in-preview-image';

describe('signInPreviewImage', () => {
  it('points at the WebP drawing of the card under /media/sign-in/', () => {
    expect(signInPreviewImage('kyoto')).toBe('/media/sign-in/kyoto.webp');
  });

  it('gives every sign-in card its own picture', () => {
    const images = SIGN_IN_DRIFT_CARDS.map((card) => signInPreviewImage(card.id));
    expect(new Set(images).size).toBe(SIGN_IN_DRIFT_CARDS.length);
  });
});
