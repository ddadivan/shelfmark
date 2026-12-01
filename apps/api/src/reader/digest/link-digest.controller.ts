import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import type { AuthUser, LinkDigest } from '@shelfmark/contracts';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { RATE_LIMIT } from '../../common/rate-limit/models/rate-limit.const';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { DigestDraftService } from './digest-draft.service';
import { DraftDigestRequestDto } from './dto/draft-digest-request.dto';
import { DraftDigestResponseDto } from './dto/draft-digest-response.dto';
import { LinkDigestResponseDto } from './dto/link-digest-response.dto';
import { PutLinkDigestDto } from './dto/put-link-digest.dto';
import { LinkDigestService } from './link-digest.service';

/** `DIGEST_ENDPOINT`. Thin. */
@ApiTags('reader')
@Controller('links/:id/digest')
export class LinkDigestController {
  constructor(
    private readonly digests: LinkDigestService,
    private readonly drafts: DigestDraftService,
  ) {}

  @Get()
  @RateLimit(RATE_LIMIT.HighlightRead)
  @ApiOkResponse({
    type: LinkDigestResponseDto,
    description: 'The Digest, or an empty body when none',
  })
  @ApiNotFoundResponse({ description: 'Unknown, trashed or foreign link' })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiOperation({
    summary: 'Digest of a link',
    description:
      "The session user's Digest of the link; quote ids are filtered against the highlights that still exist.",
  })
  get(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<LinkDigest | null> {
    return this.digests.get(user.id, id);
  }

  @Put()
  @RateLimit(RATE_LIMIT.DigestWrite)
  @ApiOkResponse({ type: LinkDigestResponseDto })
  @ApiNotFoundResponse({ description: 'Unknown, trashed or foreign link' })
  @ApiBadRequestResponse({ description: 'Invalid id or body' })
  @ApiOperation({ summary: 'Save the Digest of a link', description: 'Stores or replaces it.' })
  put(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: PutLinkDigestDto,
  ): Promise<LinkDigest> {
    return this.digests.put(user.id, id, body);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @RateLimit(RATE_LIMIT.DigestWrite)
  @ApiNoContentResponse({ description: 'Removed (also when there was none)' })
  @ApiNotFoundResponse({ description: 'Unknown, trashed or foreign link' })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiOperation({ summary: 'Remove the Digest of a link' })
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.digests.remove(user.id, id);
  }

  @Post('draft')
  @HttpCode(HttpStatus.OK)
  @RateLimit(RATE_LIMIT.DigestDraft)
  @ApiOkResponse({ type: DraftDigestResponseDto })
  @ApiNotFoundResponse({ description: 'Unknown, trashed or foreign link' })
  @ApiBadRequestResponse({ description: 'Invalid id or body' })
  @ApiConflictResponse({
    description: 'AI is off, another question is running, or the link has no saved copy',
  })
  @ApiTooManyRequestsResponse({ description: 'Rate limit' })
  @ApiOperation({
    summary: 'Draft a Digest with AI',
    description:
      'One model call over the stored copy (never fetched here). Counts one Ask question, refunded when the draft fails; `status: quota` when the allowance is used up. Nothing is stored until PUT.',
  })
  draft(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: DraftDigestRequestDto,
  ): Promise<DraftDigestResponseDto> {
    return this.drafts.draft(user, id, body);
  }
}
