# Sign-in card previews

The preview pictures of the saved-link cards on the sign-in page (`apps/web/public/media/sign-in/`)
are drawings made for these cards, not photos: the app CSP allows only its own images, and the
drawings keep the colours muted so the cards stay behind the sign-in card (the dark theme dims them
further with `--preview-art-filter`). One picture per card id in
`apps/web/src/app/features/auth/components/sign-in-drift/models/sign-in-drift-cards.const.ts`.

To change or add one, edit `generate.py` and rebuild from the repository root:

```bash
python3 tools/sign-in-previews/generate.py /tmp/sign-in-svg
node tools/sign-in-previews/to-webp.mjs /tmp/sign-in-svg
```
