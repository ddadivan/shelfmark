import { CdkDrag, CdkDragPlaceholder, CdkDragPreview, CdkDropList } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  BadgeComponent,
  ButtonComponent,
  LoadMoreComponent,
  ScrollTopComponent,
  PanelComponent,
  PickerListComponent,
  PickerMenuComponent,
  SKELETON_SHAPE,
  SkeletonComponent,
  TooltipDirective,
  DragWobbleDirective,
  ScrollFadeDirective,
  UiInViewDirective,
} from '@shelfmark/ui';
import { pluralKey } from '../../../../core/i18n/plural-key';
import { DragSlotComponent } from '../../../links/components/drag-slot/drag-slot.component';
import { LinkCardComponent } from '../../../links/components/link-card/link-card.component';
import { LinkActionsService } from '../../../links/services/link-actions.service';
import { LinkDragService } from '../../../links/services/link-drag.service';
import { LibraryDragService } from '../../services/library-drag.service';
import { SplitFeedStore } from '../../services/split-feed.store';
import { SplitRelatedService } from '../../services/split-related.service';
import { SplitViewService } from '../../services/split-view.service';
import { LINKS_SCOPE_LABEL_KEY } from '../../../links/models/links-scope-label-key.const';

/** Number of placeholders shown while the first page loads. */
const SKELETON_COUNT = 4;

/**
 * The right half of the side-by-side view (#386): the picker that asks for a folder, then the
 * links of that folder (or Unsorted) as read-only cards. A card opens on click and can be dragged
 * to the left half or the sidebar, one link at a time; it has no checkbox and no menu, because
 * those work on the left feed (ADR 0044). The half is a drop target (`data-link-drop-folder`): a
 * dragged link over it shows the quiet drop fill and "Move here". Page-scoped state lives in
 * `SplitViewService` and `SplitFeedStore`.
 */
@Component({
  selector: 'app-split-right-half',
  imports: [
    ScrollFadeDirective,
    CdkDrag,
    CdkDragPlaceholder,
    CdkDragPreview,
    DragWobbleDirective,
    CdkDropList,
    TranslocoPipe,
    BadgeComponent,
    ButtonComponent,
    DragSlotComponent,
    UiInViewDirective,
    LinkCardComponent,
    LoadMoreComponent,
    ScrollTopComponent,
    PanelComponent,
    PickerListComponent,
    TooltipDirective,
    PickerMenuComponent,
    SkeletonComponent,
  ],
  host: { '(keydown.escape)': 'onEscape($event)' },
  templateUrl: './split-right-half.component.html',
  styleUrl: './split-right-half.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SplitRightHalfComponent {
  protected readonly split = inject(SplitViewService);
  protected readonly LINKS_SCOPE_LABEL_KEY = LINKS_SCOPE_LABEL_KEY;
  /** "Show related" (AI-3): the picker offers the related folders first. */
  protected readonly related = inject(SplitRelatedService);
  protected readonly feed = inject(SplitFeedStore);
  /** The picker takes the focus only when the "Side by side" button just opened the half. */
  protected readonly focusPicker = this.split.takePickerFocus();
  protected readonly drag = inject(LinkDragService);
  protected readonly dnd = inject(LibraryDragService);
  protected readonly actions = inject(LinkActionsService);
  protected readonly SKELETON_SHAPE = SKELETON_SHAPE;
  protected readonly SKELETON_COUNT = SKELETON_COUNT;
  protected readonly pluralKey = pluralKey;

  /** The feed holds the links of the target on screen (not those of the folder before it). */
  protected readonly ready = computed(() => this.feed.target() === this.split.rightTarget());

  /**
   * Esc with the focus in the right half closes the side-by-side view. A popup, a dialog or a
   * drag that took the key already stopped it, so only a bare Esc gets here.
   */
  protected onEscape(event: Event): void {
    if (!event.defaultPrevented) {
      event.preventDefault();
      void this.split.close();
    }
  }

  /** Loads the first page of the target again (the error state's button). */
  protected retry(): void {
    this.feed.show(this.split.rightTarget());
  }
}
