import { cn } from 'cn';

export function Marca({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center gap-2.5 font-semibold tracking-tight', className)}>
      <img src="/icons/icon-192.png" alt="" className="size-7 rounded-md" />
      Flexiones
    </span>
  );
}
