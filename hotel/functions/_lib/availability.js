// Rooms left per room type for each night of a stay.
export const ACTIVE_STATUSES = ['pending', 'confirmed', 'checked_in'];

/**
 * @param db   D1 database
 * @param stay result of validateStay()
 * @returns array of room types with `available` (min free rooms across all nights)
 */
export async function getAvailability(db, stay) {
  const { checkIn, checkOut, dates } = stay;

  const [roomsRes, bookingsRes, blocksRes] = await Promise.all([
    db.prepare('SELECT * FROM room_types WHERE active = 1 ORDER BY sort_order, id').all(),
    db
      .prepare(
        `SELECT room_type_id, check_in, check_out FROM bookings
         WHERE status IN (${ACTIVE_STATUSES.map(() => '?').join(',')})
           AND NOT (status = 'pending' AND payment_status = 'unpaid' AND hold_expires_at IS NOT NULL AND hold_expires_at < ?)
           AND check_in < ? AND check_out > ?`
      )
      .bind(...ACTIVE_STATUSES, new Date().toISOString(), checkOut, checkIn)
      .all(),
    db
      .prepare('SELECT room_type_id, date_from, date_to, quantity FROM room_blocks WHERE date_from < ? AND date_to > ?')
      .bind(checkOut, checkIn)
      .all(),
  ]);

  return roomsRes.results.map((room) => {
    let minFree = room.total_rooms;
    for (const night of dates) {
      let used = 0;
      for (const b of bookingsRes.results) {
        if (b.room_type_id === room.id && b.check_in <= night && b.check_out > night) used++;
      }
      for (const b of blocksRes.results) {
        if (b.room_type_id === room.id && b.date_from <= night && b.date_to > night) used += b.quantity;
      }
      minFree = Math.min(minFree, room.total_rooms - used);
    }
    const available = Math.max(0, minFree);
    return {
      id: room.id,
      slug: room.slug,
      name: room.name,
      description: room.description,
      maxGuests: room.max_guests,
      pricePerNight: room.price_myr,
      nights: stay.nights,
      total: room.price_myr * stay.nights,
      available,
    };
  });
}
