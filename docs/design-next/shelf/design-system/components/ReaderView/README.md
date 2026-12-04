# ReaderView
An article as clean text inside the Link page (Site / Reader switch).

**Anatomy:** 2px progress line · site with favicon · title (`display` in the reading font; `title-l` on phones) · author, date, reading time (`secondary`, muted) · AI summary box (hairline, spark) · text in `reader-body` at the measure width: headings (`reader-heading`), paragraphs, quotes, lists, figures with captions.

**Reading settings** (the Aa button; a 320px popover on desktop, a bottom sheet titled "Reading settings" on phones). Changes apply at once and are saved on this device:
- **Theme:** four `Aa` tiles, Light, Sepia, Dark, Black. Fixed palettes (`reader-*` tokens), independent of the app theme; until the person picks one, Reader follows the app (Light or Dark). Selected tile: 2px `text` ring with a 2px `surface` gap.
- **Font:** Sans (Hanken Grotesk), Serif (Literata), Readable (Atkinson Hyperlegible). Each label is set in its own font.
- **Text size:** A, slider 14 to 24px in 1px steps, A, value. Default 18 (`reader-body`). The A buttons step by 1.
- **Line spacing:** Compact 1.45, Normal 1.6, Relaxed 1.8.
- **Line width:** Narrow 60ch, Normal 68ch, Wide 84ch.
- Footer: "Saved on this device" and a ghost Reset (back to the defaults).
Segmented controls fill the width with equal segments.

**Full screen** (desktop and tablet, button after Details, key F; Esc leaves full screen first, then closes):
- The Link page covers the whole window: no sidebar, header or link list.
- The head stays: previous / next (↑ ↓), title and site, "3 of 17" position in the current feed, Site / Reader, Aa, Open, star, details, ⋯, exit full screen, close.
- Works for Site and Reader, so people can run through their links or read one without distraction. Full screen is remembered while stepping through links and ends when the Link page closes.
- Phones: the Link page is already full screen, so there is no button.

**Head controls:** the Site / Reader switch and the segments in Reading settings are the standard SegmentedControl (track radius 10, 2px padding, items 28px with radius 8). The full screen button matches the switch track: 32px square, `surface-hover` fill, `radius-sm` (10), hover and pressed `surface-pressed`.

**Split toolbar** (the preview head beside the list) folds with the panel width and is never more than two rows. Row 1 always has previous / next, the title (at least 10rem, ellipsis) and, at the end, full screen and ×. Site / Reader never shrinks. As the panel narrows:
- Below 68rem Notebook, Open and Related show icons only (counts stay).
- Below 57rem Wider, Details, the star and the Ask spark move into ⋯ (toggles keep their checked state).
- Below 48rem the tools take a second row, spread with `space-between`, and Wider, Details, the star and Ask are back there as icon buttons. They fold into ⋯ again only where row 2 runs out of room: Wider below 34.5rem, Details below 32.5rem, Ask below 31rem.

**Phone head:** two rows. Row 1: title and site, ⋯, close. Row 2: Site / Reader, Aa, Open (icon), then previous / next on the right. Star and details move into ⋯.

## Rules
- Text arrives as typed blocks from the server and renders with components, never as HTML.
- When a site can't be shown inside the app, the Link page opens Reader with one muted line explaining why.

## In code
New: `ui-reader` (blocks), Link page.
