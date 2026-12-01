import { hasPrismaCode } from '../common/prisma/has-prisma-code';
import { PRISMA_ERROR_CODE } from '../common/prisma/prisma-error-code.const';

/** A token collision (2^-128 per pair) is retried this many times before the request fails. */
const TOKEN_ATTEMPTS = 3;

/**
 * Runs `write` again when the new token hit the unique index (practically never), or when two
 * first writes of the same share raced: the retry then finds the winner's row.
 */
export async function withTokenRetry<T>(write: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await write();
    } catch (error) {
      if (attempt >= TOKEN_ATTEMPTS || !hasPrismaCode(error, PRISMA_ERROR_CODE.UniqueViolation)) {
        throw error;
      }
    }
  }
}
