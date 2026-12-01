import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Put,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import type { AuthUser } from '@shelfmark/contracts';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { RATE_LIMIT } from '../../common/rate-limit/models/rate-limit.const';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { LinkShareResponseDto } from './dto/link-share-response.dto';
import { UpdateLinkShareDto } from './dto/update-link-share.dto';
import { LinkSharesService } from './link-shares.service';

/**
 * The owner's public highlights page of an article (ADR 0063 section 4, `SHARE_ENDPOINT.LinkShare`).
 * Session only, the global CSRF guard covers PUT and DELETE; a foreign or missing link is 404.
 */
@ApiTags('shares')
@Controller('links/:id/share')
export class LinkSharesController {
  constructor(private readonly shares: LinkSharesService) {}

  @Get()
  @ApiOkResponse({ type: LinkShareResponseDto })
  @ApiNotFoundResponse({ description: 'Unknown, trashed or foreign link' })
  @ApiOperation({ summary: 'The public highlights page of an article (enabled: false when none)' })
  get(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<LinkShareResponseDto> {
    return this.shares.get(user.id, id);
  }

  @Put()
  @RateLimit(RATE_LIMIT.LinkShareWrite)
  @ApiOkResponse({
    type: LinkShareResponseDto,
    description: 'Created, or changed with the token kept',
  })
  @ApiBadRequestResponse({ description: 'Invalid body (at least one highlight id is needed)' })
  @ApiNotFoundResponse({
    description: 'Unknown, trashed or foreign link, or an id that is not an own highlight of it',
  })
  @ApiForbiddenResponse({ description: 'Demo user, or a foreign Origin' })
  @ApiConflictResponse({ description: 'The shared article limit is reached' })
  @ApiTooManyRequestsResponse({ description: 'Rate limit exceeded' })
  @ApiOperation({
    summary: 'Create or change the public highlights page',
    description:
      'Creates the share with a new token or updates the same row (the token never changes while the share lives) and replaces the picked highlights.',
  })
  put(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateLinkShareDto,
  ): Promise<LinkShareResponseDto> {
    return this.shares.put(user, id, body);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @RateLimit(RATE_LIMIT.LinkShareWrite)
  @ApiNoContentResponse({ description: 'Not shared any more (idempotent)' })
  @ApiNotFoundResponse({ description: 'Unknown or foreign link' })
  @ApiTooManyRequestsResponse({ description: 'Rate limit exceeded' })
  @ApiOperation({ summary: 'Stop sharing; the old link answers 404 from now on, for good' })
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.shares.remove(user.id, id);
  }
}
