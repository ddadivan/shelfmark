import { moduleMetadata, type Meta, type StoryObj } from '@storybook/angular-vite';
import { ButtonComponent } from '../button/button.component';
import { ICON_NAMES } from '../icon/models/icon-names.const';
import { NoticeComponent } from './notice.component';
import { THEME, THEME_ATTRIBUTE } from '../../models/theme';
import { NOTICE_KIND } from './models/notice-kind.const';

const meta: Meta<NoticeComponent> = {
  title: 'Components/Notice',
  component: NoticeComponent,
  tags: ['autodocs'],
  decorators: [moduleMetadata({ imports: [ButtonComponent] })],
  args: { kind: NOTICE_KIND.Warning },
  argTypes: {
    kind: { control: 'inline-radio', options: Object.values(NOTICE_KIND) },
    icon: { control: 'select', options: [undefined, ...ICON_NAMES] },
  },
  render: (args) => ({
    props: args,
    template: `<ui-notice [kind]="kind" [icon]="icon">You already saved this link.</ui-notice>`,
  }),
};

export default meta;
type Story = StoryObj<NoticeComponent>;

/** Polite `role="status"`. */
export const Warning: Story = {};

/** Assertive `role="alert"`. */
export const Danger: Story = {
  args: { kind: NOTICE_KIND.Danger },
  render: (args) => ({
    props: args,
    template: `<ui-notice [kind]="kind" [icon]="icon">We could not load a preview for this link.</ui-notice>`,
  }),
};

export const WithLink: Story = {
  render: (args) => ({
    props: args,
    template: `<ui-notice [kind]="kind" [icon]="icon">You already saved this link. <a href="#open">Open it</a></ui-notice>`,
  }),
};

/** Accent tint, polite `role="status"`. */
export const Info: Story = {
  args: { kind: NOTICE_KIND.Info },
  render: (args) => ({
    props: args,
    template: `<ui-notice [kind]="kind" [icon]="icon">Links are saved to your library.</ui-notice>`,
  }),
};

/** Several lines: the icon stays on the first line (the paste-many lines without a link). */
export const Multiline: Story = {
  render: (args) => ({
    props: args,
    template: `<ui-notice [kind]="kind" [icon]="icon" multiline>
      <strong>3 lines of text have no links and are not saved.</strong> Check them if a link is missing.
      <ul style="margin: 0.5rem 0 0; padding: 0; list-style: none">
        <li>“10 UI libraries that kill sloppy UI:”</li>
        <li>“2. shadcn/ui”</li>
        <li>“4. Animate UI”</li>
      </ul>
    </ui-notice>`,
  }),
};

/** Full-width centred strip with a trailing action, as the demo banner. */
export const Banner: Story = {
  parameters: { layout: 'fullscreen' },
  args: { kind: NOTICE_KIND.Info },
  render: (args) => ({
    props: args,
    template: `
      <ui-notice [kind]="kind" [banner]="true">
        <strong>You're in a demo.</strong> Play with everything, this sandbox resets in 23 h.
        <ui-button uiNoticeAction size="sm" href="#sign-in">Sign in to keep your links</ui-button>
      </ui-notice>`,
  }),
};

/** `tip`: a sage note in an article, with the bulb. */
export const Tip: Story = {
  args: { kind: 'tip' },
  render: (args) => ({
    props: args,
    template: `<ui-notice [kind]="kind">Open a link’s menu and choose Rule for this site.</ui-notice>`,
  }),
};

/** `quiet`: the plain row (the Ask limit) with a trailing action. */
export const Quiet: Story = {
  args: { kind: 'quiet', icon: 'bell' },
  render: (args) => ({
    props: args,
    template: `
      <ui-notice [kind]="kind" [icon]="icon">
        You’ve used this month’s questions. Ask again on 1 December; search works as usual.
        <ui-button uiNoticeAction variant="secondary" size="sm">Open search</ui-button>
      </ui-notice>`,
  }),
};

/** `quiet` + `banner`: the Shelf strip (demo, offline) at the top of the app. */
export const Strip: Story = {
  args: { kind: 'quiet', icon: 'user', banner: true },
  render: (args) => ({
    props: args,
    template: `
      <ui-notice [kind]="kind" [icon]="icon" banner>
        <strong>You’re in a demo.</strong> Play with everything; this sandbox resets in 3 hours.
        <ui-button uiNoticeAction variant="primary" size="sm">Sign in with your own account</ui-button>
      </ui-notice>`,
  }),
};

export const CustomIcon: Story = { args: { icon: 'info' } };

/** Both kinds, with and without a link, in both themes. */
export const AllVariants: Story = {
  parameters: { layout: 'padded' },
  render: () => ({
    props: { themes: Object.values(THEME) },
    template: `
      <div class="ds-themes">
        @for (theme of themes; track theme) {
          <div [attr.${THEME_ATTRIBUTE}]="theme" class="ds-pane">
            <div class="ds-stack">
              <ui-notice kind="warning">You already saved this link.</ui-notice>
              <ui-notice kind="warning">You already saved this link. <a href="#open">Open it</a></ui-notice>
              <ui-notice kind="danger">We could not load a preview for this link.</ui-notice>
              <ui-notice kind="danger">The address looks wrong. <a href="#help">Learn more</a></ui-notice>
              <ui-notice kind="info">Links are saved to your library.</ui-notice>
              <ui-notice kind="info" [banner]="true">
                <strong>You're in a demo.</strong> This sandbox resets in 23 h.
                <ui-button uiNoticeAction size="sm" href="#sign-in">Sign in to keep your links</ui-button>
              </ui-notice>
            </div>
          </div>
        }
      </div>`,
  }),
};
