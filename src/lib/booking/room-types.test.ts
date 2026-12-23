import { describe, expect, it } from "vitest";
import { assignRooms, fitChoice, groupByType } from "./room-types";

const room = (id: string, roomType: string, basePrice = 350000, maxOccupancy = 2) =>
  ({ id, name: `Room ${id}`, roomType, description: "", maxOccupancy, basePrice, photos: [] as string[], amenities: [] as string[] });

describe("room types", () => {
  it("[sanity] TC-UNIT-RT-01 shows one entry per type, in room order", () => {
    const t = groupByType([room("1", "Garden"), room("2", "garden "), room("3", "Sea view", 450000), room("4", "Garden")]);
    expect(t.map((x) => [x.name, x.roomIds])).toEqual([["Garden", ["1", "2", "4"]], ["Sea view", ["3"]]]);
  });
  it("TC-UNIT-RT-02 a room without a type keeps its own name; another price is never hidden", () => {
    expect(groupByType([room("1", ""), room("2", "")]).map((x) => x.name)).toEqual(["Room 1", "Room 2"]);
    expect(groupByType([room("1", "Garden"), room("2", "Garden", 400000)]).map((x) => x.basePrice)).toEqual([350000, 400000]);
  });
  it("[sanity] TC-UNIT-RT-03 gives only free rooms and spreads guests evenly", () => {
    const [t] = groupByType([room("1", "Garden"), room("2", "Garden"), room("3", "Garden")]);
    expect(assignRooms(t, { rooms: 2, guests: 3 }, new Set(["2", "3"]))).toEqual([{ roomId: "2", guests: 2 }, { roomId: "3", guests: 1 }]);
  });
  it("TC-UNIT-RT-04 a choice shrinks when rooms are taken, and goes when none is left", () => {
    const [t] = groupByType([room("1", "Garden"), room("2", "Garden")]);
    expect(fitChoice({ rooms: 2, guests: 4 }, t, 1)).toEqual({ rooms: 1, guests: 2 });
    expect(fitChoice({ rooms: 2, guests: 1 }, t, 2)).toEqual({ rooms: 2, guests: 2 });
    expect(fitChoice({ rooms: 1, guests: 2 }, t, 0)).toBeNull();
  });
});
