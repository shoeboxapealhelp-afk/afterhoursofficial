import { z } from 'zod';
export const CHIP_TIERS = [1_000_000, 10_000_000, 100_000_000, 1_000_000_000] as const;
export const IMAGE_LIMIT = 100 * 1024 * 1024;
export const ticketKind = z.enum(['chips', 'debt', 'cashout', 'report']);
export type TicketKind = z.infer<typeof ticketKind>;
export const ticketSchema = z.object({kind: ticketKind, amount: z.number().int().nonnegative(), ign: z.string().max(16), subject: z.string().trim().min(3).max(200)}).superRefine((v,c) => {
  if(v.kind === 'chips' && !CHIP_TIERS.some(n => n === v.amount)) c.addIssue({code:'custom',message:'Choose 1M, 10M, 100M or 1B chips',path:['amount']});
  if(v.kind === 'chips' && !/^[A-Za-z0-9_]{3,16}$/.test(v.ign)) c.addIssue({code:'custom',message:'Enter your Minecraft username',path:['ign']});
});
export function validateTicketImage(file: {size:number;type:string}) {
  if(file.size>IMAGE_LIMIT) throw new Error('Each image must be 100MB or smaller');
  if(!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type)) throw new Error('Use PNG, JPG, WebP or GIF images');
}
export function betError(bet:number|null,balance:number,debt:number,pendingWin:number) {
  if(debt>0) return 'Clear your fictional chip debts first';
  if(pendingWin>0) return 'Double or cash out your win first';
  if(!bet || !Number.isSafeInteger(bet)) return 'Enter a whole-chip bet like 500k or 5m';
  if(bet>100_000_000) return 'Max bet is 100M chips';
  if(bet>balance) return 'Not enough chips — open a chip request ticket';
  return null;
}
export const KIND_LABEL: Record<TicketKind,string> = {chips:'Chip request',debt:'Debt settlement',cashout:'Bank winnings',report:'Report'};
