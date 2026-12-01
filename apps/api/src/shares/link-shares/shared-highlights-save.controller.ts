import { Controller, Headers, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { AuthUser } from '@shelfmark/contracts';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { RATE_LIMIT } from '../../common/rate-limit/models/rate-limit.const';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { SaveSharedHighlightsResponseDto } from './dto/save-shared-highlights-response.dto';
import { SharedHighlightsSaveService } from './shared-highlights-save.service';

/**
 * Save to my shelf (`SHARE_ENDPOINT.SaveSharedHighlights`): a signed-in recipient copies a shared
 * page into their library. A session route, not public; a guest is 401.
 */
@ApiTags('shares')
@Controller('shared-highlights/:token')
export class SharedHighlightsSaveController {
  constructor(private readonly saves: SharedHighlightsSaveService) {}

  @Post('save')
  @HttpCode(HttpStatus.OK)
  @RateLimit(RATE_LIMIT.SharedSave)
  @ApiOkResponse({ type: SaveSharedHighlightsResponseDto })
  @ApiUnauthorizedResponse({ description: 'Not signed in' })
  @ApiNotFoundResponse({
    description: 'Unknown, malformed or stopped token, a trashed article, or no live highlight',
  })
  @ApiConflictResponse({ description: 'The link limit is reached' })
  @ApiTooManyRequestsResponse({ description: 'Rate limit exceeded' })
  @ApiOperation({
    summary: 'Save a shared article and its highlights to my shelf',
    description:
      'Saves the link as a new link (Unsorted, rule tags, AI per your settings) unless you already have the URL, and adds the passages as read-only received highlights. Saving the same share again adds nothing.',
  })
  save(
    @CurrentUser() user: AuthUser,
    @Param('token') token: string,
    @Headers('accept-language') acceptLanguage?: string,
  ): Promise<SaveSharedHighlightsResponseDto> {
    return this.saves.save(user, token, { acceptLanguage });
  }
}
