import { Prisma, PrismaClient } from '@prisma/client';

function isRetryableConcurrencyError(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2034') {
    return true;
  }
  const msg = err instanceof Error ? err.message : '';
  return (
    msg.includes('Deadlock found') ||
    msg.includes('Lock wait timeout') ||
    msg.includes('1213') ||
    msg.includes('1205')
  );
}

export async function runAtomicTransaction<T>(
  prisma: PrismaClient,
  operation: (tx: Prisma.TransactionClient) => Promise<T>,
  maxRetries = 3,
): Promise<T> {
  let attempt = 0;

  while (true) {
    try {
      return await prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 5000,
        timeout: 15000,
      });
    } catch (err) {
      attempt += 1;
      if (attempt >= maxRetries || !isRetryableConcurrencyError(err)) {
        throw err;
      }
      const backoffMs = 50 * Math.pow(2, attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, backoffMs));
    }
  }
}
