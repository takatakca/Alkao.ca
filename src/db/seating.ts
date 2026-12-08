import { DomainError } from "../domain/errors.js";
import type { Db, Tx } from "./pool.js";
import { mapDbErrors } from "./errors.js";

export interface SeatScope { clientId: string; brandId: string }
export interface SeatDefinition { section: string; rowLabel: string; seatLabel: string; x: number; y: number }
export interface SeatingPlanInput { name: string; seats: SeatDefinition[] }

export async function getEventSeatingPlan(db: Db, scope: SeatScope, eventId: string) {
  const { rows: plans } = await db.query(
    `SELECT id, name, event_id AS "eventId"
       FROM public.ticketing_seating_plans
      WHERE event_id = $1 AND client_id = $2 AND brand_id = $3`,
    [eventId, scope.clientId, scope.brandId],
  );
  const plan = plans[0];
  if (!plan) return null;
  const { rows: seats } = await db.query(
    `SELECT id, section, row_label AS "rowLabel", seat_label AS "seatLabel", x, y
       FROM public.ticketing_seats
      WHERE seating_plan_id = $1 AND event_id = $2 AND client_id = $3 AND brand_id = $4 AND active
      ORDER BY section, row_label, seat_label`,
    [plan.id, eventId, scope.clientId, scope.brandId],
  );
  return { ...plan, seats };
}

export async function saveEventSeatingPlan(tx: Tx, scope: SeatScope, eventId: string, input: SeatingPlanInput) {
  const { rows: events } = await tx.query(
    `SELECT id FROM public.ticketing_events WHERE id=$1 AND client_id=$2 AND brand_id=$3 FOR UPDATE`,
    [eventId, scope.clientId, scope.brandId],
  );
  if (!events[0]) throw new DomainError("event_not_found");
  const { rows: existing } = await tx.query(
    `SELECT id FROM public.ticketing_seating_plans WHERE event_id=$1 AND client_id=$2 AND brand_id=$3 FOR UPDATE`,
    [eventId, scope.clientId, scope.brandId],
  );
  let planId = existing[0]?.id as string | undefined;
  if (!planId) {
    const { rows } = await tx.query(
      `INSERT INTO public.ticketing_seating_plans(client_id,brand_id,event_id,name)
       VALUES($1,$2,$3,$4) RETURNING id`,
      [scope.clientId, scope.brandId, eventId, input.name],
    );
    planId = rows[0]!.id as string;
  } else {
    await tx.query(
      `UPDATE public.ticketing_seating_plans SET name=$4, updated_at=now()
        WHERE id=$1 AND event_id=$2 AND client_id=$3 AND brand_id=$5`,
      [planId, eventId, scope.clientId, input.name, scope.brandId],
    );
  }
  // Serialize layout edits with every session's seat-reservation transaction.
  await tx.query(
    `SELECT id FROM public.ticketing_sessions WHERE event_id=$1 AND client_id=$2 AND brand_id=$3 FOR UPDATE`,
    [eventId, scope.clientId, scope.brandId],
  );
  const { rows: assigned } = await tx.query(
    `SELECT 1 FROM public.ticketing_seat_reservations
      WHERE event_id=$1 AND client_id=$2 AND brand_id=$3 AND status IN ('held','assigned') LIMIT 1`,
    [eventId, scope.clientId, scope.brandId],
  );
  if (assigned.length) throw new DomainError("seating_plan_locked_by_sales");
  // Replace the editable layout while preserving seat identities referenced by reservation history.
  const codes = input.seats.map((seat) => `${seat.section}\u001f${seat.rowLabel}\u001f${seat.seatLabel}`);
  await tx.query(
    `UPDATE public.ticketing_seats s SET active=false
      WHERE s.seating_plan_id=$1 AND s.client_id=$2 AND s.brand_id=$3 AND s.event_id=$4
        AND NOT (s.section || chr(31) || s.row_label || chr(31) || s.seat_label = ANY($5::text[]))`,
    [planId, scope.clientId, scope.brandId, eventId, codes],
  );
  await tx.query(
    `DELETE FROM public.ticketing_seats s WHERE s.seating_plan_id=$1 AND s.client_id=$2 AND s.brand_id=$3 AND s.event_id=$4
      AND NOT s.active AND NOT EXISTS (SELECT 1 FROM public.ticketing_seat_reservations r WHERE r.seat_id=s.id)`,
    [planId, scope.clientId, scope.brandId, eventId],
  );
  for (const seat of input.seats) {
    await tx.query(
      `INSERT INTO public.ticketing_seats(seating_plan_id,client_id,brand_id,event_id,section,row_label,seat_label,x,y)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (seating_plan_id,section,row_label,seat_label) DO UPDATE SET x=EXCLUDED.x,y=EXCLUDED.y,active=true`,
      [planId, scope.clientId, scope.brandId, eventId, seat.section, seat.rowLabel, seat.seatLabel, seat.x, seat.y],
    );
  }
  return planId;
}

export async function setSessionSeatingPlan(tx: Tx, scope: SeatScope, eventId: string, sessionId: string, seatingPlanId: string | null) {
  const { rows: sessions } = await tx.query(
    `SELECT id, sold_count, reserved_count FROM public.ticketing_sessions
      WHERE id=$1 AND event_id=$2 AND client_id=$3 AND brand_id=$4 FOR UPDATE`,
    [sessionId, eventId, scope.clientId, scope.brandId],
  );
  if (!sessions[0]) throw new DomainError("session_not_found");
  if (seatingPlanId && (Number(sessions[0].sold_count) > 0 || Number(sessions[0].reserved_count) > 0)) throw new DomainError("seating_plan_locked_by_sales");
  const { rows: reserved } = await tx.query(
    `SELECT 1 FROM public.ticketing_seat_reservations
      WHERE session_id=$1 AND status IN ('held','assigned') LIMIT 1`,
    [sessionId],
  );
  if (reserved.length) throw new DomainError("seating_plan_locked_by_sales");
  if (seatingPlanId) {
    const { rows } = await tx.query(
      `SELECT id FROM public.ticketing_seating_plans
        WHERE id=$1 AND event_id=$2 AND client_id=$3 AND brand_id=$4`,
      [seatingPlanId, eventId, scope.clientId, scope.brandId],
    );
    if (!rows[0]) throw new DomainError("seating_plan_not_found");
  }
  await tx.query(
    `UPDATE public.ticketing_sessions SET seating_plan_id=$5
      WHERE id=$1 AND event_id=$2 AND client_id=$3 AND brand_id=$4`,
    [sessionId, eventId, scope.clientId, scope.brandId, seatingPlanId],
  );
}

export async function listSessionSeats(db: Db, scope: SeatScope, sessionId: string) {
  const { rows } = await db.query(
    `SELECT s.id, s.section, s.row_label AS "rowLabel", s.seat_label AS "seatLabel", s.x, s.y,
            CASE WHEN r.status IN ('held','assigned') THEN 'occupied' ELSE 'available' END AS status
       FROM public.ticketing_sessions se
       JOIN public.ticketing_seats s ON s.seating_plan_id=se.seating_plan_id
         AND s.event_id=se.event_id AND s.client_id=se.client_id AND s.brand_id=se.brand_id AND s.active
       LEFT JOIN public.ticketing_seat_reservations r ON r.session_id=se.id AND r.seat_id=s.id
         AND r.status IN ('held','assigned')
      WHERE se.id=$1 AND se.client_id=$2 AND se.brand_id=$3
      ORDER BY s.section,s.row_label,s.seat_label`,
    [sessionId, scope.clientId, scope.brandId],
  );
  return rows;
}

/** Reserve exactly one unique physical seat per admission, for every session covered by a pass. */
export async function reserveHoldSeats(tx: Tx, scope: SeatScope, holdId: string, seatIds: string[]) {
  // General-admission carts need no seat locks. In particular, avoid taking a second
  // session-row lock after the hold inventory trigger has already updated capacity.
  if (seatIds.length === 0) {
    const { rows } = await tx.query(
      `SELECT h.status, s.seating_plan_id AS "seatingPlanId"
         FROM public.ticketing_holds h JOIN public.ticketing_sessions s ON s.id=h.session_id
        WHERE h.id=$1 AND h.client_id=$2 AND h.brand_id=$3`,
      [holdId, scope.clientId, scope.brandId],
    );
    const hold = rows[0];
    if (!hold || hold.status !== "active") throw new DomainError("hold_not_active");
    if (hold.seatingPlanId) throw new DomainError("seat_selection_count_mismatch");
    return;
  }
  const { rows } = await tx.query(
    `SELECT h.id,h.event_id AS "eventId",h.session_id AS "sessionId",h.quantity,h.status,
            s.seating_plan_id AS "seatingPlanId"
       FROM public.ticketing_holds h JOIN public.ticketing_sessions s ON s.id=h.session_id
      WHERE h.id=$1 AND h.client_id=$2 AND h.brand_id=$3 FOR UPDATE OF h,s`,
    [holdId, scope.clientId, scope.brandId],
  );
  const hold = rows[0];
  if (!hold || hold.status !== "active") throw new DomainError("hold_not_active");
  const unique = [...new Set(seatIds)];
  if (unique.length !== seatIds.length) throw new DomainError("duplicate_seat_selection");
  if (!hold.seatingPlanId) {
    if (unique.length) throw new DomainError("session_has_no_seating_plan");
    return;
  }
  if (unique.length !== Number(hold.quantity)) throw new DomainError("seat_selection_count_mismatch");
  const { rows: covered } = await tx.query(
    `SELECT s.id,s.seating_plan_id AS "seatingPlanId"
       FROM public.ticketing_sessions s
      WHERE s.id=$1 AND s.event_id=$2 AND s.client_id=$3 AND s.brand_id=$4
      UNION ALL
     SELECT s.id,s.seating_plan_id
       FROM public.ticketing_hold_pass_seats p JOIN public.ticketing_sessions s ON s.id=p.session_id
      WHERE p.hold_id=$5 AND p.event_id=$2 AND p.client_id=$3 AND p.brand_id=$4
      ORDER BY id`,
    [hold.sessionId, hold.eventId, scope.clientId, scope.brandId, holdId],
  );
  if (covered.some((s: { seatingPlanId: string | null }) => s.seatingPlanId !== hold.seatingPlanId)) {
    throw new DomainError("pass_seating_plan_mismatch");
  }
  const placeholders = unique.map((_, i) => `($${i + 1}::uuid)`).join(",");
  const { rows: selected } = await tx.query(
    `SELECT id FROM public.ticketing_seats WHERE seating_plan_id=$${unique.length + 1}
       AND event_id=$${unique.length + 2} AND client_id=$${unique.length + 3} AND brand_id=$${unique.length + 4}
       AND active AND id IN (SELECT seat_id FROM (VALUES ${placeholders}) v(seat_id)) FOR UPDATE`,
    [...unique, hold.seatingPlanId, hold.eventId, scope.clientId, scope.brandId],
  );
  if (selected.length !== unique.length) throw new DomainError("seat_not_found");
  for (const session of covered) {
    for (const seatId of unique) {
      await mapDbErrors(() => tx.query(
        `INSERT INTO public.ticketing_seat_reservations(client_id,brand_id,event_id,seating_plan_id,session_id,seat_id,hold_id)
         VALUES($1,$2,$3,$4,$5,$6,$7)`,
        [scope.clientId, scope.brandId, hold.eventId, hold.seatingPlanId, session.id, seatId, holdId],
      ));
    }
  }
}
