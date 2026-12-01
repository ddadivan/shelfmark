import type { Meta, StoryObj } from '@storybook/angular-vite';
import { moduleMetadata } from '@storybook/angular-vite';
import { expect, userEvent, within } from 'storybook/test';
import { THEME, THEME_ATTRIBUTE } from '../../models/theme';
import type { TabItem } from './models/tab-item.interface';
import { TabPanelComponent } from './tab-panel/tab-panel.component';
import { TabsComponent } from './tabs.component';

const NOTEBOOK: readonly TabItem[] = [
  { value: 'highlights', label: 'Highlights', count: 3 },
  { value: 'digest', label: 'Digest' },
  { value: 'ask', label: 'Ask' },
];

const meta: Meta<TabsComponent> = {
  title: 'Components/Tabs',
  component: TabsComponent,
  tags: ['autodocs'],
  decorators: [moduleMetadata({ imports: [TabPanelComponent] })],
  parameters: {
    docs: {
      description: {
        component:
          'Tabs of the Notebook panel (Highlights · Digest · Ask) on the Angular Aria tabs pattern: ' +
          'one tab stop, Left / Right move and select, Home / End jump, panels are `tabpanel`s ' +
          'labelled by their tab. The look is the segmented control (a `surface-hover` track, the ' +
          'selected tab lifted on `surface`); a count shows after the label above 0.',
      },
    },
  },
  args: { items: NOTEBOOK, value: 'highlights', ariaLabel: 'Notebook' },
  render: (args) => ({
    props: args,
    template: `
      <ui-tabs [items]="items" [(value)]="value" [ariaLabel]="ariaLabel">
        <ui-tab-panel value="highlights"><p class="rn-panel">Your highlights of this article.</p></ui-tab-panel>
        <ui-tab-panel value="digest"><p class="rn-panel">A short digest you can edit.</p></ui-tab-panel>
        <ui-tab-panel value="ask"><p class="rn-panel">Ask a question about this article.</p></ui-tab-panel>
      </ui-tabs>`,
  }),
};

export default meta;
type Story = StoryObj<TabsComponent>;

export const Default: Story = {};

export const SecondSelected: Story = { args: { value: 'digest' } };

export const WithDisabledTab: Story = {
  args: {
    items: [
      { value: 'highlights', label: 'Highlights', count: 12 },
      { value: 'digest', label: 'Digest', disabled: true },
      { value: 'ask', label: 'Ask' },
    ],
  },
};

/** Interaction test: Tab enters the list, Right / End / Home / Left move and select. */
export const KeyboardUse: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const tabs = canvas.getAllByRole('tab');
    await userEvent.tab();
    await expect(tabs[0]).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    await expect(tabs[1]).toHaveFocus();
    await expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    await expect(canvas.getByText('A short digest you can edit.')).toBeVisible();
    await userEvent.keyboard('{End}');
    await expect(tabs[2]).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{Home}');
    await expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{ArrowLeft}');
    await expect(tabs[2]).toHaveFocus();
  },
};

/** Both themes, a count and a selected tab. */
export const AllVariants: Story = {
  parameters: { layout: 'padded' },
  render: () => ({
    props: { themes: Object.values(THEME), items: NOTEBOOK },
    template: `
      <div class="rn-themes">
        @for (theme of themes; track theme) {
          <div [attr.${THEME_ATTRIBUTE}]="theme" class="rn-pane">
            <ui-tabs [items]="items" value="highlights" ariaLabel="Notebook">
              <ui-tab-panel value="highlights"><p class="rn-panel">Highlights</p></ui-tab-panel>
              <ui-tab-panel value="digest"><p class="rn-panel">Digest</p></ui-tab-panel>
              <ui-tab-panel value="ask"><p class="rn-panel">Ask</p></ui-tab-panel>
            </ui-tabs>
            <ui-tabs [items]="items" value="ask" ariaLabel="Notebook, Ask selected">
              <ui-tab-panel value="highlights"><p class="rn-panel">Highlights</p></ui-tab-panel>
              <ui-tab-panel value="digest"><p class="rn-panel">Digest</p></ui-tab-panel>
              <ui-tab-panel value="ask"><p class="rn-panel">Ask</p></ui-tab-panel>
            </ui-tabs>
          </div>
        }
      </div>`,
  }),
};
