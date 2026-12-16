import { BadgeCheck } from 'lucide-react';
export function PartnerMark({ partnered }: { partnered: boolean }) {
  return partnered ? <BadgeCheck className="inline size-4 shrink-0 text-success" aria-label="Partnered group" /> : null;
}