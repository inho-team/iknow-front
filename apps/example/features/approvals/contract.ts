import type { components } from './upstream';
import { z } from 'zod';
export const role = z.enum(['REQUESTER', 'APPROVER', 'ADMIN', 'AUDITOR']);
export const draft = z.object({
  title: z.string().trim().min(1).max(160),
  amountMinor: z.number().int().positive(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  category: z.string().trim().min(1).max(64),
  evidence: z.string().max(2000)
});
const id = z.string().uuid();
export const item = draft.extend({
  id,
  version: z.number().int().positive(),
  status: z.enum(['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED', 'PAID']),
  createdBy: z.string(),
  createdAt: z.union([z.string(), z.number()]).refine((value) => Number.isFinite(new Date(value).valueOf())),
  role: role.optional(),
  allowedTransitions: z.array(z.string()).optional()
});
export const detail = item.required({ role: true, allowedTransitions: true });
export const page = z.object({ role, items: z.array(item), nextCursor: z.string().nullable() });
export const audit = z.object({
  items: z.array(z.object({ actor: z.string(), action: z.string(), comment: z.string().nullable() })),
  nextCursor: z.string().nullable()
});
export const job = z.object({ id, status: z.string().optional(), version: z.number().optional() });
type Checked<S, T extends S> = T;
type Schemas = components['schemas'];
export type Row = Checked<Schemas['Item'], z.infer<typeof item>>;
export type ResultPage = Checked<Schemas['List'], z.infer<typeof page>>;
export type DetailRow = Checked<Schemas['Detail'], z.infer<typeof detail>>;
export type Draft = Checked<Schemas['Draft'], z.infer<typeof draft>>;

export const members = z.object({
  items: z.array(z.object({ actor: z.string().regex(/^[A-Za-z0-9._-]{1,128}$/), role })),
  nextCursor: z.string().nullable()
});
export type Members = Checked<Schemas['Members'], z.infer<typeof members>>;
