import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { BUTTON_SIZE, ButtonComponent, TextareaComponent } from '@shelfmark/ui';
import { FocusWhenDirective } from '../../../../../core/layout/directives/focus-when.directive';
import { ViewportService } from '../../../../../core/layout/viewport.service';
import { DigestStore } from '../../../digest/services/digest.store';

/**
 * The points of the Digest (Notebook › Digest, `Digest` board): one editable text per point with a
 * remove button, and "Add point" under them (off at `DIGEST_LIMIT.PointsMax`). A new point takes
 * focus. A point is plain text of at most `DIGEST_LIMIT.PointMax` characters; blank ones are not
 * stored.
 */
@Component({
  selector: 'app-digest-points',
  imports: [TranslocoPipe, ButtonComponent, FocusWhenDirective, TextareaComponent],
  templateUrl: './digest-points.component.html',
  styleUrl: './digest-points.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DigestPointsComponent {
  protected readonly store = inject(DigestStore);
  private readonly viewport = inject(ViewportService);
  /** 44px targets on a phone. */
  protected readonly size = computed(() =>
    this.viewport.phone() ? BUTTON_SIZE.Lg : BUTTON_SIZE.Sm,
  );
  /** The point that was just added: it takes focus. */
  protected readonly added = signal<number | null>(null);

  protected add(): void {
    const index = this.store.points().length;
    if (this.store.addPoint()) {
      this.added.set(index);
    }
  }

  protected remove(index: number): void {
    this.added.set(null);
    this.store.removePoint(index);
  }
}
