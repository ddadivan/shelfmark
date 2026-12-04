import { computed, inject, Service, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { LINK_LIMIT, type LinkResponse, type UpdateLinkRequest } from '@shelfmark/contracts';
import { TOAST_KIND, ToastService } from '@shelfmark/ui';
import { firstValueFrom } from 'rxjs';
import { LinksStore } from '../../../stores/links.store';
import { LINKS_API } from '../../links/models/links-api.const';
import type { InlineEditDraft } from '../models/inline-edit-draft.interface';

/**
 * Edits in place on the Link page's details panel: the title and the note save when the field
 * loses focus. An empty or unchanged title is not sent (the field shows the saved one again); an
 * empty note clears it. A failure says so with Retry; the store keeps the saved link.
 *
 * What is typed is tracked until a blur saves it, so an exit without a blur (another link, the
 * panel closing, a keyboard shortcut) can `flush()` it and a tab close can ask first (`unsaved`).
 */
@Service()
export class LinkInlineEditService {
  private readonly api = inject(LINKS_API);
  private readonly store = inject(LinksStore);
  private readonly toasts = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly draft = signal<InlineEditDraft | null>(null);

  /** Typed text that differs from the saved link (a non-empty title, or any note change). */
  readonly unsaved = computed(() => {
    const draft = this.draft();
    if (draft === null) {
      return false;
    }
    const title = draft.title?.trim();
    const note = draft.note?.trim();
    return (
      (title !== undefined && title !== '' && title !== draft.link.title) ||
      (note !== undefined && note !== (draft.link.note ?? ''))
    );
  });

  /** The title field changed (not saved yet). */
  trackTitle(link: LinkResponse, title: string): void {
    this.track(link, { title });
  }

  /** The note field changed (not saved yet). */
  trackNote(link: LinkResponse, note: string): void {
    this.track(link, { note });
  }

  /** Sends what was typed and not saved by a blur; resolves when it went out. */
  async flush(): Promise<void> {
    const draft = this.draft();
    this.draft.set(null);
    if (draft === null) {
      return;
    }
    if (draft.title !== undefined) {
      await this.saveTitle(draft.link, draft.title);
    }
    if (draft.note !== undefined) {
      await this.saveNote(draft.link, draft.note);
    }
  }

  /** Resolves `true` when something was saved. */
  async saveTitle(link: LinkResponse, title: string): Promise<boolean> {
    this.forget(link, { title: undefined });
    const next = title.trim().slice(0, LINK_LIMIT.TitleMax);
    if (next === '' || next === link.title) {
      return false;
    }
    return this.save(link, { title: next });
  }

  async saveNote(link: LinkResponse, note: string): Promise<boolean> {
    this.forget(link, { note: undefined });
    const next = note.trim().slice(0, LINK_LIMIT.NoteMax);
    if (next === (link.note ?? '')) {
      return false;
    }
    return this.save(link, { note: next === '' ? null : next });
  }

  private track(link: LinkResponse, change: Omit<InlineEditDraft, 'link'>): void {
    const draft = this.draft();
    if (draft !== null && draft.link.id !== link.id) {
      // Typed on another link and never blurred: that text goes out first.
      void this.flush();
    }
    const current = this.draft();
    this.draft.set({ ...(current?.link.id === link.id ? current : {}), link, ...change });
  }

  /** A save of one field takes it out of the draft. */
  private forget(link: LinkResponse, field: Omit<InlineEditDraft, 'link'>): void {
    const draft = this.draft();
    if (draft?.link.id !== link.id) {
      return;
    }
    const next: InlineEditDraft = { ...draft, ...field };
    this.draft.set(next.title === undefined && next.note === undefined ? null : next);
  }

  private async save(link: LinkResponse, change: UpdateLinkRequest): Promise<boolean> {
    try {
      const saved = await firstValueFrom(this.api.update(link.id, change));
      this.store.applyEdit(saved);
      return true;
    } catch {
      this.toasts.show({
        kind: TOAST_KIND.Danger,
        title: this.transloco.translate('preview.details.saveFailed'),
        detail: link.title,
        action: {
          label: this.transloco.translate('preview.details.retry'),
          run: () => void this.save(link, change),
        },
      });
      return false;
    }
  }
}
