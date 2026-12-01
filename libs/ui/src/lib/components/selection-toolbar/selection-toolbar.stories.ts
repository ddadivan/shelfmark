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

/**
 * Inside an ancestor with `container-type: inline-size` (and `transform`): such ancestors become
 * the containing block of `position: fixed`, which used to shift the toolbar. It lives in the top
 * layer now, so `anchor` (viewport px) lands on the selection anyway. The anchor is measured from
 * the `<mark>`, as the feature measures its range.
 */
export const InsideContainerQuery: Story = {
  render: (args) => ({
    props: {
      ...args,
      anchorOf: (el: HTMLElement) => {
        const { left, top, width, height } = el.getBoundingClientRect();
        return { left, top, width, height };
      },
    },
    template: `
      <div class="rn-stage" style="container-type: inline-size; transform: translateZ(0); margin: 3rem; min-height: 12rem">
        <p>Most of the time that promise holds for <mark #sel class="rn-selection">a few years, then quietly breaks.</mark></p>
        <ui-selection-toolbar
          [anchor]="anchorOf(sel)" [ariaLabel]="ariaLabel" [highlightLabel]="highlightLabel"
          [noteLabel]="noteLabel" [askLabel]="askLabel" [copyLabel]="copyLabel" />
      </div>`,
  }),
};

/** The floating toolbar in both themes, each placed over the selection of its own pane. */
export const AllVariants: Story = {
  render: (args) => ({
    props: {
      ...args,
      themes: Object.values(THEME),
      anchorOf: (el: HTMLElement) => {
        const { left, top, width, height } = el.getBoundingClientRect();
        return { left, top, width, height };
      },
    },
    template: `
      <div class="rn-themes">
        @for (theme of themes; track theme) {
          <div [attr.${THEME_ATTRIBUTE}]="theme" class="rn-pane">
            <div class="rn-stage" style="min-height: 7rem; padding-top: 4rem">
              <mark #sel class="rn-selection">a few years, then quietly breaks.</mark>
              <ui-selection-toolbar variant="floating" [anchor]="anchorOf(sel)"
                ariaLabel="Selection (floating)" highlightLabel="Highlight" noteLabel="Note" askLabel="Ask" copyLabel="Copy" />
            </div>
          </div>
        }
      </div>`,
  }),
};

/** The phone bar in the dark theme (see `BarLight`). */
export const BarDark: Story = {
  args: { variant: SELECTION_TOOLBAR_VARIANT.Bar, anchor: null },
  parameters: { viewport: { defaultViewport: 'mobile1' } },
  render: (args) => ({
    props: args,
    template: `
      <div ${THEME_ATTRIBUTE}="${THEME.Dark}" class="rn-stage" style="min-height: 100vh">
        <ui-selection-toolbar variant="bar" ariaLabel="Selection (bar)"
          highlightLabel="Highlight" noteLabel="Note" askLabel="Ask" copyLabel="Copy" />
      </div>`,
  }),
};

/** The phone bar in the light theme (see `BarDark`; the bar docks to the viewport bottom, so one theme per story). */
export const BarLight: Story = {
  args: { variant: SELECTION_TOOLBAR_VARIANT.Bar, anchor: null },
  parameters: { viewport: { defaultViewport: 'mobile1' } },
  render: (args) => ({
    props: args,
    template: `
      <div ${THEME_ATTRIBUTE}="${THEME.Light}" class="rn-stage" style="min-height: 100vh">
        <ui-selection-toolbar variant="bar" ariaLabel="Selection (bar)"
          highlightLabel="Highlight" noteLabel="Note" askLabel="Ask" copyLabel="Copy" />
      </div>`,
  }),
};
