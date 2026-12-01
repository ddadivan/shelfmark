import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { LINK_IMAGE_KIND, LINK_SAVE_SOURCE, type AuthUser } from '@shelfmark/contracts';
import type { Response } from 'express';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { RATE_LIMIT } from '../common/rate-limit/models/rate-limit.const';
import { RateLimit } from '../common/rate-limit/rate-limit.decorator';
import { CreateLinkDto } from './dto/create-link.dto';
import { DeleteLinksBatchDto } from './dto/delete-links-batch.dto';
import { DeleteLinksBatchResponseDto } from './dto/delete-links-batch-response.dto';
import { UpdateLinksBatchDto } from './dto/update-links-batch.dto';
import { UpdateLinksBatchResponseDto } from './dto/update-links-batch-response.dto';
import { LinksBulkService } from './links-bulk.service';
import { CreateLinksBatchDto } from './dto/create-links-batch.dto';
import { CreateLinksBatchResponseDto } from './dto/create-links-batch-response.dto';
import { LinksBatchService } from './links-batch.service';
import { LinkFrameCheckResponseDto } from './dto/link-frame-check-response.dto';
import { LinkFrameCheckService } from './frame-check/link-frame-check.service';
import { LinkImageRecaptureService } from './images/link-image-recapture.service';
import { LinkImagesService } from './images/link-images.service';
import { sendLinkImage } from './images/send-link-image';
import { LinkLookupRequestDto } from './dto/link-lookup-request.dto';
import { LinkLookupResponseDto } from './dto/link-lookup-response.dto';
import { LinkPreviewRequestDto } from './dto/link-preview-request.dto';
import { LinkPreviewResponseDto } from './dto/link-preview-response.dto';
import { LinkResponseDto } from './dto/link-response.dto';
import { OpenLinkResponseDto } from './dto/open-link-response.dto';
import { ListLinksQueryDto } from './dto/list-links-query.dto';
import { ListLinksResponseDto } from './dto/list-links-response.dto';
import { RecentLinksQueryDto } from './dto/recent-links-query.dto';
import { RecentLinksResponseDto } from './dto/recent-links-response.dto';
import { UpdateLinkDto } from './dto/update-link.dto';
import { LinksWriteService } from './links-write.service';
import { LinksService } from './links.service';

@ApiTags('links')
@Controller('links')
export class LinksController {
  constructor(
    private readonly links: LinksService,
    private readonly writes: LinksWriteService,
    private readonly images: LinkImagesService,
    private readonly recapture: LinkImageRecaptureService,
    private readonly bulk: LinksBulkService,
    private readonly batches: LinksBatchService,
    private readonly frameChecks: LinkFrameCheckService,
  ) {}

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @RateLimit(RATE_LIMIT.Preview)
  @ApiOkResponse({ type: LinkPreviewResponseDto })
  @ApiBadRequestResponse({ description: 'Not an http(s) URL' })
  @ApiOperation({
    summary: 'Title, icon and image of a URL plus the existing link when it is a duplicate',
    description:
      'An unreachable or unsuitable page is not an error: the answer is 200 with fetched=false and the URL as title.',
  })
  preview(
    @CurrentUser() user: AuthUser,
    @Body() body: LinkPreviewRequestDto,
  ): Promise<LinkPreviewResponseDto> {
    return this.links.preview(user.id, body.url);
  }

  // Declared before `:id` routes; a POST path never meets them, but keep the static routes together.
  @Post('lookup')
  @HttpCode(HttpStatus.OK)
  @RateLimit(RATE_LIMIT.AddLink)
  @ApiOkResponse({ type: LinkLookupResponseDto })
  @ApiBadRequestResponse({ description: 'Not an http(s) URL' })
  @ApiOperation({
    summary: 'The own saved link for a URL, or null',
    description:
      'Matched by normalized URL without tracking parameters, trashed links ignored. The page is never fetched.',
  })
  lookup(
    @CurrentUser() user: AuthUser,
    @Body() body: LinkLookupRequestDto,
  ): Promise<LinkLookupResponseDto> {
    return this.links.lookup(user.id, body.url);
  }

  @Get()
  @ApiOkResponse({ type: ListLinksResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid filter, cursor or limit' })
  @ApiOperation({ summary: 'List links with filters, search and cursor paging' })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListLinksQueryDto,
  ): Promise<ListLinksResponseDto> {
    return this.links.list(user.id, query);
  }

  // Declared before `:id`, so "recent" is never read as an id.
  @Get('recent')
  @ApiOkResponse({ type: RecentLinksResponseDto })
  @ApiOperation({ summary: 'Recently opened links of the last 30 days, newest open first' })
  recent(
    @CurrentUser() user: AuthUser,
    @Query() query: RecentLinksQueryDto,
  ): Promise<RecentLinksResponseDto> {
    return this.links.recent(user.id, query);
  }

  @Delete('recent')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'History cleared (the links stay)' })
  @ApiOperation({ summary: 'Clear the whole Recently opened history' })
  async clearRecent(@CurrentUser() user: AuthUser): Promise<void> {
    await this.writes.clearHistory(user.id);
  }

  @Delete('recent/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Removed from the history (the link stays); idempotent' })
  @ApiBadRequestResponse({ description: 'The id is not a UUID' })
  @ApiNotFoundResponse({ description: 'Unknown or foreign link' })
  @ApiOperation({ summary: 'Remove one link from the Recently opened history' })
  async removeRecent(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.writes.removeFromHistory(user.id, id);
  }

  @Get(':id')
  @ApiOkResponse({ type: LinkResponseDto })
  @ApiNotFoundResponse({ description: 'Unknown or foreign link' })
  @ApiOperation({ summary: 'One link; foreign or missing is 404' })
  get(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<LinkResponseDto> {
    return this.links.get(user.id, id);
  }

  @Get(':id/favicon')
  @ApiProduces('image/webp')
  @ApiOkResponse({ description: 'The captured site icon (WebP, 32x32)' })
  @ApiNotFoundResponse({ description: 'Unknown or foreign link, or no icon was captured' })
  @ApiOperation({ summary: 'Site icon of a link, same-origin' })
  async favicon(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ): Promise<void> {
    sendLinkImage(res, await this.images.find(user.id, id, LINK_IMAGE_KIND.Favicon));
  }

  @Get(':id/image')
  @ApiProduces('image/webp')
  @ApiOkResponse({ description: 'The captured preview image (WebP, 640x360)' })
  @ApiNotFoundResponse({ description: 'Unknown or foreign link, or no image was captured' })
  @ApiOperation({ summary: 'Preview image of a link, same-origin' })
  async image(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ): Promise<void> {
    sendLinkImage(res, await this.images.find(user.id, id, LINK_IMAGE_KIND.Preview));
  }

  // Same budget as create: both fetch a page and up to two images from a third party.
  @Post(':id/images/capture')
  @HttpCode(HttpStatus.OK)
  @RateLimit(RATE_LIMIT.AddLink)
  @ApiOkResponse({
    type: LinkResponseDto,
    description:
      'The link after the call. Always 200: a call that did not claim the capture (cooldown, a concurrent request runs it) or found no image answers with the link as it is',
  })
  @ApiNotFoundResponse({ description: 'Unknown or foreign link' })
  @ApiOperation({
    summary: 'Re-capture the favicon and preview image of a link whose URL changed',
    description:
      'Claims the capture atomically (pending link, or past the one-hour cooldown), loads the page when no source hints are stored, and stores both images within the request budget.',
  })
  captureImages(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<LinkResponseDto> {
    return this.recapture.recapture(user.id, id);
  }

  @Post(':id/frame-check')
  @HttpCode(HttpStatus.OK)
  @RateLimit(RATE_LIMIT.LinkFrameCheck)
  @ApiOkResponse({ type: LinkFrameCheckResponseDto })
  @ApiNotFoundResponse({ description: 'Unknown or foreign link' })
  @ApiOperation({
    summary: 'Whether the page of a link may be shown in the preview frame',
    description:
      'Reads the framing headers of the page (cached per host, 7 days; an unknown answer 1 hour). A page that cannot be reached is unknown, a non-https address is blocked without any request.',
  })
  frameCheck(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<LinkFrameCheckResponseDto> {
    return this.frameChecks.check(user.id, id);
  }

  @Post('batch')
  @RateLimit(RATE_LIMIT.AddLinksBatch)
  @ApiCreatedResponse({ type: CreateLinksBatchResponseDto })
  @ApiOkResponse({
    type: CreateLinksBatchResponseDto,
    description: 'Every idempotencyKey was already used: the links of the first request',
  })
  @ApiBadRequestResponse({ description: 'Invalid body, or one idempotencyKey used twice' })
  @ApiNotFoundResponse({ description: 'Unknown or foreign folder' })
  @ApiConflictResponse({
    description: 'The links do not fit the link limit; the message says how many more fit',
  })
  @ApiOperation({
    summary: 'Save up to 100 links at once (paste many)',
    description:
      'One transaction, no page fetch: links without a title keep their URL until the lazy image capture fills in the page title. Items with an over-long URL or a URL repeated within the batch are skipped and listed in errors. An item may carry aiDraftId (POST /api/ai/drafts): the link picks up that draft instead of a new AI job, like POST /api/links; an unknown or foreign draft id, or one repeated by a later item, is ignored and the link gets a normal AI job.',
  })
  async createBatch(
    @CurrentUser() user: AuthUser,
    @Body() body: CreateLinksBatchDto,
    @Res({ passthrough: true }) res: Response,
    @Headers('accept-language') acceptLanguage?: string,
  ): Promise<CreateLinksBatchResponseDto> {
    const { response, created } = await this.batches.create(
      user.id,
      body,
      { source: LINK_SAVE_SOURCE.Web },
      user.isDemo,
      { acceptLanguage },
    );
    if (!created) res.status(HttpStatus.OK);
    return response;
  }

  @Post('batch/delete')
  @HttpCode(HttpStatus.OK)
  @RateLimit(RATE_LIMIT.DeleteLinksBatch)
  @ApiOkResponse({ type: DeleteLinksBatchResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  @ApiOperation({
    summary: 'Move up to 100 of your links to Trash at once (bulk delete)',
    description:
      'Soft delete with one shared deleted_at (ADR 0036); restore them through POST /api/trash/restore. Foreign, missing and trashed ids are ignored; the answer counts the links moved to Trash.',
  })
  async removeBatch(
    @CurrentUser() user: AuthUser,
    @Body() body: DeleteLinksBatchDto,
  ): Promise<DeleteLinksBatchResponseDto> {
    return { deleted: await this.bulk.remove(user.id, body.ids) };
  }

  @Post('batch/update')
  @HttpCode(HttpStatus.OK)
  @RateLimit(RATE_LIMIT.UpdateLinksBatch)
  @ApiOkResponse({ type: UpdateLinksBatchResponseDto })
  @ApiBadRequestResponse({
    description: 'Invalid body, no change, or a tag both added and removed',
  })
  @ApiNotFoundResponse({ description: 'Unknown, foreign or trashed folder' })
  @ApiConflictResponse({ description: 'A link would have more than 20 tags, or the tag limit' })
  @ApiOperation({
    summary: 'Move, tag, untag or favorite up to 100 of your links at once (bulk actions)',
    description:
      'One transaction for all links. Foreign, missing and trashed ids are ignored; the answer lists the changed links.',
  })
  updateBatch(
    @CurrentUser() user: AuthUser,
    @Body() body: UpdateLinksBatchDto,
  ): Promise<UpdateLinksBatchResponseDto> {
    return this.bulk.update(user.id, body);
  }

  @Post()
  @RateLimit(RATE_LIMIT.AddLink)
  @ApiCreatedResponse({ type: LinkResponseDto })
  @ApiOkResponse({
    type: LinkResponseDto,
    description: 'The idempotencyKey was already used: the link of the first request',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  @ApiNotFoundResponse({ description: 'Unknown or foreign folder' })
  @ApiConflictResponse({ description: 'The link limit is reached' })
  @ApiOperation({
    summary: 'Save a link',
    description:
      'Without a title the server loads the page for it (the URL when that fails). Duplicate URLs are allowed.',
  })
  async create(
    @CurrentUser() user: AuthUser,
    @Body() body: CreateLinkDto,
    @Res({ passthrough: true }) res: Response,
    @Headers('accept-language') acceptLanguage?: string,
  ): Promise<LinkResponseDto> {
    const { link, created } = await this.writes.create(
      user.id,
      body,
      { source: LINK_SAVE_SOURCE.Web },
      user.isDemo,
      { acceptLanguage },
    );
    if (!created) res.status(HttpStatus.OK);
    return link;
  }

  @Patch(':id')
  @ApiOkResponse({ type: LinkResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  @ApiNotFoundResponse({ description: 'Unknown or foreign link or folder' })
  @ApiOperation({ summary: 'Change any fields; tags replace the whole list' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateLinkDto,
    @Headers('accept-language') acceptLanguage?: string,
  ): Promise<LinkResponseDto> {
    return this.writes.update(user.id, id, body, { acceptLanguage });
  }

  @Post(':id/open')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: OpenLinkResponseDto })
  @ApiNotFoundResponse({ description: 'Unknown or foreign link' })
  @ApiOperation({
    summary: 'Record an open (updates lastOpenedAt; nothing is written while history is paused)',
  })
  open(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OpenLinkResponseDto> {
    return this.writes.open(user.id, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Deleted' })
  @ApiNotFoundResponse({ description: 'Unknown or foreign link' })
  @ApiOperation({ summary: 'Delete a link' })
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.writes.remove(user.id, id);
  }
}
