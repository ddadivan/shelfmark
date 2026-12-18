import type { HttpInterceptorFn } from '@angular/common/http';
import { mockApiInterceptor } from './mock-api.interceptor';

/** The `mock` build (`npm run extension:mock`): every API call is answered from fixtures. */
export const MOCK_INTERCEPTORS: HttpInterceptorFn[] = [mockApiInterceptor];
