import { signal } from '@angular/core';
import type { Meta, StoryObj } from '@storybook/angular-vite';
import { THEME, THEME_ATTRIBUTE } from '../../models/theme';
import { ButtonComponent } from '../button/button.component';
import { SelectionToolbarComponent } from '../selection-toolbar/selection-toolbar.component';
import type { SelectionToolbarAnchor } from '../selection-toolbar/models/selection-toolbar-anchor.interface';
import type { ReaderMarginNote } from './models/reader-margin-note.interface';
import type { ReaderMark } from './models/reader-mark.interface';
import { readerViewText } from './reader-text';
import { READER_FONT } from './models/reader-font.const';
import { READER_LINE_WIDTH } from './models/reader-line-width.const';
import { READER_LINE_SPACING } from './models/reader-line-spacing.const';
import { READER_TEXT_SIZE } from './models/reader-text-size.const';
import { READER_THEME } from './models/reader-theme.const';
import { READER_VIEW_BLOCK } from './models/reader-block-kind.const';
import type { ReaderViewBlock } from './models/reader-view-block.interface';
import type { ReaderViewSpan } from './models/reader-view-span.interface';
import { ReaderComponent } from './reader.component';

const span = (text: string, extra: Partial<ReaderViewSpan> = {}): ReaderViewSpan => ({
  text,
  href: null,
  code: false,
  emphasis: false,
  strong: false,
  ...extra,
});

const BLOCKS: ReaderViewBlock[] = [
  {
    kind: READER_VIEW_BLOCK.Paragraph,
    text: 'Zoneless change detection lets an Angular app update the screen without zone.js. Changes come from signals and explicit events instead of patching every browser API.',
  },
  { kind: READER_VIEW_BLOCK.Heading, text: 'What you gain', level: 2 },
  {
    kind: READER_VIEW_BLOCK.Paragraph,
    text: 'Smaller bundles, cleaner stack traces and fewer surprise renders.',
  },
  {
    kind: READER_VIEW_BLOCK.List,
    text: '',
    items: [
      { spans: [span('Move component state to signals.')], items: [] },
      { spans: [span('Check third-party libraries that expect zone.js.')], items: [] },
    ],
  },
  {
    kind: READER_VIEW_BLOCK.Quote,
    text: 'Start with a leaf feature, measure, then move inward.',
  },
  { kind: READER_VIEW_BLOCK.Code, text: 'provideZonelessChangeDetection()' },
];

/** Every block kind and inline span a real page gives: the Reader of a docs article. */
const RICH_BLOCKS: ReaderViewBlock[] = [
  {
    kind: READER_VIEW_BLOCK.Paragraph,
    text: '',
    spans: [
      span('A '),
      span('Resource', { href: 'https://angular.dev/api/core/Resource', code: true }),
      span(' gives you a way to bring async data into signal code, '),
      span('without', { emphasis: true }),
      span(' leaving the '),
      span('reactive graph', { strong: true }),
      span('. See the '),
      span('guide', { href: 'https://angular.dev/guide/signals' }),
      span('.'),
    ],
  },
  { kind: READER_VIEW_BLOCK.Heading, text: 'Resource loaders', level: 2 },
  {
    kind: READER_VIEW_BLOCK.Note,
    text: 'resourceFromSnapshots is experimental. It is ready for you to try, but it might change.',
    label: 'Important',
  },
  { kind: READER_VIEW_BLOCK.Heading, text: 'Streaming resources', level: 3 },
  {
    kind: READER_VIEW_BLOCK.Code,
    language: 'typescript',
    text: 'const userResource = resource({\n  params: () => ({ id: userId() }),\n  loader: ({ params }) => fetchUser(params),\n});',
  },
  {
    kind: READER_VIEW_BLOCK.List,
    text: '',
    ordered: true,
    items: [
      {
        spans: [span('Create the resource')],
        items: [
          { spans: [span('Pass '), span('params', { code: true })], items: [] },
          { spans: [span('Pass a loader')], items: [] },
        ],
      },
      { spans: [span('Read '), span('value()', { code: true })], items: [] },
    ],
  },
  { kind: READER_VIEW_BLOCK.Heading, text: 'Properties', level: 4 },
  {
    kind: READER_VIEW_BLOCK.Table,
    text: '',
    header: true,
    rows: [
      ['Property', 'Description'],
      ['params', "The value of the resource's params computation."],
      ['previous', 'An object with the previous status.'],
    ],
  },
  {
    kind: READER_VIEW_BLOCK.Image,
    text: 'Figure 1: the status of a resource over time',
    alt: 'A diagram of resource statuses',
    imageUrl: 'https://angular.dev/assets/images/resource.png',
  },
  { kind: READER_VIEW_BLOCK.Quote, text: 'Async data is just state that has not arrived yet.' },
];

const meta: Meta<ReaderComponent> = {
  title: 'Components/Reader',
  component: ReaderComponent,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'An article as clean text (Shelf ReaderView): a 2px progress line, the site, the title in the reading font, ' +
          'author, date and reading time, the summary slot, then typed blocks rendered as text, never HTML. The host ' +
          'scrolls and emits `progressed`. Reading settings: `textSize` (14 to 24px), `font`, `lineSpacing`, ' +
          '`width` and `theme` (Light, Sepia, Dark, Black: fixed palettes; none follows the app theme).',
      },
    },
  },
  argTypes: {
    textSize: {
      control: { type: 'range', min: READER_TEXT_SIZE.Min, max: READER_TEXT_SIZE.Max, step: 1 },
    },
    font: { control: 'inline-radio', options: Object.values(READER_FONT) },
    lineSpacing: { control: 'inline-radio', options: Object.values(READER_LINE_SPACING) },
    width: { control: 'inline-radio', options: Object.values(READER_LINE_WIDTH) },
    theme: { control: 'inline-radio', options: [null, ...Object.values(READER_THEME)] },
  },
  args: {
    site: 'angular.dev',
    faviconLetter: 'a',
    heading: 'Zoneless change detection',
    meta: 'Angular team · 2 Oct 2026 · 5 min read',
    notice: '',
    blocks: BLOCKS,
    openOriginalLabel: 'Open original',
    newTabLabel: '(opens in a new tab)',
    tableLabel: 'Table',
    textSize: READER_TEXT_SIZE.Default,
    font: READER_FONT.Sans,
    lineSpacing: READER_LINE_SPACING.Normal,
    width: READER_LINE_WIDTH.Normal,
    theme: null,
  },
  render: (args) => ({
    props: args,
    template: `
      <ui-reader style="block-size: 32rem" [site]="site" [faviconLetter]="faviconLetter" [heading]="heading"
        [meta]="meta" [notice]="notice" [blocks]="blocks" [textSize]="textSize" [font]="font"
        [openOriginalLabel]="openOriginalLabel" [newTabLabel]="newTabLabel" [tableLabel]="tableLabel"
        [lineSpacing]="lineSpacing" [width]="width" [theme]="theme" />`,
  }),
};

export default meta;
type Story = StoryObj<ReaderComponent>;

export const Default: Story = {};

const ARTICLE_TEXT = readerViewText(BLOCKS).text;
const range = (needle: string): { start: number; end: number } => ({
  start: ARTICLE_TEXT.indexOf(needle),
  end: ARTICLE_TEXT.indexOf(needle) + needle.length,
});
const MARKS: readonly ReaderMark[] = [
  { id: 'a', ...range('Zoneless change detection lets an Angular app update the screen') },
  { id: 'b', ...range('Smaller bundles, cleaner stack traces'), note: true },
  { id: 'c', ...range('Check third-party libraries that expect zone.js.'), active: true },
];
const NOTES: readonly ReaderMarginNote[] = [
  { id: 'b', blockIndex: 2, text: 'Check this before the migration.' },
];

/**
 * Highlights (Reader next): sage marks over ranges of the article text, one with a note (dotted
 * underline, its note below the block, or in the right margin from 80rem), one in focus (solid
 * underline). The text is unchanged: marks are `<mark>` elements around text runs.
 */
export const WithHighlights: Story = {
  args: { marks: MARKS, notes: NOTES, noteLabel: 'Note' },
  render: (args) => ({
    props: args,
    template: `
      <ui-reader style="block-size: 32rem" [site]="site" [faviconLetter]="faviconLetter" [heading]="heading"
        [meta]="meta" [blocks]="blocks" [marks]="marks" [notes]="notes" [noteLabel]="noteLabel"
        [newTabLabel]="newTabLabel" [openOriginalLabel]="openOriginalLabel" [tableLabel]="tableLabel" />`,
  }),
};

/**
 * Highlights in the Sepia and Black Reader themes: their own fill, text and underline colours
 * (`reader-*-highlight-*`); a plain mark is underlined solid, one with a note dotted and thicker,
 * the one in focus is 2px thick. Switch the Storybook theme for light and dark.
 */
export const HighlightsSepiaAndBlack: Story = {
  args: { marks: MARKS, notes: NOTES, noteLabel: 'Note' },
  render: (args) => ({
    props: {
      ...args,
      themes: [READER_THEME.Light, READER_THEME.Sepia, READER_THEME.Dark, READER_THEME.Black],
    },
    template: `
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; padding: 1rem">
        @for (theme of themes; track theme) {
          <ui-reader style="block-size: 32rem" [theme]="theme" [site]="site" [faviconLetter]="faviconLetter"
            [heading]="heading + ' (' + theme + ')'" [meta]="meta" [blocks]="blocks" [marks]="marks"
            [notes]="notes" [noteLabel]="noteLabel" [newTabLabel]="newTabLabel"
            [openOriginalLabel]="openOriginalLabel" [tableLabel]="tableLabel" />
        }
      </div>`,
  }),
};

/** A wide reader (80rem and up): the note hangs in the right margin beside its block. */
export const MarginNote: Story = {
  ...WithHighlights,
  parameters: { layout: 'fullscreen', viewport: { defaultViewport: 'desktop' } },
  render: (args) => ({
    props: args,
    template: `
      <div style="inline-size: 90rem">
        <ui-reader style="block-size: 28rem" [site]="site" [faviconLetter]="faviconLetter" [heading]="heading"
          [meta]="meta" [blocks]="blocks" [marks]="marks" [notes]="notes" [noteLabel]="noteLabel" />
      </div>`,
  }),
};

/**
 * Select text: the reader reports the selection once the pointer is up and the toolbar floats
 * above it (below when there is no room). Click a mark to see `markActivated`. Esc closes the
 * toolbar. Interaction: the toolbar is `ui-selection-toolbar`.
 */
export const SelectionAndToolbar: Story = {
  args: { marks: MARKS, notes: NOTES, noteLabel: 'Note' },
  render: (args) => ({
    props: { ...args, anchor: signal<SelectionToolbarAnchor | null>(null), last: signal('') },
    moduleMetadata: { imports: [SelectionToolbarComponent] },
    template: `
      <ui-reader style="block-size: 32rem" [site]="site" [faviconLetter]="faviconLetter" [heading]="heading"
        [meta]="meta" [blocks]="blocks" [marks]="marks" [notes]="notes" [noteLabel]="noteLabel"
        (selected)="anchor.set($event.rect); last.set($event.start + '-' + $event.end + ': ' + $event.text)"
        (selectionCleared)="anchor.set(null)"
        (markActivated)="last.set('mark ' + $event.id)" />
      @if (anchor(); as rect) {
        <ui-selection-toolbar [anchor]="rect" ariaLabel="Selection" highlightLabel="Highlight"
          noteLabel="Note" askLabel="Ask" copyLabel="Copy"
          (highlightRequested)="last.set('highlight')" (dismissed)="anchor.set(null)" />
      }
      <p role="status" style="padding: 0.5rem 1rem; color: var(--text-muted)">{{ last() }}</p>`,
  }),
};

/** A cited block flashes sage once (reduced motion: no flash). */
export const FlashABlock: Story = {
  render: (args) => ({
    props: args,
    moduleMetadata: { imports: [ButtonComponent] },
    template: `
      <ui-button style="margin: 0.5rem 1rem" variant="secondary" size="sm" (click)="reader.flash(3)">Flash the list</ui-button>
      <ui-reader #reader style="block-size: 28rem" [site]="site" [faviconLetter]="faviconLetter"
        [heading]="heading" [meta]="meta" [blocks]="blocks" />`,
  }),
};

/** The Notebook path: scroll to a highlight deep in the article by offset or by id (reduced motion: instant). */
export const ScrollToHighlight: Story = {
  render: (args) => ({
    props: {
      ...args,
      marks: [{ id: 'c', ...range('Check third-party libraries that expect zone.js.') }],
      offset: ARTICLE_TEXT.indexOf('Check third-party'),
    },
    moduleMetadata: { imports: [ButtonComponent] },
    template: `
      <ui-button style="margin: 0.5rem 1rem" variant="secondary" size="sm" (click)="reader.scrollToMark('c')">Go to highlight</ui-button>
      <ui-button style="margin: 0.5rem 1rem" variant="secondary" size="sm" (click)="reader.scrollToOffset(offset)">Go to the offset</ui-button>
      <ui-reader #reader style="block-size: 24rem" [site]="site" [faviconLetter]="faviconLetter"
        [heading]="heading" [meta]="meta" [blocks]="blocks" [marks]="marks" />`,
  }),
};

/** A docs article: inline code, links, emphasis, a callout, nested lists, code with its language, a table and a figure placeholder. */
export const RichArticle: Story = {
  args: { heading: 'Async reactivity with resources', blocks: RICH_BLOCKS },
  render: (args) => ({
    props: args,
    template: `
      <ui-reader style="block-size: 40rem" [site]="site" [faviconLetter]="faviconLetter" [heading]="heading"
        [meta]="meta" [blocks]="blocks" [openOriginalLabel]="openOriginalLabel"
        [newTabLabel]="newTabLabel" [tableLabel]="tableLabel" />`,
  }),
};

/** The same article in Sepia and Black. */
export const RichSepiaAndBlack: Story = {
  args: { heading: 'Async reactivity with resources', blocks: RICH_BLOCKS },
  render: (args) => ({
    props: { ...args, themes: [READER_THEME.Sepia, READER_THEME.Black] },
    template: `
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; padding: 1rem">
        @for (theme of themes; track theme) {
          <ui-reader style="block-size: 36rem" [theme]="theme" [site]="site" [faviconLetter]="faviconLetter"
            [heading]="heading + ' (' + theme + ')'" [meta]="meta" [blocks]="blocks"
            [openOriginalLabel]="openOriginalLabel" [newTabLabel]="newTabLabel" [tableLabel]="tableLabel + ' (' + theme + ')'" />
        }
      </div>`,
  }),
};

/** The Sepia theme with the serif font, 20px text and relaxed spacing. */
export const SepiaSerif: Story = {
  args: {
    theme: READER_THEME.Sepia,
    font: READER_FONT.Serif,
    textSize: 20,
    lineSpacing: READER_LINE_SPACING.Relaxed,
  },
};

/** The Black theme (OLED), narrow lines and compact spacing. */
export const BlackNarrow: Story = {
  args: {
    theme: READER_THEME.Black,
    width: READER_LINE_WIDTH.Narrow,
    lineSpacing: READER_LINE_SPACING.Compact,
  },
};

/** A page without article text: the notice, no meta and no blocks. */
export const NoArticle: Story = {
  args: {
    notice:
      'This page has no article text. Reader shows the picture, what the page says about itself and your note.',
    meta: '',
    blocks: [],
  },
};

/**
 * In both app themes: following the app, then the four fixed Reader themes (they never change).
 * Each reader is a region named by its title, so every title says which variant it is.
 */
export const AllVariants: Story = {
  args: { marks: MARKS, notes: NOTES, noteLabel: 'Note' },
  render: (args) => ({
    props: { ...args, themes: Object.values(THEME), readerThemes: Object.values(READER_THEME) },
    template: `
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; padding: 1rem">
        @for (theme of themes; track theme) {
          <div [attr.${THEME_ATTRIBUTE}]="theme" style="background: var(--bg); padding: 1rem">
            <ui-reader style="block-size: 24rem" [site]="site" [faviconLetter]="faviconLetter"
              [heading]="heading + ' (' + theme + ')'" [meta]="meta" [blocks]="blocks"
              [marks]="marks" [notes]="notes" [noteLabel]="noteLabel" />
            @for (readerTheme of readerThemes; track readerTheme) {
              <ui-reader style="block-size: 16rem; margin-block-start: 1rem" [theme]="readerTheme"
                [site]="site" [faviconLetter]="faviconLetter" [heading]="heading + ' (' + theme + ', ' + readerTheme + ')'"
                [meta]="meta" [blocks]="blocks" [marks]="marks" />
            }
          </div>
        }
      </div>`,
  }),
};
