import { ConflictException, NotFoundException } from '@nestjs/common';
import { LINK_ERROR_MESSAGE } from '@shelfmark/contracts';
import { hasPrismaCode } from '../common/prisma/has-prisma-code';
import { PRISMA_ERROR_CODE } from '../common/prisma/prisma-error-code.const';

/** A row or tag removed by a concurrent request between the lookup and the write. */
export function mapVanishedLinkError(error: unknown): unknown {
  if (hasPrismaCode(error, PRISMA_ERROR_CODE.RecordNotFound))
    return new NotFoundException(LINK_ERROR_MESSAGE.NotFound);
  if (hasPrismaCode(error, PRISMA_ERROR_CODE.ForeignKeyViolation)) {
    return new ConflictException(LINK_ERROR_MESSAGE.ChangedMeanwhile);
  }
  return error;
}
