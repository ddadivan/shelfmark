import { NgComponentOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { injectDialogData, SheetComponent, SHEET_HEIGHT } from '@shelfmark/ui';
import type { NotebookSheetData } from '../../models/notebook-sheet-data.interface';
import { NotebookPanelComponent } from '../notebook-panel/notebook-panel.component';

/**
 * The Notebook on a phone (`PhoneSelect`): a tall bottom sheet over the article, opened through
 * `DialogService`. The panel is created with the page's injector, so it reads the page's
 * `HighlightsStore` and `NotebookService`.
 */
@Component({
  selector: 'app-notebook-sheet',
  imports: [NgComponentOutlet, TranslocoPipe, SheetComponent],
  template: `
    <ui-sheet
      [title]="'notebook.title' | transloco"
      [closeLabel]="'notebook.close' | transloco"
      [height]="HEIGHT.Tall"
    >
      <ng-container
        [ngComponentOutlet]="panel"
        [ngComponentOutletInputs]="{ source: data.source, embedded: true }"
        [ngComponentOutletInjector]="data.injector"
      />
    </ui-sheet>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotebookSheetComponent {
  protected readonly data = injectDialogData<NotebookSheetData>();
  protected readonly panel = NotebookPanelComponent;
  protected readonly HEIGHT = SHEET_HEIGHT;
}
