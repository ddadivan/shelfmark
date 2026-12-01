import { HttpErrorResponse } from '@angular/common/http';
import { HIGHLIGHT_ERROR_MESSAGE } from '@shelfmark/contracts';
import { mockHttpError } from '../../../../core/api/mock-http-error';
import { highlightErrorKey } from './highlight-error-key';

describe('highlightErrorKey', () => {
  it('maps the API messages to a toast text', () => {
    expect(highlightErrorKey(mockHttpError(409, HIGHLIGHT_ERROR_MESSAGE.Stale))).toBe(
      'highlights.error.stale',
    );
    expect(highlightErrorKey(mockHttpError(409, HIGHLIGHT_ERROR_MESSAGE.Overlap))).toBe(
      'highlights.error.overlap',
    );
    expect(highlightErrorKey(mockHttpError(409, HIGHLIGHT_ERROR_MESSAGE.NoCopy))).toBe(
      'highlights.error.noCopy',
    );
    expect(highlightErrorKey(mockHttpError(409, HIGHLIGHT_ERROR_MESSAGE.PerLink))).toBe(
      'highlights.error.limit',
    );
  });

  it('falls back to a general text', () => {
    expect(highlightErrorKey(new HttpErrorResponse({ status: 500 }))).toBe(
      'highlights.error.failed',
    );
    expect(highlightErrorKey(new Error('x'))).toBe('highlights.error.failed');
  });
});
