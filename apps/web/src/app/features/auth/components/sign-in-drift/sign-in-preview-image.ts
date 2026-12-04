import { SIGN_IN_PREVIEW_DIR } from './models/sign-in-preview-dir.const';

/** The preview picture of a sign-in card, by its id. */
export function signInPreviewImage(id: string): string {
  return `${SIGN_IN_PREVIEW_DIR}${id}.webp`;
}
