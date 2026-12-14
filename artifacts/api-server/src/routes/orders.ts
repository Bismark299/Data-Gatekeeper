import { Router, type IRouter } from "express";
import { eq, and, or, desc, isNull, ilike, gte, lte, count, type SQL } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { parsePage, parseDateRange } from "../lib/pagination";
import { z } from "zod";
import { db, ordersTable, bundlesTable, walletsTable, walletLedgerTable, usersTable, topupghBatchesTable } from "@workspace/db";
import {
  CreateOrderBody,
  GetOrderParams,
} from "@workspace/api-zod";
import { requireAuth, requireAdmin } from "../middlewares/auth";
import { getOrCreateWallet, insertLedgerEntry } from "./wallet";
import { dispatchOrder } from "../lib/dispatch";
import { extractDeliveryInfo } from "../lib/topupgh";

const router: IRouter = Router();

function formatOrder(o: typeof ordersTable.$inferSelect, network?: string | null) {
  return {
    id: o.id,
    userId: o.userId,
    bundleId: o.bundleId,
    bundleName: o.bundleName,
    bundleData: o.bundleData,
    network: network ?? null,
    price: Number(o.price),
    status: o.status,
    delivered: o.delivered ?? null,
    phoneNumber: o.phoneNumber,
    createdAt: o.createdAt.toISOString(),
  };
}

router.get("/orders", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session.userId!;
  const q = req.query as Record<string, string>;

  // Filters shared by the list query and the status-count aggregation
  // (everything except the status/phase filter itself).
  const scopeConds: SQL[] = [eq(ordersTable.userId, userId)];
  if (q.phone && q.phone.trim()) {
    scopeConds.push(ilike(ordersTable.phoneNumber, `%${q.phone.trim().replace(/\D/g, "")}%`));
  }
  const { from, to } = parseDateRange(q.dateFrom, q.dateTo);
  if (from) scopeConds.push(gte(ordersTable.createdAt, from));
  if (to)   scopeConds.push(lte(ordersTable.createdAt, to));

  const conditions = [...scopeConds];
  switch (q.status) {
    case "pending":    conditions.push(eq(ordersTable.status, "paid"), isNull(ordersTable.delivered)); break;
    case "processing": conditions.push(eq(ordersTable.status, "paid"), eq(ordersTable.delivered, "processing")); break;
    case "completed":  conditions.push(eq(ordersTable.status, "paid"), eq(ordersTable.delivered, "delivered")); break;
    case "failed":     conditions.push(or(eq(ordersTable.status, "failed"), eq(ordersTable.delivered, "failed"))!); break;
    case "cancelled":  conditions.push(eq(ordersTable.status, "cancelled")); break;
    case "refunded":   conditions.push(eq(ordersTable.status, "refunded")); break;
  }

  const { wantsPage, page, pageSize, offset } = parsePage(q);

  const baseQuery = db
    .select({ order: ordersTable, network: bundlesTable.network, deliveryData: topupghBatchesTable.deliveryData })
    .from(ordersTable)
    .leftJoin(bundlesTable, eq(bundlesTable.id, ordersTable.bundleId))
    .leftJoin(topupghBatchesTable, eq(topupghBatchesTable.id, ordersTable.topupghBatchId))
    .where(and(...conditions))
    .orderBy(desc(ordersTable.createdAt));

  const fmt = (r: Awaited<ReturnType<typeof baseQuery.execute>>[number]) => ({
    ...formatOrder(r.order, r.network),
    delivery: extractDeliveryInfo(r.deliveryData).get(r.order.phoneNumber) ?? null,
  });

  if (!wantsPage) {
    // Legacy shape: bounded plain array.
    res.json((await baseQuery.limit(500)).map(fmt));
    return;
  }

  const [[{ total }], rows, statusRows] = await Promise.all([
    db.select({ total: count() }).from(ordersTable).where(and(...conditions)),
    baseQuery.limit(pageSize).offset(offset),
    // Raw (status, delivered) counts within the date/phone scope but ignoring
    // the active status filter — the client maps these onto phase buckets.
    db.select({ status: ordersTable.status, delivered: ordersTable.delivered, cnt: count() })
      .from(ordersTable)
      .where(and(...scopeConds))
      .groupBy(ordersTable.status, ordersTable.delivered),
  ]);

  res.json({
    total: Number(total),
    page,
    pageSize,
    statusCounts: statusRows.map(r => ({ status: r.status, delivered: r.delivered, count: Number(r.cnt) })),
    data: rows.map(fmt),
  });
});

router.post("/orders", requireAdmin, async (req, res): Promise<void> => {
  const parsed = CreateOrderBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { bundleId, phoneNumber } = parsed.data;
  const userId = req.session.userId!;

  const [bundle] = await db
    .select()
    .from(bundlesTable)
    .where(and(eq(bundlesTable.id, bundleId), eq(bundlesTable.isActive, true)));

  if (!bundle) {
    res.status(400).json({ error: "Bundle not found or inactive" });
    return;
  }

  if (!phoneNumber || phoneNumber.trim().length < 7) {
    res.status(400).json({ error: "Invalid phone number" });
    return;
  }

  const [currentUser] = await db.select({ role: usersTable.role }).from(usersTable).where(eq(usersTable.id, userId));
  const userRole = currentUser?.role ?? "user";
  const effectivePrice =
    userRole === "dealer" ? bundle.dealerPrice :
    userRole === "agent"  ? bundle.agentPrice  :
    bundle.price;

  if (effectivePrice == null) {
    res.status(400).json({ error: `This bundle is not priced for ${userRole} accounts. Contact admin.` });
    return;
  }

  const [order] = await db
    .insert(ordersTable)
    .values({
      userId,
      bundleId: bundle.id,
      bundleName: bundle.name,
      bundleData: bundle.dataAmount,
      price: effectivePrice,
      buyingCost: bundle.price,
      status: "paid",
      phoneNumber: phoneNumber.trim(),
    })
    .returning();

  // Fire-and-forget dispatch (routed by network)
  dispatchOrder({
    orderId:    order.id,
    network:    bundle.network,
    phone:      order.phoneNumber,
    bundleData: order.bundleData,
  }).then(async (outcome) => {
    if (outcome.dispatched) {
      const refCol = outcome.provider === "mcbis"
        ? { mcbisReference: outcome.reference }
        : { ckgodswayReference: outcome.reference };
      await db.update(ordersTable)
        .set({ delivered: "processing", ...refCol })
        .where(and(eq(ordersTable.id, order.id), eq(ordersTable.status, "paid"), isNull(ordersTable.delivered)));
    }
  }).catch(() => {});

  res.status(201).json(formatOrder(order));
});

// Direct purchase: atomically checks balance, debits wallet, creates order, and writes ledger entry.
// Uses SELECT FOR UPDATE to prevent concurrent double-spend.
router.post("/orders/purchase", requireAuth, async (req, res): Promise<void> => {
  const parsed = CreateOrderBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { bundleId, phoneNumber } = parsed.data;
  const userId = req.session.userId!;

  const [bundle] = await db
    .select()
    .from(bundlesTable)
    .where(and(eq(bundlesTable.id, bundleId), eq(bundlesTable.isActive, true)));

  if (!bundle) {
    res.status(400).json({ error: "Bundle not found or inactive" });
    return;
  }

  if (!phoneNumber || phoneNumber.trim().length < 7) {
    res.status(400).json({ error: "Invalid phone number" });
    return;
  }

  const [currentUser2] = await db.select({ role: usersTable.role }).from(usersTable).where(eq(usersTable.id, userId));
  const userRole = currentUser2?.role ?? "user";
  const rawPrice =
    userRole === "dealer" ? bundle.dealerPrice :
    userRole === "agent"  ? bundle.agentPrice  :
    bundle.price;

  if (rawPrice == null) {
    res.status(400).json({ error: `This bundle is not priced for ${userRole} accounts. Contact admin.` });
    return;
  }

  const price = parseFloat(rawPrice);

  await getOrCreateWallet(userId);

  let order: typeof ordersTable.$inferSelect;

  try {
    order = await db.transaction(async (tx) => {
      const [wallet] = await tx
        .select()
        .from(walletsTable)
        .where(eq(walletsTable.userId, userId))
        .for("update");

      if (!wallet) throw Object.assign(new Error("Wallet not found"), { status: 404 });

      const balance = parseFloat(wallet.balance);
      if (balance < price) {
        throw Object.assign(
          new Error(`Insufficient balance. Need GH₵${price.toFixed(2)}, have GH₵${balance.toFixed(2)}`),
          { status: 400 }
        );
      }

      const newBalance = (balance - price).toFixed(2);
      await tx
        .update(walletsTable)
        .set({ balance: newBalance })
        .where(eq(walletsTable.userId, userId));

      const [created] = await tx
        .insert(ordersTable)
        .values({
          userId,
          bundleId: bundle.id,
          bundleName: bundle.name,
          bundleData: bundle.dataAmount,
          price: rawPrice,
          buyingCost: bundle.price,
          status: "paid",
          phoneNumber: phoneNumber.trim(),
        })
        .returning();

      // Write immutable ledger entry for this debit
      await insertLedgerEntry(
        tx,
        userId,
        -price,
        "debit",
        "order",
        `order-${created.id}`,
        `${bundle.name} → ${phoneNumber.trim()}`,
      );

      return created;
    });
  } catch (err: unknown) {
    const e = err as { message?: string; status?: number };
    res.status(e.status ?? 500).json({ error: e.message ?? "Purchase failed" });
    return;
  }

  // Fire-and-forget dispatch (routed by network)
  dispatchOrder({
    orderId:    order.id,
    network:    bundle.network,
    phone:      order.phoneNumber,
    bundleData: order.bundleData,
  }).then(async (outcome) => {
    if (outcome.dispatched) {
      const refCol = outcome.provider === "mcbis"
        ? { mcbisReference: outcome.reference }
        : { ckgodswayReference: outcome.reference };
      await db.update(ordersTable)
        .set({ delivered: "processing", ...refCol })
        .where(and(eq(ordersTable.id, order.id), eq(ordersTable.status, "paid"), isNull(ordersTable.delivered)));
    }
  }).catch(() => {});

  res.status(201).json(formatOrder(order));
});

// ─── BULK ORDER ──────────────────────────────────────────────────────────────

const BulkOrderBody = z.object({
  items: z.array(z.object({
    phone: z.string().regex(/^\d{10}$/, "Phone must be exactly 10 digits"),
    gb: z.number().int().positive().max(100),
  })).min(1).max(50),
  network: z.string().min(1),
});

router.post("/orders/bulk", requireAuth, async (req, res): Promise<void> => {
  const parsed = BulkOrderBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid bulk order data", details: parsed.error.issues }); return; }

  const userId = req.session.userId!;

  // 1. Load user role for pricing
  const [currentUser] = await db.select({ role: usersTable.role }).from(usersTable).where(eq(usersTable.id, userId));
  const userRole = currentUser?.role ?? "agent";

  // 2. Load admin bundles for this network
  const networkBundles = await db
    .select()
    .from(bundlesTable)
    .where(and(eq(bundlesTable.isActive, true), eq(bundlesTable.network, parsed.data.network)));

  // 3. Build GB → bundle map
  const gbMap = new Map<number, typeof bundlesTable.$inferSelect>();
  for (const b of networkBundles) {
    const m = b.dataAmount.match(/^(\d+)\s*GB$/i);
    if (m) { const gb = parseInt(m[1], 10); if (!gbMap.has(gb)) gbMap.set(gb, b); }
  }

  // 4. Resolve items — skip unmatched GB sizes
  const skipped: Array<{ phone: string; gb: number; reason: string }> = [];
  const resolved: Array<{ phone: string; bundle: typeof bundlesTable.$inferSelect; price: number }> = [];

  for (const item of parsed.data.items) {
    const b = gbMap.get(item.gb);
    if (!b) {
      skipped.push({ phone: item.phone, gb: item.gb, reason: `No ${item.gb}GB bundle available` });
      continue;
    }
    const rawPrice = userRole === "dealer" ? b.dealerPrice : userRole === "agent" ? b.agentPrice : b.price;
    if (rawPrice == null) {
      skipped.push({ phone: item.phone, gb: item.gb, reason: `Bundle not priced for ${userRole}` });
      continue;
    }
    resolved.push({ phone: item.phone, bundle: b, price: parseFloat(rawPrice) });
  }

  if (resolved.length === 0) {
    res.status(400).json({ error: "No valid orders to process.", skipped }); return;
  }

  const totalCost = resolved.reduce((s, i) => s + i.price, 0);

  await getOrCreateWallet(userId);

  type OrderRow = typeof ordersTable.$inferSelect;
  let inserted: OrderRow[] = [];

  try {
    inserted = await db.transaction(async (tx) => {
      const [wallet] = await tx
        .select()
        .from(walletsTable)
        .where(eq(walletsTable.userId, userId))
        .for("update");

      const balance = parseFloat(wallet?.balance ?? "0");
      if (balance < totalCost) {
        throw Object.assign(
          new Error(`Insufficient wallet balance. Need GH₵${totalCost.toFixed(2)}, have GH₵${balance.toFixed(2)}`),
          { status: 400 }
        );
      }

      await tx
        .update(walletsTable)
        .set({ balance: sql`balance - ${totalCost.toFixed(2)}::numeric` })
        .where(eq(walletsTable.userId, userId));

      await insertLedgerEntry(
        tx, userId, -totalCost, "debit", "bulk_order",
        `BULK-${userId}-${Date.now()}`,
        `Bulk order: ${resolved.length} item(s) on ${parsed.data.network.toUpperCase()}`,
      );

      const rows = await tx.insert(ordersTable).values(
        resolved.map(item => ({
          userId,
          bundleId: item.bundle.id,
          bundleName: item.bundle.name,
          bundleData: item.bundle.dataAmount,
          price: item.price.toFixed(2),
          buyingCost: item.bundle.price,
          status: "paid" as const,
          phoneNumber: item.phone,
        }))
      ).returning();

      return rows;
    });
  } catch (err: unknown) {
    const e = err as { message?: string; status?: number };
    res.status(e.status ?? 500).json({ error: e.message ?? "Bulk order failed" }); return;
  }

  res.status(201).json({
    processed: inserted.length,
    skipped,
    totalCost: +totalCost.toFixed(2),
    orders: inserted.map(o => formatOrder(o, parsed.data.network)),
  });

  // Auto-dispatch MTN bulk orders to McbisSolution (fire-and-forget)
  for (let i = 0; i < inserted.length; i++) {
    const order   = inserted[i];
    const network = resolved[i].bundle.network;
    dispatchOrder({
      orderId:    order.id,
      network,
      phone:      order.phoneNumber,
      bundleData: order.bundleData,
    }).then(async (outcome) => {
      if (outcome.dispatched) {
        const refCol = outcome.provider === "mcbis"
          ? { mcbisReference: outcome.reference }
          : { ckgodswayReference: outcome.reference };
        await db.update(ordersTable)
          .set({ delivered: "processing", ...refCol })
          .where(and(eq(ordersTable.id, order.id), eq(ordersTable.status, "paid"), isNull(ordersTable.delivered)));
      }
    }).catch(() => {/* non-fatal */});
  }
});

router.get("/orders/delivery-speed", requireAuth, async (req, res): Promise<void> => {
  const networkRaw = typeof req.query.network === "string" ? req.query.network.trim().toLowerCase() : "";
  const allowedNetworks = new Set(["mtn", "telecel", "at-ishare", "at-bigtime"]);
  const networkFilter = allowedNetworks.has(networkRaw) ? networkRaw : null;

  const since = new Date(Date.now() - 48 * 60 * 60 * 1000);
  const conds: SQL[] = [
    eq(ordersTable.status, "paid"),
    eq(ordersTable.delivered, "delivered"),
    gte(ordersTable.updatedAt, since),
  ];
  if (networkFilter) conds.push(eq(bundlesTable.network, networkFilter));

  const rows = await db
    .select({
      id: ordersTable.id,
      bundleData: ordersTable.bundleData,
      network: bundlesTable.network,
      createdAt: ordersTable.createdAt,
      updatedAt: ordersTable.updatedAt,
    })
    .from(ordersTable)
    .leftJoin(bundlesTable, eq(bundlesTable.id, ordersTable.bundleId))
    .where(and(...conds))
    .orderBy(desc(ordersTable.updatedAt))
    .limit(10);

  const durations = rows
    .map((r) => Math.max(1, Math.round((r.updatedAt.getTime() - r.createdAt.getTime()) / 60000)))
    .filter((m) => Number.isFinite(m) && m <= 24 * 60);

  const averageMinutes = durations.length > 0
    ? Math.round(durations.reduce((s, n) => s + n, 0) / durations.length)
    : null;

  res.json({
    network: networkFilter,
    checkedAt: new Date().toISOString(),
    averageMinutes,
    sampleCount: durations.length,
    recent: rows.slice(0, 2).map((r) => ({
      id: r.id,
      network: r.network ?? null,
      bundleData: r.bundleData,
      placedAt: r.createdAt.toISOString(),
      deliveredAt: r.updatedAt.toISOString(),
      durationMinutes: Math.max(1, Math.round((r.updatedAt.getTime() - r.createdAt.getTime()) / 60000)),
    })),
  });
});

router.get("/orders/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = GetOrderParams.safeParse({ id: raw });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const userId = req.session.userId!;
  const userRole = req.session.userRole!;

  const [order] = await db
    .select()
    .from(ordersTable)
    .where(eq(ordersTable.id, params.data.id));

  if (!order) {
    res.status(404).json({ error: "Order not found" });
    return;
  }

  if (userRole !== "admin" && order.userId !== userId) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  res.json(formatOrder(order));
});

export default router;
