import {z} from 'zod';

export const scheduleSpreadsheet = import.meta.env?.VITE_SCHEDULE_SPREADSHEET_ID || 'demo-spreadsheet';

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
const name = z.string().trim().min(1).max(120);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const count = z.number().int().min(0).max(9999);
const unique = <T extends {id: string}>(rows: T[]) => new Set(rows.map(r => r.id)).size === rows.length;
export const cartEntry = z.object({id, material: id, name, category: name, target: count.refine(n => n > 0), required: z.boolean(), critical: z.boolean()});
export const cartTemplate = z.object({id, kind: z.literal('cart-template'), name, items: z.array(cartEntry).max(100).refine(unique)});
export const cartReview = z.object({id, kind: z.literal('cart-review'), name, day, date: z.string().datetime(),
  items: z.array(cartEntry.extend({counted: count.nullable(), verifiedAt: z.string().datetime().nullable()})).max(100).refine(unique),
  outcome: z.enum(['draft', 'ready', 'pending']), closedAt: z.string().datetime().nullable(),
});
export const scheduleSettings = z.object({id, kind: z.literal('schedule-settings'), name,
  spreadsheet: z.literal(scheduleSpreadsheet),
  timeZone: z.literal('America/Mexico_City'), includeHGM: z.boolean(), freshHours: z.number().int().min(1).max(24),
  aliases: z.array(z.object({id, alias: name, protocol: id})).max(200).refine(unique),
});
export const scheduleEvent = z.object({id, day, time: z.string().regex(/^(\d{2}:\d{2}|Sin hora)$/),
  protocol: id.nullable(), assignedProtocol: id.optional(), alias: id.nullable(), source: z.enum(['Upcoming','HGM']), count: z.number().int().min(1).max(1000), ambiguous: z.boolean(),
}).strict();
export const schedule = z.object({id, kind: z.literal('schedule'), name: z.literal('Programación logística'),
  day, timeZone: z.literal('America/Mexico_City'), fetchedAt: z.string().datetime().nullable(), attemptedAt: z.string().datetime(),
  error: z.enum(['none','offline','authorization','source','structure']),
  events: z.array(scheduleEvent).max(2000).refine(unique),
}).strict();
export type CartTemplate = z.infer<typeof cartTemplate>;
export type CartReview = z.infer<typeof cartReview>;
export type CartEntry = z.infer<typeof cartEntry>;
export type ScheduleSettings = z.infer<typeof scheduleSettings>;
export type Schedule = z.infer<typeof schedule>;
export type ScheduleEvent = z.infer<typeof scheduleEvent>;
