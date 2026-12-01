import { useState } from 'react';
import { Info } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export function InfoHint({ text, label = 'Más información' }: { text: string; label?: string }) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <span
        className="inline-flex shrink-0"
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`${label}: ${text}`}
            title={text}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background text-muted-foreground transition hover:border-gold hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={(event) => event.stopPropagation()}
          >
            <Info className="h-5 w-5" aria-hidden="true" />
          </button>
        </PopoverTrigger>
      </span>
      <PopoverContent className="w-64 text-base leading-relaxed" side="top" align="center">
        {text}
      </PopoverContent>
    </Popover>
  );
}
