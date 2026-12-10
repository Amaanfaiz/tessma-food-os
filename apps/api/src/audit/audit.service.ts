import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface AuditEntry {
  tenantId: string;
  actorUserId: string;
  action: string;
  entityType: string;
  entityId: string;
  /** New values of the fields that changed. Never secrets. */
  changes?: Prisma.InputJsonObject;
}

type Db = Pick<PrismaService, 'auditEvent'> | Prisma.TransactionClient;

/** Append-only record of who changed what. Pass the transaction so the entry commits with the change. */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntry, db: Db = this.prisma): Promise<void> {
    await db.auditEvent.create({ data: { ...entry, changes: entry.changes ?? {} } });
  }
}
