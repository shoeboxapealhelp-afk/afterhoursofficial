import { Rocket } from 'lucide-react';
export function BoostCelebration() {
  return <div className="boost-celebration pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-hidden>{Array.from({ length: 12 }, (_, i) => <Rocket key={i} className={`boost-particle boost-particle-${i} absolute left-1/2 top-1/2 size-7 text-primary`} />)}</div>;
}