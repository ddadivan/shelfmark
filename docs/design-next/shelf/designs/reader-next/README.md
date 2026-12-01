# Reader next: approved artboards

The author approved these artboards on Dec 1, 2026. They come from the design canvas "Reader next — highlights, AI chat, digest, dead link". ADR 0063 and the "Reader next" section of `../../implementation-plan.md` describe how they are built.

Each `.dc.html` file is one artboard. Open it in a browser, or read the markup for layout, sizes and copy. `canvas.json` holds the canvas layout and the stickies with the author's decisions.

| File | Board |
| --- | --- |
| `Main.dc.html` | 1 · Select text: Highlight, Note, Ask, Copy |
| `Highlights.dc.html` | 2 · Notebook panel, Highlights tab |
| `Ask.dc.html` | 3 · Notebook panel, Ask about this article |
| `Digest.dc.html` | 4 · Notebook panel, Digest (its own public link is dropped: one share per article with "Show my digest") |
| `DeadLink.dc.html` | 5 · Original gone: read the saved copy (needs #397) |
| `PhoneSelect.dc.html` | 6 · Phone: highlight bar |
| `PhoneAsk.dc.html` | 7 · Phone, dark: Ask sheet |
| `Cards.dc.html` | 8 · Highlights on cards, List, Headlines, View menu |
| `Search.dc.html` | 9 · Search finds your highlights |
| `AllHighlights.dc.html` | 10 · Highlights page (no export UI) |
| `Revisit.dc.html` | 11 · Revisit: From your highlights |
| `AskShelf.dc.html` | 12 · Ask your shelf reads highlights first |
| `ShareDialog.dc.html` | 13 · Share with highlights |
| `SharePage.dc.html` | 14 · Public page |
| `SharePhone.dc.html` | 15 · Phone: the recipient saved it |

The `.dc.html` files are design mockups, not app code. They keep their inline styles exactly as approved.

## Design audit (Dec 1, 2026)

Checked against `../../design-system/` (README, `tokens.json`, component READMEs, `bundle.css`), ADR 0061 / 0062 and PROJECT.md 7, with the UX skills (anti-slop, spacing, typography, colour, surfaces, icon buttons, labels, keyboard, motion, reduced motion, empty states, errors) and a WCAG AA contrast pass. Screenshots were taken in a local headless Chromium. Fixed on the boards unless marked "implementation".

| # | Board | Finding | Fix |
| --- | --- | --- | --- |
| 1 | Main, Highlights, Digest, DeadLink, PhoneSelect | A highlight is told apart only by its fill: `ai-bg` on the page is 1.12:1 (light), 1.37:1 (dark); WCAG 1.4.1 / 1.4.11 | 1px `ai` underline under every highlight in the text (6.1:1 light, 8.4:1 dark), 2px dotted when it has a note |
| 2 | Main vs Highlights | The same noted highlight was dotted on one board and solid on the other | Dotted everywhere; the active highlight is shown by the selected row in the Notebook |
| 3 | Reader themes | No highlight colour for the fixed Sepia and Black Reader themes | Implementation (hl-ui): `reader-sepia-highlight-bg` #E4E6C2 / `-line` #5E7A1E, `reader-black-highlight-bg` #1E2A16 / `-line` #8FBF93, added to `tokens.json` and the token files together (ADR 0062); text on them 10:1 |
| 4 | all | Off-scale text: 15/22 and 15/23 (card titles, passages), 13/18 and 13/19 (notes), 17/27 and 19/31 (Reader text), 22/30 (Reader headings), 18/26 (dialog title), 12/18, 14/18, 16/26 | 16/24 `body`, 14/22 `secondary`, 18/1.6 `reader-body`, 22/28 `reader-heading`, 16/24 `title-s` for the dialog, 12/16, 14/20, 16/24. Revisit section titles stay 18 (`--font-size-section`, ADR 0062) |
| 5 | Highlights, Ask, Digest | Notebook panel 400, 420 and 440px; the plan said 360 | 400px everywhere; plan updated |
| 6 | Cards, Digest, ShareDialog | Switches 32x18 / 36x20 with 14 / 16px knobs; Switch is 28x16 with a 12px knob, off `toggle-off` | Resized; off state uses `toggle-off` |
| 7 | Digest | Its own public link `shelfmark.app/d/…`, against the author's decision (one link per article) | "Show on the shared page" switch and "Share with highlights"; the Share dialog gets "Show my digest" (off by default) |
| 8 | Highlights | Footer had only Copy all, while the Share dialog board and the plan put "Share with highlights" there | Added as the main action |
| 9 | Ask, PhoneAsk | "8 of 20 questions left today" contradicts `AI_QUOTA` (Free: 5 a month) and the decision that quotas stay | "4 of 5 questions left this month · shared with Ask your shelf"; the real value comes from the API |
| 10 | Main | Toast at the bottom right; Toast is centred on the content column | Bottom centre |
| 11 | PhoneSelect, PhoneAsk | Header icon buttons 36px, below `touch-target` 44px | 44px buttons (the Site / Reader segments keep the SegmentedControl 28px look; implementation extends their hit area to 44px) |
| 12 | ShareDialog | Link field filled `surface-hover`; Dialog fields are `surface` with a `line-strong` border | Fixed |
| 13 | ShareDialog | "Stop sharing" is destructive (the link stops working for everyone who has it) and had no confirmation | Implementation: inline confirm in the dialog, "Stop sharing this link? People who open it will see that it is no longer shared." with "Stop sharing" (danger) and "Keep sharing" |
| 14 | Notebook (motion note) | "Reduced motion: no flash" lost the cue that tells where a citation points | Static sage background for about 2 s (no movement), canvas note and plan updated |
| 15 | Cards, Search | Marker (highlight) and pencil (note) glyphs are hard to tell apart at 12px | Note only: keep both, the highlight line is plain text and the note sits on the sage block; redraw the marker on the 16px grid if a review still confuses them |
| 16 | Search, AllHighlights, Revisit, AskShelf | Sidebars are cut down to the rows that matter and "+ Add link" / "+ New conversation" use a "+" character | Implementation uses the shipped sidebar and the plus icon; not redrawn |
| 17 | Ask, AskShelf, PhoneAsk | Composer fields show only a placeholder | Implementation: the existing Ask composer with its accessible name; the placeholder is a hint, not the label |

Checks that pass: every colour on the boards is a `tokens.json` value (site favicon colours are data); shadows are `shadow-l2` / `shadow-l3`; radii are tokens; text contrast (text on `ai-bg` 15.2:1, `note-text` on `ai-bg` 5.5:1, `text-muted` on `surface-pressed` 4.65:1, `danger` on white 5.6:1, dark `ai` on dark `ai-bg` 6.1:1); `control` checkbox borders 3.4:1; no glass, gradients or decorative illustrations; verbs on buttons; errors are not shown on these boards (dead link copy blames nobody and offers Check again).
