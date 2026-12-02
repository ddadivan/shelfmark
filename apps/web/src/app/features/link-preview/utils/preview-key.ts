import { KEYBOARD_KEY } from '@shelfmark/ui';
import { isTypingTarget } from '../../../core/layout/utils/is-typing-target';
import { isLetter } from '../../links/utils/link-select-keys';
import { PREVIEW_FULL_SCREEN_SHORTCUT } from '../models/preview-full-screen-shortcut.const';
import { PREVIEW_KEY } from '../models/preview-key.const';
import type { PreviewKey } from '../models/preview-key.type';

/**
 * Widgets that own ↑ / ↓ themselves. A vertical separator (the list's resize handle) moves with
 * ← / → only, so ↑ / ↓ on it still move the preview (round 13).
 */
const ARROW_OWNERS =
  '.cdk-overlay-container, [role="tree"], [role="radiogroup"], [role="tablist"], [role="slider"], [role="separator"]:not([aria-orientation="vertical"]), [role="grid"]';
/**
 * The preview toolbar (split panel): the Site | Reader switch is a native radio group, which
 * would take ↑ / ↓ for itself (move and select the other option), so the author could not step
 * through the sites after clicking it. On that switch ↑ / ↓ always step the links (← / → stay
 * with the switch: a deliberate trade-off against the native radio keys, author, Dec 2); the
 * caller's `preventDefault` stops the radios moving. Other arrow owners in the bar keep their keys.
 */
const ARROW_TOOLBAR_SWITCH = '.preview-panel__bar [role="radiogroup"]';
/** Where ↵ means "open the previewed link in a new tab": a feed link or nothing in particular. */
const ENTER_TARGETS = '.ui-card__link, .ui-list-item__link';

/**
 * The preview meaning of a key on the library page (#553): ↑ / ↓ the previous or next link, ↵ the
 * link in a new tab (on a feed link or with nothing focused), Esc closes (the caller leaves full
 * screen first), F turns full screen on and off. Never in a field, menu, dialog or overlay, with
 * a modifier, or once someone else handled the key.
 */
export function previewKey(event: KeyboardEvent): PreviewKey | null {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    isTypingTarget(event.target, { overlays: true })
  ) {
    return null;
  }
  const target = event.target instanceof Element ? event.target : null;
  switch (event.key) {
    case KEYBOARD_KEY.ArrowUp:
    case KEYBOARD_KEY.ArrowDown:
      if (target?.closest(ARROW_OWNERS) && !target.closest(ARROW_TOOLBAR_SWITCH)) {
        return null;
      }
      return event.key === KEYBOARD_KEY.ArrowUp ? PREVIEW_KEY.Previous : PREVIEW_KEY.Next;
    case KEYBOARD_KEY.Enter: {
      const plain =
        target === null || target === target.ownerDocument.body || target.matches(ENTER_TARGETS);
      return plain ? PREVIEW_KEY.OpenInNewTab : null;
    }
    case KEYBOARD_KEY.Escape:
      return target?.closest('.cdk-overlay-container') ? null : PREVIEW_KEY.Close;
    default:
      if (target?.closest('.cdk-overlay-container')) {
        return null;
      }
      return isLetter(event, PREVIEW_FULL_SCREEN_SHORTCUT.Key, PREVIEW_FULL_SCREEN_SHORTCUT.Code)
        ? PREVIEW_KEY.FullScreen
        : null;
  }
}
