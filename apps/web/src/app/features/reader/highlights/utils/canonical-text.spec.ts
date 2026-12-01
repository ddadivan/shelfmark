import { Injector } from '@angular/core';
import { LINK_KIND, readerArticleText } from '@shelfmark/contracts';
import { readerViewText } from '@shelfmark/ui';
import { MockLibraryData } from '../../../links/mock/mock-library-data';
import { mockReaderArticle } from '../../mock/mock-reader-article';

describe('canonical text', () => {
  it('is the text ui-reader paints from, on every mock article', () => {
    // The highlight offsets come from the contracts' text and the marks are painted into the
    // reader's own copy of the rules: they must agree on the real pages of the mock library.
    const library = Injector.create({ providers: [MockLibraryData] }).get(MockLibraryData);
    const articles = library.links
      .filter((link) => link.kind === LINK_KIND.Article)
      .map((link) => mockReaderArticle(link))
      .filter((article) => article !== null);
    expect(articles.length).toBeGreaterThan(2);
    for (const article of articles) {
      expect(readerViewText(article.blocks).text).toBe(readerArticleText(article).text);
    }
  });
});
