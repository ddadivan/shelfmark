import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { HIGHLIGHT_LIMIT } from '@shelfmark/contracts';
import { BUTTON_SIZE, ButtonComponent, KEYBOARD_KEY, TextareaComponent } from '@shelfmark/ui';
import { ViewportService } from '../../../../../core/layout/viewport.service';
import { FocusWhenDirective } from '../../../../../core/layout/directives/focus-when.directive';
import { UnsavedChanges } from '../../../../../core/unsaved/unsaved-changes.service';

/**
 * The note of one highlight in the Notebook: a text area with Save and Cancel. Enter in the field
 * stays a line break; Ctrl/⌘+Enter saves, Esc cancels (after "Discard changes?" when the text was
 * changed: Esc is easy to press by mistake, the Cancel button is not). An empty text removes the
 * note. A text over `HIGHLIGHT_LIMIT.NoteMax` cannot be saved.
 */
@Component({
  selector: 'app-note-editor',
  imports: [TranslocoPipe, ButtonComponent, TextareaComponent, FocusWhenDirective],
  templateUrl: './note-editor.component.html',
  styleUrl: './note-editor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown.escape)': 'cancel($event)' },
})
export class NoteEditorComponent {
  /** The note as it is now (empty for a new one). */
  readonly note = input('');
  readonly saved = output<string>();
  readonly cancelled = output<void>();

  private readonly viewport = inject(ViewportService);
  private readonly unsaved = inject(UnsavedChanges);
  /** 44px targets on a phone. */
  protected readonly size = computed(() =>
    this.viewport.phone() ? BUTTON_SIZE.Lg : BUTTON_SIZE.Sm,
  );
  protected readonly NOTE_MAX = HIGHLIGHT_LIMIT.NoteMax;
  protected readonly text = signal<string | null>(null);
  protected readonly value = computed(() => this.text() ?? this.note());
  protected readonly tooLong = computed(() => this.value().trim().length > this.NOTE_MAX);
  /** The text differs from the stored note. */
  private readonly changed = computed(() => this.value().trim() !== this.note().trim());

  protected save(): void {
    if (!this.tooLong()) {
      this.saved.emit(this.value());
    }
  }

  protected cancel(event: Event): void {
    event.stopPropagation();
    event.preventDefault();
    void this.unsaved.canDiscard(this.changed()).then((discard) => {
      if (discard) {
        this.cancelled.emit();
      }
    });
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === KEYBOARD_KEY.Enter && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      this.save();
    }
  }
}
