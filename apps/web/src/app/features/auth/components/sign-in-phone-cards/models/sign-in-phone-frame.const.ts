import type { SignInDriftFrame } from '../../sign-in-drift/models/sign-in-drift-frame.interface';

/**
 * The strip on top of the phone and tablet sign-in as a reference frame (CSS pixels at a card
 * scale of 1): 360px, the narrowest phone, by 300px, the whole 320px band less its bottom padding,
 * so the cards fill it up to the top (they may hang over it). The seed was picked for a loose,
 * irregular fill with no rows; changing it reshuffles the scatter, the unit test checks it. A wider
 * band only spreads the cards further apart.
 */
export const SIGN_IN_PHONE_FRAME = {
  width: 360,
  height: 300,
  seeds: [11_014, 11_014],
} as const satisfies SignInDriftFrame;
