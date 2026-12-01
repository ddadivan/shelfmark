import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  Injector,
  input,
  untracked,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { DialogService, type UiDialogRef } from '@shelfmark/ui';
import { ViewportService } from '../../../../../core/layout/viewport.service';
import type { NotebookSheetData } from '../../models/notebook-sheet-data.interface';
import type { NotebookSource } from '../../models/notebook-source.interface';
import { NotebookService } from '../../services/notebook.service';
import { NotebookPanelComponent } from '../notebook-panel/notebook-panel.component';
import { NotebookSheetComponent } from '../notebook-sheet/notebook-sheet.component';

/**
 * Where the Notebook shows on the Link page: the 400px panel beside the article from 40em, a tall
 * sheet on a phone (below 40em), opened and closed by `NotebookService.open`. Put it next to the
 * article in the page's main row; it adds nothing to the layout while closed or in a sheet.
 */
@Component({
  selector: 'app-notebook',
  imports: [TranslocoPipe, NotebookPanelComponent],
  template: `
    @if (notebook.open() && !viewport.phone()) {
      <app-notebook-panel
        class="notebook"
        animate.enter="notebook--enter"
        animate.leave="notebook--leave"
        role="complementary"
        [attr.aria-label]="'notebook.title' | transloco"
        [source]="source()"
      />
    }
  `,
  styleUrl: './notebook.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.notebook-host--open]': 'notebook.open() && !viewport.phone()' },
})
export class NotebookComponent {
  readonly source = input.required<NotebookSource>();

  protected readonly notebook = inject(NotebookService);
  protected readonly viewport = inject(ViewportService);
  private readonly dialogs = inject(DialogService);
  private readonly injector = inject(Injector);
  private sheet: UiDialogRef<undefined, NotebookSheetComponent> | null = null;

  constructor() {
    effect(() => {
      const wanted = this.notebook.open() && this.viewport.phone();
      untracked(() => (wanted ? this.openSheet() : this.closeSheet()));
    });
    inject(DestroyRef).onDestroy(() => this.sheet?.close());
  }

  private openSheet(): void {
    if (this.sheet) {
      return;
    }
    const data: NotebookSheetData = { injector: this.injector, source: this.source() };
    const ref = this.dialogs.open<NotebookSheetComponent, undefined, NotebookSheetData>(
      NotebookSheetComponent,
      { data },
    );
    this.sheet = ref;
    ref.afterClosed().subscribe(() => {
      // The sheet was closed by the person (drag, Esc, scrim, ×): the Notebook is closed too.
      this.sheet = null;
      this.notebook.close();
    });
  }

  private closeSheet(): void {
    this.sheet?.close();
  }
}
