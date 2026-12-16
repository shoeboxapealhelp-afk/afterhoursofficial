import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
export async function getTicketDetail(db:SupabaseClient<Database>,id:string) {
 const {data:ticket,error}=await db.from('arcade_tickets').select('*').eq('id',id).single();if(error)throw new Error('Ticket not accessible');
 const {data:messages,error:me}=await db.from('arcade_ticket_messages').select('*').eq('ticket_id',id).order('created_at',{ascending:false}).limit(200);if(me)throw new Error(me.message);
 const paths=(messages??[]).flatMap(m=>m.image_paths);
 const {data:urls,error:ue}=paths.length?await db.storage.from('ticket-images').createSignedUrls(paths,600):{data:[],error:null};if(ue)throw new Error('Could not load ticket images');
 return {ticket,messages:(messages??[]).reverse().map(m=>({...m,images:m.image_paths.map(p=>({path:p,url:urls?.find(u=>u.path===p)?.signedUrl??null}))}))};
}
