import {useState} from 'react';
import {useDevSession} from '@/lib/dev/DevSession';
import {TicketsHub} from '@/components/gamble/TicketsHub';
export function ArcadeTicketsTool(){const {token,touch}=useDevSession(),[id,setId]=useState<string|undefined>();return token?<div className="pt-3" onPointerDown={touch} onKeyDown={touch}><TicketsHub token={token} {...(id?{id}:{})} onSelect={setId}/></div>:null;}
