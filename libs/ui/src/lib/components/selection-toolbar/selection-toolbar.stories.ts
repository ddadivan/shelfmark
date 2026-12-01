import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { THEME, THEME_ATTRIBUTE } from '../../models/theme';
import { SELECTION_TOOLBAR_VARIANT } from './models/selection-toolbar-variant.const';
import { SelectionToolbarComponent } from './selection-toolbar.component';

const meta: Meta<SelectionToolbarComponent> = {
  title: 'Components/SelectionToolbar',
  component: SelectionToolbarComponent,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The toolbar that follows a text selection in the Reader: Highlight, Note, Ask and Copy. ' +
          '`floating` (desktop) sits fixed over the selection box (`anchor`, viewport px), above it or ' +
          'below when there is no room, kept inside the viewport; `bar` (phone) docks at the bottom ' +
          'edge with labelled buttons. Angular Aria toolbar: one tab stop, arrows and Home / End move, ' +
          'Esc emits `dismissed`; pressing a button keeps the text selection. `askLabel` empty leaves ' +
          'Ask out. The stories fake the selection with a `<mark>`; the real anchor is a range rect.',
      },
    },
  },
  args: {
    variant: SELECTION_TOOLBAR_VARIANT.Floating,
    anchor: { top: 140, left: 200, width: 220, height: 24 },
    ariaLabel: 'Selection',
    highlightLabel: 'Highlight',
    noteLabel: 'Note',
    askLabel: 'Ask',
    copyLabel: 'Copy',
    highlightRequested: fn(),
    noteRequested: fn(),
    askRequested: fn(),
    copyRequested: fn(),
    dismissed: fn(),
  },
  render: (args) => ({
    props: args,
    template: `
      <div class="rn-stage" style="min-height: 18rem">
        <p>Most of the time that promise holds for <span class="rn-selection">a few years, then quietly breaks.</span></p>
        <ui-selection-toolbar
          [variant]="variant" [anchor]="anchor" [ariaLabel]="ariaLabel" [highlightLabel]="highlightLabel"
          [noteLabel]="noteLabel" [askLabel]="askLabel" [copyLabel]="copyLabel"
          (highlightRequested)="highlightRequested()" (noteRequested)="noteRequested()"
          (askRequested)="askRequested()" (copyRequested)="copyRequested()" (dismissed)="dismissed()" />
      </div>`,
  }),
};

export default meta;
type Story = StoryObj<SelectionToolbarComponent>;

export const Floating: Story = {};

/** No room above the selection: the toolbar sits below it. */
export const FloatingBelow: Story = {
  args: { anchor: { top: 12, left: 200, width: 220, height: 24 } },
};

export const WithoutAsk: Story = { args: { askLabel: '' } };

/** Phone: docked at the bottom, four labelled buttons. */
export const Bar: Story = {
  args: { variant: SELECTION_TOOLBAR_VARIANT.Bar, anchor: null },
  parameters: { viewport: { defaultViewport: 'mobile1' } },
};

/** Interaction test: Tab enters, arrows move, Enter presses, Esc dismisses. */
export const KeyboardUse: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const buttons = canvas.getAllByRole('button');
    await userEvent.tab();
    await expect(buttons[0]).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    await expect(buttons[1]).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect(args.noteRequested).toHaveBeenCalledTimes(1);
    await userEvent.keyboard('{End}');
    await expect(buttons[3]).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    await expect(args.dismissed).toHaveBeenCalledTimes(1);
  },
};

/** Both variants in both themes (the floating one is fixed, so each sits in its own stage). */
export const AllVariants: Story = {
  render: (args) => ({
    props: { ...args, themes: Object.values(THEME) },
    template: `
      <div class="rn-themes">
        @for (theme of themes; track theme) {
          <div [attr.${THEME_ATTRIBUTE}]="theme" class="rn-pane">
            <div class="rn-stage" style="min-height: 7rem">
              <ui-selection-toolbar variant="floating" [anchor]="{ top: 80, left: 80, width: 160, height: 24 }"
                ariaLabel="Selection (floating)" highlightLabel="Highlight" noteLabel="Note" askLabel="Ask" copyLabel="Copy" />
            </div>
            <div class="rn-stage rn-stage--phone" style="min-height: 7rem">
              <ui-selection-toolbar variant="bar" ariaLabel="Selection (bar)"
                highlightLabel="Highlight" noteLabel="Note" askLabel="Ask" copyLabel="Copy" />
            </div>
          </div>
        }
      </div>`,
  }),
};
