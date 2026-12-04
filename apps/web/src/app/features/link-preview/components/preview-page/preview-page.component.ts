import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  ButtonComponent,
  DialogService,
  FaviconComponent,
  MenuTriggerDirective,
  PopoverTriggerDirective,
  SegmentedControlComponent,
  type SegmentedOption,
} from '@shelfmark/ui';
import { linkHost, ownImageUrl, siteLetter } from '../../../links/utils/link-view';
import { ToastAreaDirective } from '../../../../core/layout/toast-area.directive';
import { AskArticleButtonComponent } from '../../../reader/notebook/components/ask-article-button/ask-article-button.component';
import { NotebookButtonComponent } from '../../../reader/notebook/components/notebook-button/notebook-button.component';
import { NotebookComponent } from '../../../reader/notebook/components/notebook/notebook.component';
import type { NotebookSource } from '../../../reader/notebook/models/notebook-source.interface';
import { NotebookService } from '../../../reader/notebook/services/notebook.service';
import { RelatedLinksComponent } from '../../../ai/components/related-links/related-links.component';
import { PREVIEW_PAGE_HEAD_WIDTH } from '../../models/preview-page-head-width.const';
import { PreviewNarrowDirective } from '../../directives/preview-narrow.directive';
import { LinkPreviewService } from '../../services/link-preview.service';
import { PREVIEW_MODE } from '../../models/preview-mode.const';
import type { PreviewMode } from '../../models/preview-mode.type';
import { PreviewReaderService } from '../../services/preview-reader.service';
import { PreviewBodyComponent } from '../preview-body/preview-body.component';
import { PreviewDetailsComponent } from '../preview-details/preview-details.component';
import { PreviewMenuComponent } from '../preview-menu/preview-menu.component';
import { PreviewReaderComponent } from '../preview-reader/preview-reader.component';
import { ReadingSettingsComponent } from '../reading-settings/reading-settings.component';
import { ReadingSettingsSheetComponent } from '../reading-settings-sheet/reading-settings-sheet.component';
import { ViewportService } from '../../../../core/layout/viewport.service';

/**
 * The link preview below 80em (#553, Shelf `01-library.html`): a page pushed over the feed (the
 * shell hides the tab bar while `?preview=` is set), × returns to the feed where it was. On a
 * tablet the head is one row like the desktop panel (previous / next, title, Site | Reader, Aa,
 * Open, star, Details, ⋯, ×). On a phone it is two rows: title and site, ⋯ and ×; then Site |
 * Reader, Aa (a bottom sheet), Open as an icon and previous / next; star and Details are in ⋯.
 * The details panel shows under the page; a floating bar has share and related links.
 */
@Component({
  selector: 'app-preview-page',
  imports: [
    NgTemplateOutlet,
    RelatedLinksComponent,
    TranslocoPipe,
    ButtonComponent,
    FaviconComponent,
    MenuTriggerDirective,
    PopoverTriggerDirective,
    SegmentedControlComponent,
    AskArticleButtonComponent,
    NotebookButtonComponent,
    ToastAreaDirective,
    NotebookComponent,
    PreviewBodyComponent,
    PreviewDetailsComponent,
    PreviewMenuComponent,
    PreviewReaderComponent,
    ReadingSettingsComponent,
    PreviewNarrowDirective,
  ],
  templateUrl: './preview-page.component.html',
  styleUrl: './preview-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PreviewPageComponent {
  protected readonly preview = inject(LinkPreviewService);
  protected readonly reader = inject(PreviewReaderService);
  protected readonly notebook = inject(NotebookService);
  private readonly transloco = inject(TranslocoService);
  private readonly i18n = toSignal(this.transloco.events$, { initialValue: undefined });
  protected readonly viewport = inject(ViewportService);
  private readonly dialogs = inject(DialogService);
  protected readonly headWidths = PREVIEW_PAGE_HEAD_WIDTH;
  /** The tablet head's measure (the phone head has its own two rows). */
  private readonly head = viewChild(PreviewNarrowDirective);
  /** Details and Ask moved into ⋯ (a narrow tablet head). */
  protected readonly foldedDetails = computed(() => this.head()?.folds().details ?? false);
  protected readonly foldedAsk = computed(() => this.head()?.folds().ask ?? false);
  /** The page the Notebook's highlights belong to (the line of a copied quote). */
  protected readonly notebookSource = computed<NotebookSource | null>(() => {
    const link = this.preview.link();
    return link ? { title: link.title, url: link.url } : null;
  });
  protected readonly domain = computed(() => {
    const link = this.preview.link();
    return link ? linkHost(link.url) : '';
  });
  protected readonly letter = computed(() => {
    const link = this.preview.link();
    return link ? siteLetter(link.url) : '';
  });
  protected readonly favicon = computed(() => ownImageUrl(this.preview.link()?.faviconUrl ?? null));
  protected readonly modes = computed<SegmentedOption[]>(() => {
    this.i18n();
    return [
      { value: PREVIEW_MODE.Site, label: this.transloco.translate('preview.mode.site') },
      { value: PREVIEW_MODE.Reader, label: this.transloco.translate('preview.mode.reader') },
    ];
  });

  protected setMode(mode: string): void {
    this.reader.setMode(mode as PreviewMode);
  }

  /** Aa on the phone: Reading settings as a bottom sheet. */
  protected openReadingSheet(): void {
    this.dialogs.open(ReadingSettingsSheetComponent);
  }
}
