"use client";

import { useT } from "@/components/i18n/LocaleProvider";
import { formatINR } from "@/lib/money";
import { fitChoice, type RoomTypeView, type TypeChoice } from "@/lib/booking/room-types";
import { Button } from "@/components/ui/Button";
import { Stepper } from "@/components/ui/Stepper";
import { PhotoCarousel } from "@/components/fx/Carousel";
import { img } from "@/lib/images";

interface Props {
  type: RoomTypeView;
  free: number | null; // rooms of this type free for the dates; null = loading
  choice: TypeChoice | null;
  nights: number;
  plusGst: boolean;
  onChange: (c: TypeChoice | null) => void;
}

export function RoomPhoto({ room, className = "" }: { room: Pick<RoomTypeView, "name" | "photos">; className?: string }) {
  if (room.photos.length > 1) return <PhotoCarousel photos={room.photos.map((p) => img(p, 800))} alt={room.name} className={className} />;
  if (room.photos[0]) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={img(room.photos[0], 800)} alt={room.name} className={`object-cover ${className}`} loading="lazy" />;
  }
  return (
    <div className={`relative overflow-hidden bg-gradient-to-br from-primary/80 via-primary/60 to-gold/70 ${className}`} aria-hidden>
      <div className="absolute -bottom-6 left-0 right-0 h-16 rounded-[50%] bg-background/25" />
      <div className="absolute right-4 top-4 h-8 w-8 rounded-pill bg-gold/90" />
    </div>
  );
}

export function RoomCard({ type, free, choice, nights, plusGst, onChange }: Props) {
  const t = useT();
  const soldOut = free === 0;
  const set = (c: TypeChoice) => onChange(fitChoice(c, type, free ?? 0));
  return (
    <article
      className={`group overflow-hidden rounded-card border bg-surface shadow-card transition duration-300 hover:shadow-raised ${choice ? "border-primary ring-2 ring-primary/30" : "border-border"} ${soldOut ? "opacity-60" : ""}`}
    >
      <div className="flex flex-col sm:flex-row">
        <RoomPhoto room={type} className="h-48 w-full sm:h-auto sm:min-h-52 sm:w-60 sm:shrink-0" />
        <div className="flex flex-1 flex-col gap-3 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold">{t(type.name)}</h3>
              <p className="text-sm text-muted">{t(`Sleeps up to ${type.maxOccupancy}`)} · {t("Breakfast included")}</p>
              {type.roomIds.length > 1 && !!free && <p className="text-sm font-medium text-primary">{t.count(free, "room free", "rooms free")}</p>}
            </div>
            <div className="shrink-0 text-right">
              <div className="font-semibold">{formatINR(type.basePrice)}</div>
              <div className="text-xs text-muted">{t("per night")}{plusGst && " + GST"}</div>
            </div>
          </div>
          <p className="text-sm text-foreground/80">{t(type.description)}</p>
          {type.amenities.length > 0 && (
            <ul className="flex flex-wrap gap-1.5">
              {type.amenities.map((a) => (
                <li key={a} className="rounded-pill bg-surface-muted px-2.5 py-0.5 text-xs text-foreground/80">{t(a)}</li>
              ))}
            </ul>
          )}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
            {soldOut ? (
              <span className="text-sm font-medium text-danger">{t("Not available for these dates")}</span>
            ) : choice ? (
              <>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
                  {type.roomIds.length > 1 && (
                    <div className="flex items-center gap-2">
                      <span className="text-muted">{t("Rooms")}</span>
                      {/* A new room starts with two guests, or what it holds. */}
                      <Stepper label={t("{name} rooms", { name: t(type.name) })} value={choice.rooms} min={1} max={free ?? 1}
                        onChange={(rooms) => set({ rooms, guests: choice.guests + (rooms - choice.rooms) * Math.min(2, type.maxOccupancy) })} />
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <span className="text-muted">{t("Guests")}</span>
                    <Stepper label={t("guests in {name}", { name: t(type.name) })} value={choice.guests} min={choice.rooms} max={choice.rooms * type.maxOccupancy}
                      onChange={(guests) => set({ ...choice, guests })} />
                  </div>
                </div>
                <button type="button" onClick={() => onChange(null)} className="min-h-11 text-sm font-medium text-danger hover:underline">{t("Remove")}</button>
              </>
            ) : (
              <>
                <span className="text-sm text-muted">
                  {free === null ? t("Checking availability…") : `${formatINR(type.basePrice * nights)} · ${t.count(nights, "night", "nights")}`}
                </span>
                <Button onClick={() => set({ rooms: 1, guests: 2 })} disabled={!free} className="min-h-12 w-full text-base sm:w-auto">{t("Select room")}</Button>
              </>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
