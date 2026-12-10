import type { Meta, StoryObj } from '@storybook/angular-vite';
import { ScrollTopComponent } from './scroll-top.component';
import { THEME, THEME_ATTRIBUTE } from '../../models/theme';

const ROWS = Array.from({ length: 60 }, (_, index) => `Saved link ${index + 1}`);

const meta: Meta<ScrollTopComponent> = {
  title: 'Components/ScrollTop',
  component: ScrollTopComponent,
  tags: ['autodocs'],
  args: { label: 'Back to top', threshold: 1.5, suppressed: false },
  render: (args) => ({
    props: { ...args, rows: ROWS },
    template: `
      <div style="height: 20rem; overflow-y: auto; padding: 1rem; border: 1px solid var(--line-strong)">
        @for (row of rows; track row) {
          <p style="margin: 0 0 0.75rem">{{ row }}</p>
        }
        <ui-scroll-top [label]="label" [threshold]="threshold" [suppressed]="suppressed" />
      </div>`,
  }),
};

export default meta;
type Story = StoryObj<ScrollTopComponent>;

/** Scroll the list down by one and a half of its heights: the button comes up at the bottom end. */
export const Default: Story = {};

/** Shows after a single screen. */
export const LowThreshold: Story = { args: { threshold: 1 } };

/** Both themes, independent of the toolbar. */
export const AllVariants: Story = {
  parameters: { layout: 'padded' },
  render: () => ({
    props: { themes: Object.values(THEME), rows: ROWS },
    template: `
      <div class="ls-themes">
        @for (theme of themes; track theme) {
          <div [attr.${THEME_ATTRIBUTE}]="theme" class="ls-panel"
            style="height: 16rem; overflow-y: auto">
            @for (row of rows; track row) {
              <p style="margin: 0 0 0.75rem">{{ row }}</p>
            }
            <ui-scroll-top label="Back to top" [threshold]="0" />
          </div>
        }
      </div>`,
  }),
};
