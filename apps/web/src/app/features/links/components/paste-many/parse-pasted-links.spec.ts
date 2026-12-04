import { LINK_LIMIT } from '@shelfmark/contracts';
import { PASTE_LIMIT } from './models/paste-limits.const';
import { parsePastedLinks } from './parse-pasted-links';

describe('parsePastedLinks', () => {
  it('reads the mockup paste: one link per line, bare domains get https, a note is skipped', () => {
    const paste = [
      'youtube.com/watch?v=signals-deep-dive',
      'https://angular.dev/guide/forms/signals',
      'dev.to/ngrx/signalstore-testing',
      'https://youtube.com/watch?v=ng22-signal-forms',
      'remember to check the RFC',
    ].join('\n');

    expect(parsePastedLinks(paste)).toEqual({
      links: [
        'https://youtube.com/watch?v=signals-deep-dive',
        'https://angular.dev/guide/forms/signals',
        'https://dev.to/ngrx/signalstore-testing',
        'https://youtube.com/watch?v=ng22-signal-forms',
      ],
      skipped: ['remember to check the RFC'],
      skippedCount: 1,
      overflow: 0,
      found: 4,
    });
  });

  it('finds links inside a message and drops sentence punctuation', () => {
    const { links, skipped } = parsePastedLinks(
      'Hey, look at https://angular.dev/overview, and also (https://ngrx.io/guide/signals). Thanks!',
    );
    expect(links).toEqual(['https://angular.dev/overview', 'https://ngrx.io/guide/signals']);
    expect(skipped).toEqual([]);
  });

  it.each([
    ['a period', 'See https://a.test/page.', 'https://a.test/page'],
    ['a question mark', 'Seen https://a.test/x?', 'https://a.test/x'],
    ['quotes', '"https://a.test/q"', 'https://a.test/q'],
    ['curly quotes', '“https://a.test/q”', 'https://a.test/q'],
    ['angle brackets', '<https://a.test/x>', 'https://a.test/x'],
    ['a markdown link', '[docs](https://a.test/docs)', 'https://a.test/docs'],
    ['a list bullet', '- https://a.test/item', 'https://a.test/item'],
    ['a numbered list', '1. dev.to/a/b', 'https://dev.to/a/b'],
    ['bold markdown', '**https://a.test/b**', 'https://a.test/b'],
  ])('handles %s', (_name, text, link) => {
    expect(parsePastedLinks(text).links).toEqual([link]);
  });

  it('keeps balanced parentheses that belong to the path', () => {
    expect(
      parsePastedLinks('Read https://en.wikipedia.org/wiki/Angular_(web_framework) first').links,
    ).toEqual(['https://en.wikipedia.org/wiki/Angular_(web_framework)']);
  });

  it('keeps query strings, fragments, ports and http', () => {
    expect(
      parsePastedLinks('http://a.test:8080/p?q=1&r=2#top https://b.test/#/route').links,
    ).toEqual(['http://a.test:8080/p?q=1&r=2#top', 'https://b.test/#/route']);
  });

  it('accepts www hosts without a path and bare domains with one', () => {
    expect(parsePastedLinks('www.example.com and example.org/page').links).toEqual([
      'https://www.example.com',
      'https://example.org/page',
    ]);
  });

  it('takes a bare domain alone on its line as https:// (#405)', () => {
    expect(
      parsePastedLinks('example.com\n  sub.example.co.uk  \nexample.org.\nexample.net:8080').links,
    ).toEqual([
      'https://example.com',
      'https://sub.example.co.uk',
      'https://example.org',
      'https://example.net:8080',
    ]);
  });

  it.each([
    ['a file name alone on its line', 'README.md'],
    ['a library name alone on its line', 'Node.js'],
    ['an abbreviation', 'e.g. this'],
    ['a version number', 'v1.2.3 is out'],
    ['a file name', 'notes.txt'],
    ['an email address', 'mail me at dev@example.com'],
    ['a javascript: URL', 'javascript:alert(1)'],
    ['a data: URL', 'data:text/html,hi'],
    ['an ftp URL', 'ftp://files.test/a'],
    ['a URL with credentials', 'https://user:pw@a.test/'],
    ['plain words', 'remember to check the RFC'],
  ])('does not take %s for a link', (_name, text) => {
    const parsed = parsePastedLinks(text);
    expect(parsed.links).toEqual([]);
    expect(parsed.skipped).toEqual([text]);
  });

  it('takes a bare domain with a known zone inside a sentence for a link (author, Dec 4)', () => {
    expect(parsePastedLinks('see example.com later').links).toEqual(['https://example.com']);
    expect(parsePastedLinks('1. Libraries.dev\n3. 21st.dev and lnkd.in').links).toEqual([
      'https://libraries.dev',
      'https://21st.dev',
      'https://lnkd.in',
    ]);
  });

  it.each([
    ['a library name in a sentence', 'built with Next.js and Vue.js'],
    ['a file name in a sentence', 'open README.md or notes.txt'],
    ['an unknown zone', 'the shadcn.ui kit'],
    ['an upper-case zone glued to a sentence', 'the end.It was fine'],
    ['a script name', 'run install.sh then libc.so'],
    ['a method call', 'call client.dev() or api.com(1)'],
    ['an assignment', 'set config.dev = true;'],
    ['a member of this', 'read this.app here'],
    [
      'a member of self, window, document or globalThis',
      'self.app window.dev document.com globalThis.io',
    ],
    ['an English word zone glued to a sentence', 'ok.so we go up.to the store.info'],
  ])('keeps %s as text', (_name, text) => {
    expect(parsePastedLinks(text).links).toEqual([]);
  });

  it('keeps a domain followed by a spaced bracket, a semicolon or a comparison a link', () => {
    expect(
      parsePastedLinks(
        'Libraries.dev (components)\nsee 21st.dev (UI blocks)\ncheck example.com; then\nif a.dev == b',
      ).links,
    ).toEqual([
      'https://libraries.dev',
      'https://21st.dev',
      'https://example.com',
      'https://a.dev',
    ]);
  });

  it('keeps a host alone on its line a link, whatever its zone (#405)', () => {
    expect(parsePastedLinks('example.pl\nhost.cc').links).toEqual([
      'https://example.pl',
      'https://host.cc',
    ]);
  });

  it('lower-cases only the host of a bare domain, keeping its port and path', () => {
    expect(parsePastedLinks('Libraries.dev:8080/A/B and WWW.Example.COM').links).toEqual([
      'https://libraries.dev:8080/A/B',
      'https://www.example.com',
    ]);
  });

  it('counts the same domain written as a name and as a URL once', () => {
    expect(
      parsePastedLinks('1. Libraries.dev\n[https://libraries.dev](https://libraries.dev)').links,
    ).toEqual(['https://libraries.dev']);
  });

  it('counts every line without a link, past the listed ones too', () => {
    const parsed = parsePastedLinks(Array.from({ length: 130 }, (_, i) => `note ${i}`).join('\n'));
    expect(parsed.skipped).toHaveLength(PASTE_LIMIT.SkippedMax);
    expect(parsed.skippedCount).toBe(130);
  });

  it('collapses the same link written differently (case of host, utm, fragment, trailing slash)', () => {
    const { links, found } = parsePastedLinks(
      [
        'https://Angular.dev/guide/',
        'https://angular.dev/guide?utm_source=x',
        'angular.dev/guide#intro',
        'https://angular.dev/guide',
      ].join('\n'),
    );
    expect(links).toEqual(['https://Angular.dev/guide/']);
    expect(found).toBe(1);
  });

  it('keeps distinct links that only share a host', () => {
    expect(parsePastedLinks('https://a.test/1 https://a.test/2').links).toHaveLength(2);
  });

  it('handles Windows and old Mac line breaks and blank lines', () => {
    const parsed = parsePastedLinks('https://a.test/1\r\n\r\nnote\rhttps://a.test/2\n  \n');
    expect(parsed.links).toEqual(['https://a.test/1', 'https://a.test/2']);
    expect(parsed.skipped).toEqual(['note']);
  });

  it('skips a line only when it has no link at all', () => {
    const parsed = parsePastedLinks('intro text https://a.test/x more text\nno link here');
    expect(parsed.skipped).toEqual(['no link here']);
  });

  it('shortens long skipped lines and lists at most 100 of them', () => {
    const long = 'word '.repeat(40);
    const lines = Array.from({ length: 130 }, (_, i) => `${long}${i}`).join('\n');
    const { skipped } = parsePastedLinks(lines);
    expect(skipped).toHaveLength(PASTE_LIMIT.SkippedMax);
    expect([...skipped[0]]).toHaveLength(PASTE_LIMIT.SkippedLength);
    expect(skipped[0].endsWith('…')).toBe(true);
  });

  it('keeps 100 links and counts the rest as overflow', () => {
    const paste = Array.from({ length: 130 }, (_, i) => `https://many.test/${i}`).join('\n');
    const parsed = parsePastedLinks(paste);
    expect(parsed.links).toHaveLength(LINK_LIMIT.BatchMax);
    expect(parsed.links[99]).toBe('https://many.test/99');
    expect(parsed.overflow).toBe(30);
    expect(parsed.found).toBe(130);
  });

  it('does not count duplicates as overflow', () => {
    const paste = Array.from({ length: 150 }, (_, i) => `https://many.test/${i % 100}`).join('\n');
    expect(parsePastedLinks(paste).overflow).toBe(0);
  });

  it('drops a link longer than the URL limit', () => {
    const parsed = parsePastedLinks(`https://a.test/${'x'.repeat(LINK_LIMIT.UrlMax)}`);
    expect(parsed.links).toEqual([]);
  });

  it('returns nothing for empty text', () => {
    expect(parsePastedLinks('')).toEqual({
      links: [],
      skipped: [],
      skippedCount: 0,
      overflow: 0,
      found: 0,
    });
  });

  it('ignores other schemes: javascript, data, ftp, mailto', () => {
    const parsed = parsePastedLinks(
      [
        'javascript:alert(1)',
        'data:text/html,<b>x</b>',
        'ftp://files.example.org/a',
        'mailto:me@example.org',
      ].join('\n'),
    );
    expect(parsed.links).toEqual([]);
    expect(parsed.skipped).toHaveLength(4);
  });

  it('does not take e-mail addresses, version numbers or file names for links', () => {
    const parsed = parsePastedLinks('write to me@example.org, see v1.2 or readme.md, e.g. later');
    expect(parsed.links).toEqual([]);
    expect(parsed.skipped).toHaveLength(1);
  });

  it('reads links out of Markdown, angle brackets and quotes', () => {
    expect(
      parsePastedLinks(
        '[docs](https://angular.dev/guide) <https://ngrx.io/guide> "https://nx.dev/docs"',
      ).links,
    ).toEqual(['https://angular.dev/guide', 'https://ngrx.io/guide', 'https://nx.dev/docs']);
  });

  it('reads Markdown links whose text is the URL or the bare domain, once each', () => {
    expect(parsePastedLinks('[https://libraries.dev](https://libraries.dev)').links).toEqual([
      'https://libraries.dev',
    ]);
    expect(parsePastedLinks('[lnkd.in/dU7JqNW8](https://lnkd.in/dU7JqNW8)').links).toEqual([
      'https://lnkd.in/dU7JqNW8',
    ]);
    expect(parsePastedLinks('see [https://a.dev/x](https://a.dev/x).').links).toEqual([
      'https://a.dev/x',
    ]);
  });

  it('reads every link of a post copied with Markdown links on their own lines', () => {
    const items: readonly (readonly [string, string, string])[] = [
      [
        'Libraries.dev',
        'Animated bot avatars for React, SwiftUI and React Native.',
        'https://libraries.dev',
      ],
      [
        'shadcn/ui',
        'Accessible components you copy into your repo and own.',
        'https://ui.shadcn.com',
      ],
      ['21st.dev', '12,000+ React and Tailwind components.', 'https://21st.dev'],
      [
        'Animate UI',
        'Animated primitives for Radix, Base UI and React Aria.',
        'https://animate-ui.com',
      ],
      ['Magic UI', 'Animated components and landing page templates.', 'https://magicui.design'],
      [
        'Aceternity UI',
        '200+ copy-paste components built on Tailwind and Motion.',
        'https://ui.aceternity.com',
      ],
      ['React Bits', 'Free, open source animated text and backgrounds.', 'https://reactbits.dev'],
      [
        'Motion Primitives',
        'Open source kit for React, Next.js and Tailwind.',
        'https://lnkd.in/dU7JqNW8',
      ],
      ['Cult UI', 'Open source shadcn components and full templates.', 'https://cult-ui.com'],
      ['affectUI', 'React components and screens for AI products.', 'https://affectui.com'],
    ];
    const post = [
      '10 UI libraries that kill sloppy UI:',
      '',
      ...items.flatMap(([name, text, url], i) => [
        `${i + 1}. ${name}`,
        text,
        i === 7 ? `[${url.replace('https://', '')}](${url})` : `[${url}](${url})`,
        '',
      ]),
    ].join('\n');
    expect(parsePastedLinks(post).links).toEqual(items.map(([, , url]) => url));
  });

  it('reads bulleted and numbered lists', () => {
    expect(
      parsePastedLinks(
        '- dev.to/a/b\n* https://example.org/c\n1. www.example.com\n2) example.net/d',
      ).links,
    ).toEqual([
      'https://dev.to/a/b',
      'https://example.org/c',
      'https://www.example.com',
      'https://example.net/d',
    ]);
  });

  it('drops links with a user name or password', () => {
    expect(parsePastedLinks('https://user:secret@example.org/a').links).toEqual([]);
  });

  it('takes an upper-case scheme as it is', () => {
    expect(parsePastedLinks('HTTPS://Example.org/Path').links).toEqual([
      'HTTPS://Example.org/Path',
    ]);
  });

  it('drops a trailing ellipsis and question mark of the sentence', () => {
    expect(
      parsePastedLinks('have you read https://example.org/a? and example.org/b...').links,
    ).toEqual(['https://example.org/a', 'https://example.org/b']);
  });

  it('keeps the first spelling of a link pasted twice and counts it once', () => {
    const parsed = parsePastedLinks('example.org/a\nhttps://example.org/a\nhttp://example.org/a');
    expect(parsed.links[0]).toBe('https://example.org/a');
    expect(parsed.found).toBe(parsed.links.length);
  });

  it('reads only the start of a huge paste', () => {
    const parsed = parsePastedLinks(`${' '.repeat(600_000)}https://late.example/a`);
    expect(parsed.links).toEqual([]);
  });

  it('finds several links on one line separated by commas or spaces', () => {
    expect(parsePastedLinks('https://a.test/1,https://a.test/2 dev.to/x/y').links).toEqual([
      'https://a.test/1',
      'https://a.test/2',
      'https://dev.to/x/y',
    ]);
  });

  it('finds a link glued to the end of a sentence (`word.https://…`)', () => {
    expect(parsePastedLinks('React Native.https://libraries.dev').links).toEqual([
      'https://libraries.dev',
    ]);
    expect(
      parsePastedLinks('own.https://ui.shadcn.com and Tailwind.http://a.test/x').links,
    ).toEqual(['https://ui.shadcn.com', 'http://a.test/x']);
    expect(parsePastedLinks('Hi.HTTPS://X.ORG/a').links).toEqual(['HTTPS://X.ORG/a']);
    expect(parsePastedLinks('end.https://a.dev,https://b.dev').links).toEqual([
      'https://a.dev',
      'https://b.dev',
    ]);
    expect(parsePastedLinks('see example.com.https://x.org').links).toEqual([
      'https://example.com',
      'https://x.org',
    ]);
  });

  it('stays fast on a long word glued to a scheme', () => {
    const started = Date.now();
    const parsed = parsePastedLinks(`a.${'a'.repeat(200_000)}://x`);
    expect(Date.now() - started).toBeLessThan(500);
    expect(parsed.links).toEqual([]);
  });

  it('reads every link of a social post list where links are glued to the sentences', () => {
    const post = [
      '10 UI libraries that kill sloppy UI:',
      '',
      '1. Libraries.dev Animated bot avatars, thinking indicators, voice visualizers and on-device ML models for React, SwiftUI and React Native.https://libraries.dev',
      '2. shadcn/ui Accessible components you copy into your repo and own.https://ui.shadcn.com',
      '3. 21st.dev 12,000+ React and Tailwind components. One command installs them, for you or your AI agent.https://21st.dev',
      '4. Animate UI Animated primitives for Radix, Base UI and React Aria. Swap the import and your shadcn components animate.https://animate-ui.com',
      '5. Magic UI Animated components and landing page templates.https://magicui.design',
      '6. Aceternity UI 200+ copy-paste components, blocks and landing templates built on Tailwind and Motion.https://ui.aceternity.com',
      '7. React Bits Free, open source animated text, backgrounds and interactive cards.https://reactbits.dev',
      '8. Motion Primitives Open source kit for animated interfaces in React, Next.js and Tailwind.https://lnkd.in/dU7JqNW8',
      '9. Cult UI Open source shadcn components, animated blocks and full templates.https://cult-ui.com',
      '10. affectUI React components and screens for AI products. One file each, no dependencies. Claude, Cursor or v0 can add them for you. https://affectui.com',
    ].join('\n');
    const parsed = parsePastedLinks(post);
    expect(parsed.links).toEqual([
      'https://libraries.dev',
      'https://ui.shadcn.com',
      'https://21st.dev',
      'https://animate-ui.com',
      'https://magicui.design',
      'https://ui.aceternity.com',
      'https://reactbits.dev',
      'https://lnkd.in/dU7JqNW8',
      'https://cult-ui.com',
      'https://affectui.com',
    ]);
    expect(parsed.skipped).toEqual(['10 UI libraries that kill sloppy UI:']);
  });
});
