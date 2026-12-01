import type { Meta, StoryObj } from '@storybook/angular-vite';
import { IconComponent } from './icon.component';
import { THEME, THEME_ATTRIBUTE } from '../../models/theme';
import { ICON_NAMES_16 } from './models/icon-names-16.const';
import { ICON_NAMES } from './models/icon-names.const';

const meta: Meta<IconComponent> = {
  title: 'Components/Icon',
  component: IconComponent,
  tags: ['autodocs'],
  args: { name: 'search', size: 16 },
  argTypes: {
    name: { control: 'select', options: ICON_NAMES },
    size: { control: 'inline-radio', options: [16, 20, 24] },
  },
};

export default meta;
type Story = StoryObj<IconComponent>;

/** 24px is the default: the set is drawn on a 24 by 24 grid; at 16px the redrawn 16px set takes over. */
export const Default: Story = {};

export const Sizes: Story = {
  render: () => ({
    template: `
      <div style="display: flex; align-items: center; gap: 1.5rem">
        <ui-icon name="folder" [size]="16" />
        <ui-icon name="folder" [size]="20" />
        <ui-icon name="folder" [size]="24" />
      </div>`,
  }),
};

export const LabelledAndDecorative: Story = {
  render: () => ({
    template: `
      <div style="display: flex; align-items: center; gap: 1.5rem">
        <span style="display: inline-flex; align-items: center; gap: 0.5rem">
          <ui-icon name="add" /> Add link (decorative, label is the text)
        </span>
        <ui-icon name="settings" [size]="24" label="Settings" />
      </div>`,
  }),
};

export const Colours: Story = {
  render: () => ({
    template: `
      <div style="display: flex; align-items: center; gap: 1.5rem">
        <ui-icon name="star-filled" [size]="24" style="color: var(--text)" />
        <ui-icon name="star-filled" [size]="24" style="color: var(--text-muted)" />
        <ui-icon name="star-filled" [size]="24" style="color: var(--accent)" />
        <ui-icon name="warning" [size]="24" style="color: var(--danger)" />
      </div>`,
  }),
};

/** Provider marks: GitHub follows `currentColor`, Google keeps its brand colours in both themes. */
export const ProviderMarks: Story = {
  render: () => ({
    props: { themes: Object.values(THEME) },
    template: `
      <div class="ds-themes">
        @for (theme of themes; track theme) {
          <div [attr.${THEME_ATTRIBUTE}]="theme" class="ds-pane">
            <ui-icon name="google" [size]="24" label="Google" />
            <ui-icon name="github" [size]="24" label="GitHub" />
            <div class="ds-row">
              <ui-icon name="google" [size]="20" />
              <ui-icon name="github" [size]="20" />
            </div>
          </div>
        }
      </div>`,
  }),
};

export const AllIcons: Story = {
  parameters: { layout: 'padded' },
  render: () => ({
    props: { names: ICON_NAMES },
    template: `
      <ul style="display: grid; grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr)); gap: 1rem; list-style: none; margin: 0; padding: 0">
        @for (n of names; track n) {
          <li style="display: flex; flex-direction: column; align-items: center; gap: 0.5rem">
            <ui-icon [name]="n" [size]="24" />
            <code style="font-size: 0.75rem">{{ n }}</code>
          </li>
        }
      </ul>`,
  }),
};

/**
 * The two sets side by side in both themes: the 24px drawing and the 16px redraw (strokes on the
 * 16px grid, 1.5px wide, snapped to whole pixels) that `ui-icon` shows whenever it is drawn at
 * 16px. Zoom the browser to 100% on a 1x screen to compare the edges.
 */
export const BothSets: Story = {
  parameters: { layout: 'padded' },
  render: () => ({
    props: { names: ICON_NAMES_16, themes: Object.values(THEME) },
    template: `
      <div class="ds-themes">
        @for (theme of themes; track theme) {
          <div [attr.${THEME_ATTRIBUTE}]="theme" class="ds-pane">
            <ul style="display: grid; grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr)); gap: 0.75rem; list-style: none; margin: 0; padding: 0">
              @for (n of names; track n) {
                <li style="display: flex; align-items: center; gap: 0.5rem">
                  <ui-icon [name]="n" [size]="24" />
                  <ui-icon [name]="n" [size]="16" />
                  <code style="font-size: var(--font-size-meta)">{{ n }}</code>
                </li>
              }
            </ul>
          </div>
        }
      </div>`,
  }),
};

/** `panel-right` is the Details panel, `panel-notebook` the Notebook panel (divider nearer the right edge), at 16 and 24px, in both themes. */
export const PanelIcons: Story = {
  render: () => ({
    props: { themes: Object.values(THEME), names: ['panel-right', 'panel-notebook'] },
    template: `
      <div style="display: flex; gap: 1.5rem">
        @for (theme of themes; track theme) {
          <div [attr.${THEME_ATTRIBUTE}]="theme" style="display: grid; gap: 1rem; padding: 1.5rem; color: var(--text); background: var(--bg)">
            @for (name of names; track name) {
              <div style="display: flex; align-items: center; gap: 1rem">
                <ui-icon [name]="name" [size]="16" />
                <ui-icon [name]="name" [size]="24" />
                <code>{{ name }}</code>
              </div>
            }
          </div>
        }
      </div>`,
  }),
};
