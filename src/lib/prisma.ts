// Single shared Prisma client. In dev, Next.js hot-reloads modules, so we cache the
// client on globalThis to avoid opening a new DB connection pool on every reload.
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

/** The type of the `tx` object inside prisma.$transaction(async (tx) => ...). */
export type Tx = Omit<
  PrismaClient,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
>;
