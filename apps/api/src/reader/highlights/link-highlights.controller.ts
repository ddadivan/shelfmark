import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthUser } from '@shelfmark/contracts';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { RATE_LIMIT } from '../../common/rate-limit/models/rate-limit.const';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { CreateHighlightDto } from './dto/create-highlight.dto';
import { HighlightDto } from './dto/highlight.dto';
import { LinkHighlightsResponseDto } from './dto/link-highlights-response.dto';
import { HighlightsService } from './highlights.service';

/** `HIGHLIGHT_ENDPOINT.LinkHighlights`. Thin. */
@ApiTags('highlights')
@Controller('links/:id/highlights')
export class LinkHighlightsController {
  constructor(private readonly highlights: HighlightsService) {}

  @Get()
  @RateLimit(RATE_LIMIT.HighlightRead)
  @ApiOkResponse({ type: LinkHighlightsResponseDto })
  @ApiNotFoundResponse({ description: 'Unknown, trashed or foreign link' })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiOperation({
    summary: 'Highlights of a link',
    description: "The session user's highlights of the link in reading order, orphaned ones last.",
  })
  list(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<LinkHighlightsResponseDto> {
    return this.highlights.forLink(user.id, id);
  }

  @Post()
  @RateLimit(RATE_LIMIT.HighlightWrite)
  @ApiCreatedResponse({ type: HighlightDto })
  @ApiNotFoundResponse({ description: 'Unknown, trashed or foreign link' })
  @ApiBadRequestResponse({ description: 'Invalid id or body' })
  @ApiConflictResponse({
    description:
      'No saved copy, the copy changed (stale), the passage overlaps another highlight, or a limit is reached',
  })
  @ApiOperation({
    summary: 'Highlight a passage',
    description:
      'The text must equal the stored copy at the offsets of the canonical article text; the server computes prefix, suffix and hash.',
  })
  create(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateHighlightDto,
  ): Promise<HighlightDto> {
    return this.highlights.create(user.id, id, body, user.isDemo);
  }
}
