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
