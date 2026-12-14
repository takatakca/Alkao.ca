import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "../helpers/db.js";
import { seedTwoTenants } from "../helpers/seed.js";
import { createHold, createOrderFromHold, recordOrderPaid } from "../../src/db/commerce.js";
import { getOrder } from "../../src/db/catalog.js";
import { buildQuote, computeCommission } from "../../src/domain/index.js";
import { reserveHoldSeats } from "../../src/db/seating.js";
import { withTransaction } from "../../src/db/pool.js";
import { SaveSeatingPlan } from "../../src/contracts/api-v1.js";

let db: TestDatabase;
let seed: Awaited<ReturnType<typeof seedTwoTenants>>;
let seatId: string;
let sessionId: string;
let passSessionId: string;
const scope = () => ({ clientId: seed.havana.clientId, brandId: seed.havana.brandId });

beforeAll(async () => {
  db = await createTestDatabase();
  seed = await seedTwoTenants(db.pool);
  await db.pool.query(
    `INSERT INTO public.ticketing_seating_plans(client_id,brand_id,event_id,name)
     VALUES($1,$2,$3,'Main floor') RETURNING id`,
    [seed.havana.clientId, seed.havana.brandId, seed.havana.eventId],
  );
  const { rows: plans } = await db.pool.query<{ id: string }>(
    `SELECT id FROM public.ticketing_seating_plans WHERE event_id=$1 AND client_id=$2 AND brand_id=$3`,
    [seed.havana.eventId, seed.havana.clientId, seed.havana.brandId],
  );
  const { rows: sessionRows } = await db.pool.query<{ id: string }>(
    `INSERT INTO public.ticketing_sessions(client_id,brand_id,event_id,starts_at,capacity,status)
     VALUES($1,$2,$3,now()+interval '45 days',50,'on_sale') RETURNING id`,
    [seed.havana.clientId, seed.havana.brandId, seed.havana.eventId],
  );
  sessionId = sessionRows[0]!.id;
  await db.pool.query(
    `UPDATE public.ticketing_sessions SET seating_plan_id=$2 WHERE id=$1`, [sessionId, plans[0]!.id],
  );
  const { rows: passRows } = await db.pool.query<{ id: string }>(
    `INSERT INTO public.ticketing_sessions(client_id,brand_id,event_id,starts_at,capacity,status,seating_plan_id)
     VALUES($1,$2,$3,now()+interval '46 days',50,'on_sale',$4) RETURNING id`,
    [seed.havana.clientId, seed.havana.brandId, seed.havana.eventId, plans[0]!.id],
  );
  passSessionId = passRows[0]!.id;
  const { rows } = await db.pool.query<{ id: string }>(
    `INSERT INTO public.ticketing_seats(seating_plan_id,client_id,brand_id,event_id,section,row_label,seat_label,x,y)
     VALUES($1,$2,$3,$4,'Main','A','1',100,100) RETURNING id`,
    [plans[0]!.id, seed.havana.clientId, seed.havana.brandId, seed.havana.eventId],
  );
  seatId = rows[0]!.id;
});

afterAll(async () => { await db?.drop(); });

async function createReservedHold() {
  return withTransaction(db.pool, async (tx) => {
    const hold = await createHold(tx, {
      ...scope(), eventId: seed.havana.eventId, sessionId,
      admissions: 1, items: [{ ticketTypeId: seed.havana.types.find((t) => t.kind === "admission")!.id, quantity: 1, unitPriceCents: 1500 }],
      expiresAt: new Date(Date.now() + 60_000),
    });
    await reserveHoldSeats(tx, scope(), hold.id, [seatId]);
    return hold;
  });
}

describe("seating plan contract", () => {
  it("rejects duplicate section/row/seat labels instead of silently collapsing them", () => {
    const parsed = SaveSeatingPlan.safeParse({
      name: "Main floor",
      seats: [
        { section: "Main", rowLabel: "A", seatLabel: "1", x: 10, y: 10 },
        { section: "Main", rowLabel: "A", seatLabel: "1", x: 20, y: 20 },
      ],
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues.some((issue) => issue.message === "duplicate seat label")).toBe(true);
  });
});

describe("assigned seating", () => {
  it("reserves one seat atomically and releases it when the hold is released", async () => {
    const hold = await createReservedHold();
    const { rows } = await db.pool.query(
      `SELECT status FROM public.ticketing_seat_reservations WHERE hold_id=$1 AND session_id=$2`,
      [hold.id, sessionId],
    );
    expect(rows[0]?.status).toBe("held");
    await db.pool.query(`UPDATE public.ticketing_holds SET status='released' WHERE id=$1`, [hold.id]);
    const { rows: released } = await db.pool.query(
      `SELECT status FROM public.ticketing_seat_reservations WHERE hold_id=$1`, [hold.id],
    );
    expect(released[0]?.status).toBe("released");
  });

  it("rejects a second concurrent hold for the same physical seat", async () => {
    const results = await Promise.allSettled([createReservedHold(), createReservedHold()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    const { rows } = await db.pool.query(
      `SELECT count(*)::int AS n FROM public.ticketing_seat_reservations WHERE session_id=$1 AND seat_id=$2 AND status='held'`,
      [sessionId, seatId],
    );
    expect(rows[0]?.n).toBe(1);
    const winner = results.find((r) => r.status === "fulfilled");
    if (winner?.status === "fulfilled") {
      await db.pool.query(`UPDATE public.ticketing_holds SET status='released' WHERE id=$1`, [winner.value.id]);
    }
  });

  it("reserves and releases the selected seat on every festival-pass session", async () => {
    const hold = await withTransaction(db.pool, async (tx) => {
      const created = await createHold(tx, {
        ...scope(), eventId: seed.havana.eventId, sessionId, passSessionIds: [passSessionId],
        admissions: 1, items: [{ ticketTypeId: seed.havana.types.find((t) => t.kind === "admission")!.id, quantity: 1, unitPriceCents: 1500 }],
        expiresAt: new Date(Date.now() + 60_000),
      });
      await reserveHoldSeats(tx, scope(), created.id, [seatId]);
      return created;
    });
    const { rows } = await db.pool.query(
      `SELECT session_id AS "sessionId", status FROM public.ticketing_seat_reservations
        WHERE hold_id=$1 ORDER BY session_id`, [hold.id],
    );
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.sessionId).sort()).toEqual([sessionId, passSessionId].sort());
    expect(rows.every((r) => r.status === "held")).toBe(true);
    await db.pool.query(`UPDATE public.ticketing_holds SET status='released' WHERE id=$1`, [hold.id]);
    const { rows: released } = await db.pool.query(
      `SELECT status FROM public.ticketing_seat_reservations WHERE hold_id=$1`, [hold.id],
    );
    expect(released).toHaveLength(2);
    expect(released.every((r) => r.status === "released")).toBe(true);
  });

  it("assigns the selected seat to the paid ticket on every festival-pass date", async () => {
    const admission = seed.havana.types.find((t) => t.kind === "admission")!;
    const result = buildQuote(seed.havana.types, [{ ticketTypeId: admission.id, quantity: 1 }], "CA-QC");
    if (!result.ok) throw new Error("seat fixture quote invalid");
    const quote = result.quote;
    const { holdId, orderId } = await withTransaction(db.pool, async (tx) => {
      const hold = await createHold(tx, {
        ...scope(), eventId: seed.havana.eventId, sessionId, passSessionIds: [passSessionId],
        admissions: quote.admissions,
        items: quote.lines.map((line) => ({ ticketTypeId: line.ticketTypeId, quantity: line.quantity, unitPriceCents: line.unitPriceCents })),
        expiresAt: new Date(Date.now() + 60_000),
      });
      await reserveHoldSeats(tx, scope(), hold.id, [seatId]);
      const order = await createOrderFromHold(tx, {
        ...scope(), holdId: hold.id, buyer: { email: "seat-pass@example.com", fullName: "Seat Pass" },
        quote, commissionCents: computeCommission({ rateBps: 500, fixedCentsPerPaidAdmission: 50 }, quote),
      });
      await recordOrderPaid(tx, scope(), order.id, new Date());
      return { holdId: hold.id, orderId: order.id };
    });
    const { rows } = await db.pool.query(
      "SELECT session_id AS \"sessionId\", ticket_id AS \"ticketId\", status FROM public.ticketing_seat_reservations WHERE hold_id=$1 ORDER BY session_id", [holdId],
    );
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.status === "assigned" && row.ticketId)).toBe(true);
    expect(new Set(rows.map((row) => row.ticketId)).size).toBe(1);
    const order = await getOrder(db.pool, scope(), orderId);
    const ticket = (order.tickets as Array<{ seats: Array<{ section: string; rowLabel: string; seatLabel: string }> }>)[0]!;
    expect(ticket.seats).toHaveLength(2);
    expect(ticket.seats.every((seat) => seat.section === "Main" && seat.rowLabel === "A" && seat.seatLabel === "1")).toBe(true);
  });
  it("does not accept a seat from another tenant or seating plan", async () => {
    await expect(withTransaction(db.pool, async (tx) => {
      const hold = await createHold(tx, {
        ...scope(), eventId: seed.havana.eventId, sessionId,
        admissions: 1, items: [{ ticketTypeId: seed.havana.types.find((t) => t.kind === "admission")!.id, quantity: 1, unitPriceCents: 1500 }],
        expiresAt: new Date(Date.now() + 60_000),
      });
      await reserveHoldSeats(tx, scope(), hold.id, ["00000000-0000-4000-8000-000000000001"]);
    })).rejects.toBeTruthy();
  });
});
