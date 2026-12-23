import type { Paise } from "@/lib/money";

/** Rooms grouped into the types guests choose from (pure). */
export interface TypedRoom {
  id: string;
  name: string;
  roomType: string;
  description: string;
  maxOccupancy: number;
  basePrice: Paise;
  photos: string[];
  amenities: string[];
}

export interface RoomTypeView extends Omit<TypedRoom, "roomType"> {
  /** Physical rooms of this type, in display order. `id` is a stable key, not a room id. */
  roomIds: string[];
}

/** What a guest picked of one type. */
export interface TypeChoice { rooms: number; guests: number }

/**
 * One entry per type, in the order the rooms come. Rooms of one type with another price or capacity stay
 * separate, so a card never shows a price that is not the one charged.
 */
export function groupByType(rooms: TypedRoom[]): RoomTypeView[] {
  const types = new Map<string, RoomTypeView>();
  for (const r of rooms) {
    const type = r.roomType.trim();
    const key = type ? `${type.toLowerCase()}|${r.basePrice}|${r.maxOccupancy}` : r.id;
    const seen = types.get(key);
    if (seen) {
      seen.roomIds.push(r.id);
      seen.description ||= r.description;
      if (!seen.photos.length) seen.photos = r.photos;
      if (!seen.amenities.length) seen.amenities = r.amenities;
    } else {
      types.set(key, {
        id: key, name: type || r.name, description: r.description, maxOccupancy: r.maxOccupancy,
        basePrice: r.basePrice, photos: r.photos, amenities: r.amenities, roomIds: [r.id],
      });
    }
  }
  return [...types.values()];
}

export const freeRooms = (t: RoomTypeView, available: Set<string>) => t.roomIds.filter((id) => available.has(id));

/** Keep a choice possible: at least one guest per room, no more than the rooms hold. */
export function fitChoice(c: TypeChoice, t: RoomTypeView, free: number): TypeChoice | null {
  const rooms = Math.min(c.rooms, free);
  if (rooms < 1) return null;
  return { rooms, guests: Math.min(Math.max(c.guests, rooms), rooms * t.maxOccupancy) };
}

/** Gives a choice real rooms that are free, with its guests spread evenly. */
export function assignRooms(t: RoomTypeView, c: TypeChoice, available: Set<string>): { roomId: string; guests: number }[] {
  return freeRooms(t, available).slice(0, c.rooms).map((roomId, i) => ({
    roomId, guests: Math.floor(c.guests / c.rooms) + (i < c.guests % c.rooms ? 1 : 0),
  }));
}
