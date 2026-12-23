-- Rooms that are sold as the same kind share a room type, e.g. "Sea view room". Guests choose a type and
-- the site gives them a free room of it. Empty = the room is offered under its own name, as before.
-- Bookings still hold a physical room, so booking_rooms_no_overlap keeps preventing double-bookings.
alter table rooms add column room_type text not null default '' check (char_length(room_type) <= 60);
