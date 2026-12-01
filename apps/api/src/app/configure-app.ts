import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ThrottlerStorage } from '@nestjs/throttler';
import helmet from 'helmet';
import { createFeedbackScreenshotBodyParser } from '../feedback/feedback-screenshot-body-parser';
import { createImportGroupsBodyParser } from '../imports/import-groups-body-parser';
import { mcpBodyParser } from '../mcp/mcp-body-parser';
import { authAllowListMiddleware } from '../auth/auth-allow-list.middleware';
import { AllExceptionsFilter } from '../common/errors/all-exceptions.filter';
import { createAuthRateLimitMiddleware } from '../common/rate-limit/auth-rate-limit.middleware';
import { RATE_LIMIT } from '../common/rate-limit/models/rate-limit.const';
import { shouldTrustProxyHeaders } from '../common/rate-limit/rate-limit-options';
import {
  PUBLIC_HIGHLIGHTS_MOUNT,
  publicHighlightsHeadersMiddleware,
} from '../shares/link-shares/public-highlights-headers.middleware';
import { requestIdMiddleware } from '../common/request-id/request-id.middleware';
import type { ConfigureAppOptions } from './configure-app-options.interface';
import { API_GLOBAL_PREFIX } from './models/api-global-prefix.const';

/** Shared setup for the real server, tests and the future Vercel handler. */
export function configureApp(app: NestExpressApplication, options: ConfigureAppOptions): void {
  // First in the stack so every response, including parser errors, has a request id.
  app.use(requestIdMiddleware);
  // Shared highlights pages are never indexed or stored, whatever the answer (ADR 0063), 429 included.
  app.use(PUBLIC_HIGHLIGHTS_MOUNT, publicHighlightsHeadersMiddleware);
  app.use(
    // Nothing the API serves may be framed, not even by our own origin (#553, ADR 0059): a page in
    // the link preview's sandboxed frame could otherwise navigate itself to API HTML (Swagger) and
    // run same-origin with Shelfmark.
    options.isProduction
      ? helmet({
          contentSecurityPolicy: {
            useDefaults: true,
            directives: { 'frame-ancestors': ["'none'"] },
          },
          frameguard: { action: 'deny' },
        })
      : helmet({
          // Plain http://localhost in development: no HTTPS upgrade, no HSTS.
          contentSecurityPolicy: {
            useDefaults: true,
            directives: { 'upgrade-insecure-requests': null, 'frame-ancestors': ["'none'"] },
          },
          frameguard: { action: 'deny' },
          hsts: false,
        }),
  );
  // Before the body parsers and the Better Auth router: only the four named auth routes get through.
  app.use(authAllowListMiddleware);
  // Stricter per-IP limit on sign-in, callback and sign-out (Better Auth sits outside Nest's guards).
  app.use(
    createAuthRateLimitMiddleware(
      app.get(ThrottlerStorage, { strict: false }),
      shouldTrustProxyHeaders(),
      options.authRateLimit ?? RATE_LIMIT.Auth,
    ),
  );
  // The one route that takes a larger JSON body (`POST /api/feedback/messages/:id/screenshots`, one
  // base64 screenshot of up to 2 MB). It parses first; the global parser then skips the already
  // parsed body. Everything else, the feedback message itself included, stays 100kb.
  app.use(
    createFeedbackScreenshotBodyParser(
      app.get(ThrottlerStorage, { strict: false }),
      shouldTrustProxyHeaders(),
    ),
  );
  // `POST /api/imports/groups` (the titles and URLs of a whole bookmarks file) and `POST /api/imports`
  // (its folder tree) take up to 1 MB; the rest of the API, the other import routes included, stays 100kb.
  app.use(
    createImportGroupsBodyParser(
      app.get(ThrottlerStorage, { strict: false }),
      shouldTrustProxyHeaders(),
    ),
  );
  // `/api/mcp` answers are `no-store`, errors included; `POST /api/mcp` reads its JSON body as text
  // (100kb), so malformed JSON is a JSON-RPC -32700 answered after the token guard (ADR 0054); the
  // global parser skips the already read body.
  app.use(mcpBodyParser);
  app.useBodyParser('json', { limit: '100kb' });
  app.setGlobalPrefix(API_GLOBAL_PREFIX);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  // Swagger only where a developer uses it: development, tests and preview deployments, never the
  // production site (author, Nov 26).
  if (!(options.apiDocs ?? !options.isProduction)) {
    return;
  }
  const config = new DocumentBuilder()
    .setTitle('Shelfmark API')
    .setDescription('REST API of Shelfmark, mounted under /api.')
    .setVersion('0.0.0')
    .build();
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, config));
}
