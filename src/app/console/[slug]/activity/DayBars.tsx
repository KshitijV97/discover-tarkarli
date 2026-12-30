import { formatDate, type ISODate } from "@/lib/dates";

/** One column per day, one measure. Hover or tap a day for its number; the page's table has them all. */
export function DayBars({ title, days, unit }: { title: string; days: { day: ISODate; n: number }[]; unit: [one: string, many: string] }) {
  const max = Math.max(...days.map((d) => d.n));
  const label = (d: { day: ISODate; n: number }) => `${formatDate(d.day)}: ${d.n} ${d.n === 1 ? unit[0] : unit[1]}`;
  return (
    <figure className="rounded-card border border-border bg-surface p-5 shadow-card">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="font-semibold">{title}</span>
        <span className="text-xs text-muted">{max > 0 ? `Most in a day: ${max}` : "None yet"}</span>
      </figcaption>
      <div aria-hidden className="relative mt-3 pt-7">
        <div className="flex h-32 border-b border-border">
          {days.map((d) => (
            <div key={d.day} className="group flex h-full min-w-0 flex-1 items-end justify-center px-px">
              <span className="pointer-events-none absolute left-0 top-0 hidden rounded-sm bg-surface-muted px-2 py-0.5 text-xs group-hover:block">{label(d)}</span>
              {d.n > 0 && <span className="w-full max-w-6 rounded-t-sm bg-primary group-hover:bg-primary/80" style={{ height: `max(3px, ${(d.n / max) * 100}%)` }} />}
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-xs text-muted"><span>{formatDate(days[0].day)}</span><span>Today</span></div>
      </div>
    </figure>
  );
}
