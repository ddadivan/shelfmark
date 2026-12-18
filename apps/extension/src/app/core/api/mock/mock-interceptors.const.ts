import type { HttpInterceptorFn } from '@angular/common/http';

/**
 * Interceptors that answer the API from fixtures. Empty in every real build; the `mock` build
 * configuration swaps this file for `mock-interceptors.mock.const.ts` (project.json `fileReplacements`).
 */
export const MOCK_INTERCEPTORS: HttpInterceptorFn[] = [];
