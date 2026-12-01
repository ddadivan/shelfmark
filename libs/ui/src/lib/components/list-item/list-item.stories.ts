import { signal } from '@angular/core';
import type { Meta, StoryObj } from '@storybook/angular-vite';
import { moduleMetadata } from '@storybook/angular-vite';
import { ButtonComponent } from '../button/button.component';
import { CARD_STORY_IMAGE } from '../card/stories/card-story-image.const';
import { ChipComponent } from '../chip/chip.component';
import { FaviconComponent } from '../favicon/favicon.component';
import { MenuItemComponent } from '../menu/menu-item/menu-item.component';
import { MenuSeparatorComponent } from '../menu/menu-separator/menu-separator.component';
import { MenuTriggerDirective } from '../../directives/menu-trigger/menu-trigger.directive';
import { MenuComponent } from '../menu/menu.component';
import { SkeletonComponent } from '../skeleton/skeleton.component';
import { ListItemComponent } from './list-item.component';
import { BUTTON_SIZE, BUTTON_VARIANT } from '../button';
import { CHIP_VARIANT } from '../chip';
import { THEME, THEME_ATTRIBUTE } from '../../models/theme';
import { SKELETON_SHAPE } from '../skeleton';

const meta: Meta<ListItemComponent> = {
  title: 'Components/List item',
  component: ListItemComponent,
  tags: ['autodocs'],
  decorators: [
    moduleMetadata({
      imports: [
        ButtonComponent,
        ChipComponent,
        FaviconComponent,
        MenuComponent,
        MenuItemComponent,
        MenuSeparatorComponent,
        MenuTriggerDirective,
        SkeletonComponent,
      ],
    }),
  ],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'One saved link in the list view and, `compact`, in "Recently opened". Slots: `leading` (a favicon), `title` and `meta` (inside the link), `trailing` (tags, favorite, "..."). ' +
          'The title and meta live in one native link (or button) stretched over the row: one tab stop, nothing nested, and the trailing controls never activate the row. ' +
          'Hover is `surface-hover` (pointer devices only), `selected` is `accent-bg`, focus is the 2px ring, a press plays the ripple (a pressed colour under reduced motion).',
      },
    },
  },
  args: {
    href: 'https://example.com/',
    newTab: true,
    selected: false,
    compact: false,
    tile: false,
    reveal: false,
    thumb: undefined,
    description: 'opens in a new tab',
  },
  argTypes: {
    href: { control: 'text' },
    thumb: { control: 'text' },
  },
};

export default meta;
type Story = StoryObj<ListItemComponent>;

const TITLE = 'Angular 22: everything about Signal Forms in 20 minutes';

/** The full row content shared by the stories. */
const content = (title = TITLE, favorite = false, tags = true) => `
  <ui-favicon slot="leading" [src]="favicon" letter="y" />
  <span slot="title">${title}</span>
  <span slot="meta">youtube.com, in Work / Angular</span>
  ${tags ? `<ui-chip slot="trailing" variant="${CHIP_VARIANT.Tag}">angular</ui-chip>` : ''}
  <ui-button slot="trailing" variant="${BUTTON_VARIANT.Ghost}" size="${BUTTON_SIZE.Sm}" iconOnly
    [iconLeft]="${favorite ? "'star-filled'" : "'star'"}"
    [ariaPressed]="${favorite}"
    ariaLabel="${favorite ? 'Remove from favorites' : 'Add to favorites'}" />
  <ui-button slot="trailing" variant="${BUTTON_VARIANT.Ghost}" size="${BUTTON_SIZE.Sm}" iconOnly iconLeft="more" ariaLabel="More actions" />`;

const rowTemplate = (inner: string) => `
  <div class="cs-list">
    <ui-list-item
      [href]="href" [newTab]="newTab" [selected]="selected" [compact]="compact" [thumb]="thumb"
      [description]="description" [reveal]="reveal">${inner}</ui-list-item>
  </div>`;

const withProps = (args: object) => ({
  ...args,
  favicon: CARD_STORY_IMAGE.Favicon,
});

/** Favicon, title and meta, a tag, the favorite toggle and the "..." trigger. */
export const Default: Story = {
  render: (args) => ({ props: withProps(args), template: rowTemplate(content()) }),
};

/** `selected`: `accent-bg`; `aria-current` on the link. */
export const Selected: Story = {
  args: { selected: true },
  render: (args) => ({ props: withProps(args), template: rowTemplate(content(TITLE, true)) }),
};

/** `compact`: 8px padding and a smaller title; the feature leaves the tags out. */
export const Compact: Story = {
  args: { compact: true },
  render: (args) => ({
    props: withProps(args),
    template: rowTemplate(content('NestJS course for frontend developers', false, false)),
  }),
};

/** `tile`: the link tile of an Ask answer (48 x 36 thumb, 12px title and meta, filled). */
export const Tile: Story = {
  args: { tile: true, thumb: CARD_STORY_IMAGE.Preview },
  render: (args) => ({
    props: withProps(args),
    template: `
      <div class="cs-list" style="max-width: 18rem">
        <ui-list-item [href]="href" [newTab]="newTab" [selected]="selected" tile [thumb]="thumb">
          <span slot="title">1. Optimistic Nihilism</span>
          <span slot="meta">youtube.com · Watch later</span>
        </ui-list-item>
      </div>`,
  }),
};

/**
 * `headline`: the Headlines view row (Shelf LinkRow): 40px, favicon, title in `label`, then the
 * meta as columns (domain, folder, date). Selected is `accent-bg`; the trailing controls show on
 * hover and focus. Rows sit in an L1 panel with hairline dividers.
 */
export const Headline: Story = {
  args: { headline: true, href: undefined },
  render: (args) => ({
    props: withProps(args),
    template: `
      <div class="cs-list" style="max-width: 48rem; overflow: hidden; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-lg)">
        <ui-list-item headline>
          <ui-favicon slot="leading" letter="a" />
          <span slot="title">Angular overview</span>
          <span slot="meta"><span style="inline-size: 11.5rem">angular.dev</span><span style="inline-size: 8rem">Angular</span><span style="inline-size: 4rem; text-align: end">Nov 1</span></span>
          <ui-button slot="trailing" variant="ghost" size="sm" iconLeft="more" iconOnly ariaLabel="More" />
        </ui-list-item>
        <ui-list-item headline selected style="border-block-start: 1px solid var(--line)">
          <ui-favicon slot="leading" letter="s" />
          <span slot="title">Saved article 2, the current one</span>
          <span slot="meta"><span style="inline-size: 11.5rem">site2.example.com</span><span style="inline-size: 8rem">Reading</span><span style="inline-size: 4rem; text-align: end">Oct 31</span></span>
          <ui-button slot="trailing" variant="ghost" size="sm" iconLeft="more" iconOnly ariaLabel="More" />
        </ui-list-item>
      </div>`,
  }),
};

/** A 56 x 40 preview thumb before the text; an empty or failed image shows a picture icon. */
export const WithThumb: Story = {
  args: { thumb: CARD_STORY_IMAGE.Preview },
  render: (args) => ({ props: withProps(args), template: rowTemplate(content()) }),
};

/** No preview (the image fails or is missing): the thumb keeps its box with a picture icon. */
export const ThumbFailed: Story = {
  args: { thumb: CARD_STORY_IMAGE.Broken },
  render: (args) => ({ props: withProps(args), template: rowTemplate(content()) }),
};

/** One-line title and meta are cut with an ellipsis; the trailing controls keep their place. */
export const LongTitle: Story = {
  render: (args) => ({
    props: withProps(args),
    template: rowTemplate(
      content(
        'A very long article title that goes on and on, repeating itself until it must be cut: https://example.com/a/really/long/path/that/never/breaks/anywhere',
      ),
    ),
  }),
};

/** Keyboard focus: one ring around the whole row. */
export const Focus: Story = {
  render: (args) => ({ props: withProps(args), template: rowTemplate(content()) }),
  play: ({ canvasElement }) => {
    canvasElement.querySelector<HTMLElement>('.ui-list-item__link')?.focus();
  },
};

/** Without `href` the activation target is a button; `activated` carries the click. */
export const AsButton: Story = {
  args: { href: undefined, newTab: false, description: undefined },
  render: (args) => ({ props: withProps(args), template: rowTemplate(content()) }),
};

/** The "..." trigger opens a menu; the trailing controls never activate the row. */
export const WithMenu: Story = {
  render: (args) => ({
    props: withProps(args),
    template: `
      <div class="cs-list">
        <ui-list-item [href]="href" [newTab]="newTab" [description]="description">
          <ui-favicon slot="leading" [src]="favicon" letter="y" />
          <span slot="title">${TITLE}</span>
          <span slot="meta">youtube.com, in Work / Angular</span>
          <ui-button slot="trailing" [uiMenuTrigger]="menu" variant="${BUTTON_VARIANT.Ghost}" size="${BUTTON_SIZE.Sm}" iconOnly
            iconLeft="more" ariaLabel="More actions" />
        </ui-list-item>
        <ui-menu #menu align="end" ariaLabel="Link actions">
          <ui-menu-item icon="edit">Edit</ui-menu-item>
          <ui-menu-item icon="folder-move">Move to…</ui-menu-item>
          <ui-menu-separator />
          <ui-menu-item icon="trash" danger>Delete</ui-menu-item>
        </ui-menu>
      </div>`,
  }),
};

/** A phone column (360 px). */
export const Phone: Story = {
  parameters: { viewport: { defaultViewport: 'mobile1' } },
  render: (args) => ({
    props: withProps(args),
    template: `<div class="cs-phone">${rowTemplate(content(TITLE, false, false))}</div>`,
  }),
};

/** Skeleton, then the rows fade in over 200 ms (`reveal`). */
export const Reveal: Story = {
  render: (args) => ({
    props: { ...withProps(args), loaded: signal(false) },
    template: `
      <div class="cs-reveal">
        <ui-button variant="${BUTTON_VARIANT.Secondary}" (click)="loaded.set(!loaded())">
          {{ loaded() ? 'Show skeleton' : 'Load content' }}
        </ui-button>
        <div class="cs-list cs-reveal__stage" [attr.aria-busy]="!loaded()">
          @if (loaded()) {
            <ui-list-item [href]="href" [reveal]="true">${content()}</ui-list-item>
            <ui-list-item [href]="href" [reveal]="true">${content('NestJS course for frontend developers')}</ui-list-item>
          } @else {
            <ui-skeleton shape="${SKELETON_SHAPE.Row}" [count]="2" />
          }
        </div>
      </div>`,
  }),
};

/** Every state in both themes. */
export const AllVariants: Story = {
  render: (args) => ({
    props: {
      ...withProps(args),
      preview: CARD_STORY_IMAGE.Preview,
      themes: Object.values(THEME),
    },
    template: `
      <div class="cs-themes">
        @for (theme of themes; track theme) {
          <div [attr.${THEME_ATTRIBUTE}]="theme" class="cs-pane">
            <div class="cs-list cs-surface">
              <ui-list-item href="https://example.com/">${content()}</ui-list-item>
              <ui-list-item href="https://example.com/" highlight="The address still works, but the page now says something else" [highlightCount]="3" highlightLabel="3 highlights">${content('With highlights')}</ui-list-item>
              <ui-list-item href="https://example.com/" highlight="One obvious action per screen beats five equal ones." [highlightCount]="1" highlightLabel="1 highlight">${content('With one highlight')}</ui-list-item>
              <ui-list-item headline [highlightCount]="3" highlightLabel="3 highlights">
                <ui-favicon slot="leading" letter="s" />
                <span slot="title">Headline with highlights</span>
                <span slot="meta"><span>Oct 14</span></span>
              </ui-list-item>
              <ui-list-item href="https://example.com/" [selected]="true">${content('Selected row', true)}</ui-list-item>
              <ui-list-item href="https://example.com/" [thumb]="preview">${content('With a preview thumb')}</ui-list-item>
              <ui-list-item href="https://example.com/" thumb="">${content('Missing preview')}</ui-list-item>
              <ui-list-item href="https://example.com/" [compact]="true">${content('Compact row', false, false)}</ui-list-item>
              <ui-list-item href="https://example.com/">${content(
                'A very long article title that goes on and on, repeating itself until it must be cut with an ellipsis',
              )}</ui-list-item>
            </div>
          </div>
        }
      </div>`,
  }),
};
