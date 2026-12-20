import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { ticketSchema } from './rules';
import { verifyDevToken } from '../dev/devtoken';
const detailSchema = z.object({id:z.string().uuid()});
const replySchema = detailSchema.extend({body:z.string().trim().max(4000),paths:z.array(z.string().max(250)).max(4)}).refine(v=>v.body.length>0||v.paths.length>0,'Write a message or attach an image');
const resolveSchema = detailSchema.extend({complete:z.boolean(),note:z.string().max(2000)});
const tokenSchema = z.object({token:z.string().min(1)});

export const arcadeState = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const {error}=await context.supabase.rpc('my_chip_balance'); if(error) throw new Error(error.message);
 const {data:wallet,error:we}=await context.supabase.from('chip_wallets').select('*').eq('user_id',context.userId).single(); if(we) throw new Error(we.message);
 const {data:history,error:he}=await context.supabase.from('slot_spins').select('*').eq('user_id',context.userId).order('created_at',{ascending:false}).limit(20);if(he) throw new Error(he.message);
 return {wallet,history:history??[]};
});
export const arcadePlay = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>z.object({action:z.enum(['spin','double','cashout']),bet:z.number().int().min(0).max(100_000_000)}).parse(v)).handler(async({context,data})=>{
 const {data:r,error}=await context.supabase.rpc('arcade_action',{_action:data.action,_bet:data.bet});if(error) throw new Error(error.message);return r;
});
export const openArcadeTicket = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>ticketSchema.parse(v)).handler(async({context,data})=>{
 const {data:id,error}=await context.supabase.rpc('arcade_open_ticket',{_kind:data.kind,_amount:data.amount,_ign:data.ign,_subject:data.subject});if(error) throw new Error(error.message);return id;
});
export const listArcadeTickets = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const [{data:mod,error:me},{data:admin,error:ae}]=await Promise.all([context.supabase.rpc('has_role',{_user_id:context.userId,_role:'moderator'}),context.supabase.rpc('has_role',{_user_id:context.userId,_role:'admin'})]);if(me||ae)throw new Error('Could not check staff access');
 const {getTicketList}=await import('./tickets.server');return getTicketList(context.supabase,!!mod||!!admin);
});
export const arcadeTicketDetail = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>detailSchema.parse(v)).handler(async({context,data})=>{
 const {getTicketDetail}=await import('./tickets.server');return getTicketDetail(context.supabase,data.id);
});
export const postArcadeMessage = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>replySchema.parse(v)).handler(async({context,data})=>{
 const {error}=await context.supabase.rpc('arcade_post_message',{_ticket:data.id,_body:data.body,_paths:data.paths});if(error)throw new Error(error.message);return true;
});
export const claimArcadeTicket = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>detailSchema.parse(v)).handler(async({context,data})=>{
 const {error}=await context.supabase.rpc('claim_arcade_ticket',{_ticket:data.id});if(error)throw new Error(error.message);return true;
});
export const devClaimArcadeTicket = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>detailSchema.merge(tokenSchema).parse(v)).handler(async({context,data})=>{
 await verifyDevToken(data.token,context.userId,"arcade-tickets");const {error}=await context.supabase.rpc('claim_arcade_ticket',{_ticket:data.id});if(error)throw new Error(error.message);return true;
});
export const resolveArcadeTicket = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>resolveSchema.parse(v)).handler(async({context,data})=>{
 const [{data:mod,error:me},{data:admin,error:ae}]=await Promise.all([context.supabase.rpc('has_role',{_user_id:context.userId,_role:'moderator'}),context.supabase.rpc('has_role',{_user_id:context.userId,_role:'admin'})]);if(me||ae||(!mod&&!admin))throw new Error('Staff access required');
 const {error}=await context.supabase.rpc('arcade_resolve_ticket',{_ticket:data.id,_complete:data.complete,_actor:context.userId,_note:data.note});if(error)throw new Error(error.message);return true;
});
export const devArcadeTickets = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>tokenSchema.parse(v)).handler(async({context,data})=>{
 await verifyDevToken(data.token,context.userId,"arcade-tickets");const {supabaseAdmin:db}=await import('@/integrations/supabase/client.server');const {getTicketList}=await import('./tickets.server');return getTicketList(db,true);
});
export const devArcadeDetail = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>detailSchema.merge(tokenSchema).parse(v)).handler(async({context,data})=>{
 await verifyDevToken(data.token,context.userId,"arcade-tickets");const {supabaseAdmin:db}=await import('@/integrations/supabase/client.server');const {getTicketDetail}=await import('./tickets.server');return getTicketDetail(db,data.id);
});
export const devArcadeReply = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>replySchema.and(tokenSchema).parse(v)).handler(async({context,data})=>{
 await verifyDevToken(data.token,context.userId,"arcade-tickets");const {error}=await context.supabase.rpc('arcade_post_message',{_ticket:data.id,_body:data.body,_paths:data.paths});if(error)throw new Error(error.message);return true;
});
export const devArcadeResolve = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>resolveSchema.merge(tokenSchema).parse(v)).handler(async({context,data})=>{
 await verifyDevToken(data.token,context.userId,"arcade-tickets");const {error}=await context.supabase.rpc('arcade_resolve_ticket',{_ticket:data.id,_complete:data.complete,_actor:context.userId,_note:data.note});if(error)throw new Error(error.message);return true;
});
export const devArcadeUpload = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>detailSchema.merge(tokenSchema).extend({extension:z.enum(['png','jpg','webp','gif'])}).parse(v)).handler(async({context,data})=>{
 await verifyDevToken(data.token,context.userId,"arcade-tickets");const {data:path,error:pathError}=await context.supabase.rpc('arcade_staff_upload_path',{_ticket:data.id,_extension:data.extension});if(pathError||!path)throw new Error(pathError?.message??'Could not prepare upload');
 const {supabaseAdmin:db}=await import('@/integrations/supabase/client.server');const {data:upload,error}=await db.storage.from('ticket-images').createSignedUploadUrl(path);if(error)throw new Error(error.message);return {path,token:upload.token};
});
export const devArcadeEvents = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>tokenSchema.extend({before:z.string().datetime().optional()}).parse(v)).handler(async({context,data})=>{
 await verifyDevToken(data.token,context.userId,"gamble");const {supabaseAdmin:db}=await import('@/integrations/supabase/client.server');let query=db.from('arcade_events').select('*').order('created_at',{ascending:false}).limit(100);if(data.before)query=query.lt('created_at',data.before);const {data:events,error}=await query;if(error)throw new Error(error.message);return events??[];
});
