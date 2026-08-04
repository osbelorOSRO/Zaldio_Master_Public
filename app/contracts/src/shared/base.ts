import { z } from 'zod';

export const NotifyBaseSchema = z.object({
  tenantId: z.string().min(1),
  timestamp: z.string().datetime().optional(),
});

export type NotifyBase = z.infer<typeof NotifyBaseSchema>;
