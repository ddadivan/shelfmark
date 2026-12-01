import type { Meta, StoryObj } from '@storybook/angular-vite';
import { moduleMetadata } from '@storybook/angular-vite';
import { expect, within } from 'storybook/test';
import { ButtonComponent } from '../button/button.component';
import { THEME, THEME_ATTRIBUTE } from '../../models/theme';
import { HighlightCardComponent } from './highlight-card.component';
import { HIGHLIGHT_CARD_VARIANT } from './models/highlight-card-variant.const';

const PASSAGE = 'The address still works, but the page now says something else';
const NOTE = 'This is what happened to my old Figma tutorials.';

const actions = `<ui-button slot="actions" variant="ghost" size="sm" iconOnly iconLeft="more" ariaLabel="Highlight actions" />`;

const meta: Meta<HighlightCardComponent> = {
  title: 'Components/HighlightCard',
  component: HighlightCardComponent,
  tags: ['autodocs'],
  decorators: [moduleMetadata({ imports: [ButtonComponent] })],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'One highlight with its note: the passage on the sage mark, the note as a pen and sage text, ' +
          'a muted meta line ("Paragraph 5 · Nov 30") with the ⋯ in the `actions` slot. `variant` ' +
          '`item` (Notebook and Highlights page entries, `active` fills the one in focus), `card` ' +
          '(Revisit) and `public` (the shared page). `from` is the read-only "from Sam" copy; ' +
          '`addNoteLabel` shows "+ Add note"; `quoteLabel` makes the passage a button.',
      },
    },
  },
  args: {
    text: PASSAGE,
    note: NOTE,
    noteLabel: 'Note',
    meta: 'Paragraph 5 · Nov 30',
    from: null,
    addNoteLabel: '',
    quoteLabel: `Show in the article: ${PASSAGE}`,
    active: false,
    variant: HIGHLIGHT_CARD_VARIANT.Item,
  },
  argTypes: {
    variant: { control: 'inline-radio', options: Object.values(HIGHLIGHT_CARD_VARIANT) },
  },
  render: (args) => ({
    props: args,
    template: `
      <div class="rn-column">
        <ui-highlight-card [text]="text" [note]="note" [noteLabel]="noteLabel" [meta]="meta" [from]="from"
          [addNoteLabel]="addNoteLabel" [quoteLabel]="quoteLabel" [active]="active" [variant]="variant">
          ${actions}
        </ui-highlight-card>
      </div>`,
  }),
};

export default meta;
type Story = StoryObj<HighlightCardComponent>;

export const WithNote: Story = {};

export const WithoutNote: Story = {
  args: { note: null, addNoteLabel: 'Add note', meta: 'List · Today' },
};

/** The entry that is in focus in the article. */
export const Active: Story = { args: { active: true } };

/** A highlight received from someone: read-only, labelled "from Sam". */
export const FromSomeone: Story = {
  args: { from: 'from Sam', note: null, addNoteLabel: 'Add note' },
};

export const Card: Story = {
  args: { variant: HIGHLIGHT_CARD_VARIANT.Card, meta: 'Why links break… · Oct 30' },
};

export const Public: Story = {
  args: { variant: HIGHLIGHT_CARD_VARIANT.Public, note: `Sam: ${NOTE}`, meta: '', quoteLabel: '' },
};

export const LongPassage: Story = {
  args: {
    text: `${PASSAGE}: an updated article, a paywall, a different product, a redirect to the home page, or a notice that the site has moved to a new address after a rebuild.`,
  },
};

/** Every variant and state, both themes. */
export const AllVariants: Story = {
  render: () => ({
    props: { themes: Object.values(THEME), passage: PASSAGE, note: NOTE },
    template: `
      <div class="rn-themes">
        @for (theme of themes; track theme) {
          <div [attr.${THEME_ATTRIBUTE}]="theme" class="rn-pane">
            <ui-highlight-card [text]="passage" meta="Paragraph 2 · Nov 30">${actions}</ui-highlight-card>
            <ui-highlight-card [text]="passage" [note]="note" noteLabel="Note" [active]="true" meta="Paragraph 5 · Nov 30">${actions}</ui-highlight-card>
            <ui-highlight-card [text]="passage" addNoteLabel="Add note" meta="List · Today">${actions}</ui-highlight-card>
            <ui-highlight-card [text]="passage" [note]="note" from="from Sam" meta="Paragraph 5">${actions}</ui-highlight-card>
            <ui-highlight-card variant="card" [text]="passage" [note]="note" meta="Why links break… · Oct 30" />
            <ui-highlight-card variant="public" [text]="passage" [note]="'Sam: ' + note" />
          </div>
        }
      </div>`,
  }),
};

/**
 * Hit areas of the passage and "Add note" in both themes. The play function proves they do not
 * overlap or steal each other's clicks: the boxes are apart, and the point just above "Add note"
 * and the passage's last line hit the right button. On a touch screen (`pointer: coarse`, which
 * Storybook cannot force) both are real 44px boxes, so they cannot overlap either; the CSS spec
 * `highlight-card-hit-area.spec.ts` covers that.
 */
export const HitAreas: Story = {
  render: () => ({
    props: { themes: Object.values(THEME), passage: PASSAGE },
    template: `
      <div class="rn-themes">
        @for (theme of themes; track theme) {
          <div [attr.${THEME_ATTRIBUTE}]="theme" class="rn-pane">
            <ui-highlight-card [text]="passage" addNoteLabel="Add note" quoteLabel="Show in the article" meta="Paragraph 2 · Nov 30" />
          </div>
        }
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const add of canvas.getAllByRole('button', { name: 'Add note' })) {
      const passage = within(add.closest('ui-highlight-card') as HTMLElement).getByRole('button', {
        name: 'Show in the article',
      });
      const addBox = add.getBoundingClientRect();
      const passageBox = passage.getBoundingClientRect();
      await expect(passageBox.bottom).toBeLessThanOrEqual(addBox.top);
      await expect(addBox.height).toBeGreaterThanOrEqual(16);
      const x = addBox.left + addBox.width / 2;
      // Inside the invisible 4px above "Add note": still "Add note", never the passage.
      await expect(document.elementFromPoint(x, addBox.top - 3)?.closest('button')).toBe(add);
      await expect(document.elementFromPoint(x, passageBox.bottom - 2)?.closest('button')).toBe(
        passage,
      );
    }
  },
};
