import { Controller, Get, Param, Res } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { AllowAnonymous } from '../../common/auth/allow-anonymous.decorator';
import { RATE_LIMIT } from '../../common/rate-limit/models/rate-limit.const';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { sendLinkImage } from '../../links/images/send-link-image';
import { PublicHighlightsResponseDto } from './dto/public-highlights-response.dto';
import { PUBLIC_HIGHLIGHTS_HEADERS } from './models/public-highlights-headers.const';
import { PublicHighlightsService } from './public-highlights.service';

/** Browser-only, always revalidated with the image's ETag: a stopped share stops serving at once. */
const PUBLIC_IMAGE_CACHE_CONTROL = 'private, no-cache';

/**
 * The read-only public page data of shared highlights (ADR 0063 section 4). Both handlers are
 * anonymous on purpose and listed in `PUBLIC_ROUTES`: the token in the path is the capability.
 * Neither reads the session. The noindex and no-store headers are set before the service runs, so a
 * 404 or 429 carries them too.
 */
@ApiTags('shares')
@Controller('public/highlights/:token')
export class PublicHighlightsController {
  constructor(private readonly pages: PublicHighlightsService) {}

  // Public on purpose: guests open a shared highlights page without an account (PUBLIC_ROUTES).
  @AllowAnonymous()
  @RateLimit(RATE_LIMIT.PublicHighlights)
  @Get()
  @ApiOkResponse({ type: PublicHighlightsResponseDto })
  @ApiNotFoundResponse({
    description:
      'Unknown, malformed or stopped token, a trashed article, or a share with no live highlight',
  })
  @ApiTooManyRequestsResponse({ description: 'Rate limit exceeded' })
  @ApiOperation({ summary: 'The shared highlights of an article, read-only' })
  page(
    @Param('token') token: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PublicHighlightsResponseDto> {
    for (const [name, value] of Object.entries(PUBLIC_HIGHLIGHTS_HEADERS)) {
      res.setHeader(name, value);
    }
    return this.pages.page(token);
  }

  // Public on purpose: the site icon of a shared highlights page (PUBLIC_ROUTES).
  @AllowAnonymous()
  @RateLimit(RATE_LIMIT.PublicHighlightsFavicon)
  @Get('favicon')
  @ApiProduces('image/webp')
  @ApiOkResponse({ description: 'The captured site icon (WebP, 32x32)' })
  @ApiNotFoundResponse({ description: 'Unknown or stopped token, or no icon' })
  @ApiTooManyRequestsResponse({ description: 'Rate limit exceeded' })
  @ApiOperation({ summary: 'Site icon of a shared article' })
  async favicon(@Param('token') token: string, @Res() res: Response): Promise<void> {
    res.setHeader('X-Robots-Tag', PUBLIC_HIGHLIGHTS_HEADERS['X-Robots-Tag']);
    sendLinkImage(res, await this.pages.favicon(token), PUBLIC_IMAGE_CACHE_CONTROL);
  }
}
