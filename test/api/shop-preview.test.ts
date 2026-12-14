import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { testApp, type TestApp } from "../helpers/app.js";
import { createTestDatabase, type TestDatabase } from "../helpers/db.js";
import { seedTwoTenants, type SeedResult } from "../helpers/seed.js";

// Run 53: a shared shop link shows the event's title, photo and Brand. Synthetic data only.

let db: TestDatabase;
let seed: SeedResult;
let app: TestApp;

beforeAll(async () => {
  db = await createTestDatabase();
  seed = await seedTwoTenants(db.pool);
  app = testApp(db.pool, { publicUrl: "https://billets.example.test/" });
});

afterAll(async () => {
  await db?.drop();
});

const html = async (path: string) => {
  const res = await app.request(path);
  return { status: res.status, headers: res.headers, body: await res.text() };
};
const meta = (body: string, property: string) => new RegExp(`<meta (?:property|name)="${property}" content="([^"]*)" />`).exec(body)?.[1] ?? null;

describe("shared shop links", () => {
  it("name the published event, its photo and its Brand", async () => {
    const t = seed.havana;
    await db.pool.query(
      `UPDATE public.ticketing_events SET title = 'Nuit des lanternes', description = 'Feux, musique et guimauves sous les étoiles.',
         image_url = 'https://cdn.example.com/events/nuit.jpg' WHERE id = $1`,
      [t.eventId],
    );
    const { status, body } = await html(`/acheter/${t.clientId}/${t.brandId}/${t.eventId}`);
    expect(status).toBe(200);
    expect(body).toContain("<title>Nuit des lanternes — Havana Resort — Événements</title>");
    expect(body).toContain('<main class="boot server-preview" data-server-preview><h1>Nuit des lanternes</h1>');
    expect(body).toContain("<strong>Havana Resort — Événements</strong>");
    expect(body).toContain("<p>Feux, musique et guimauves sous les étoiles.</p>");
    expect(meta(body, "og:title")).toBe("Nuit des lanternes — Havana Resort — Événements");
    expect(meta(body, "og:description")).toBe("Feux, musique et guimauves sous les étoiles.");
    expect(meta(body, "og:image")).toBe("https://cdn.example.com/events/nuit.jpg");
    const canonical = `https://billets.example.test/acheter/${t.clientId}/${t.brandId}/${t.eventId}`;
    expect(meta(body, "og:url")).toBe(canonical);
    expect(meta(body, "og:locale")).toBe("fr_CA");
    expect(body).toContain(`<link rel="canonical" href="${canonical}" />`);
    expect(body).toContain(`<link rel="alternate" hreflang="fr-CA" href="${canonical}" />`);
    expect(body).toContain(`<link rel="alternate" hreflang="en-CA" href="${canonical}?lang=en" />`);
    expect(body).toContain(`<link rel="alternate" hreflang="x-default" href="${canonical}" />`);
    expect(meta(body, "og:site_name")).toBe("Havana Resort — Événements");
    expect(meta(body, "twitter:card")).toBe("summary_large_image");
    const en = await html(`/acheter/${t.clientId}/${t.brandId}/${t.eventId}?lang=en`);
    expect(en.body).toContain('<html lang="en-CA">');
    expect(meta(en.body, "og:locale")).toBe("en_CA");
    expect(meta(en.body, "og:url")).toBe(`${canonical}?lang=en`);
    expect(en.body).toContain(`<link rel="canonical" href="${canonical}?lang=en" />`);
    // The app still loads as before.
    expect(body).toContain('<script type="module" src="/shop/app.js"></script>');
  });

  it("escape what staff typed, and never use an image that is not https", async () => {
    const t = seed.havana;
    await db.pool.query(
      `UPDATE public.ticketing_events SET title = $2, description = NULL, image_url = NULL WHERE id = $1`,
      [t.eventId, `Soirée "spéciale" <script>alert(1)</script> $& $1`],
    );
    const { body } = await html(`/acheter/${t.clientId}/${t.brandId}/${t.eventId}`);
    expect(body).not.toContain("<script>alert(1)</script>");
    expect(body).toContain("<h1>Soirée &quot;spéciale&quot; &lt;script&gt;alert(1)&lt;/script&gt; $&amp; $1</h1>");
    expect(meta(body, "og:title")).toBe("Soirée &quot;spéciale&quot; &lt;script&gt;alert(1)&lt;/script&gt; $&amp; $1 — Havana Resort — Événements");
    // No description: the place and "Billets en ligne".
    expect(meta(body, "og:description")).toMatch(/· Billets en ligne$/);
    expect(meta(body, "og:image")).toBeNull();
    expect(meta(body, "twitter:card")).toBe("summary");
  });

  it("reveal nothing for a draft event, an unknown event or a closed ticketing", async () => {
    const t = seed.havana;
    const plain = (response: Awaited<ReturnType<typeof html>>) => {
      expect(response.body).toContain("<title>Billetterie</title>");
      expect(meta(response.body, "og:title")).toBeNull();
      expect(response.body).not.toContain("Nuit des lanternes");
      expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    };
    await db.pool.query(`UPDATE public.ticketing_events SET status = 'draft' WHERE id = $1`, [t.eventId]);
    plain(await html(`/acheter/${t.clientId}/${t.brandId}/${t.eventId}`));
    await db.pool.query(`UPDATE public.ticketing_events SET status = 'published' WHERE id = $1`, [t.eventId]);
    plain(await html(`/acheter/${t.clientId}/${t.brandId}/${randomUUID()}`));
    // Another Brand's event under this Brand's address.
    plain(await html(`/acheter/${t.clientId}/${t.brandId}/${seed.festi.eventId}`));
    // A Client TAKATAK does not know.
    plain(await html(`/acheter/${randomUUID()}/${randomUUID()}/${t.eventId}`));
  });

  it("revalidates static shop assets with a strong ETag", async () => {
    const first = await app.request("/shop/app.js");
    expect(first.status).toBe(200);
    expect(first.headers.get("cache-control")).toBe("public, max-age=0, must-revalidate");
    const etag = first.headers.get("etag");
    expect(etag).toMatch(/^"[A-Za-z0-9_-]+"$/);
    const second = await app.request("/shop/app.js", { headers: { "if-none-match": etag! } });
    expect(second.status).toBe(304);
    expect(second.headers.get("etag")).toBe(etag);
    expect(await second.text()).toBe("");
  });

  it("name the Brand on its list of events", async () => {
    const t = seed.festi;
    const { body } = await html(`/acheter/${t.clientId}/${t.brandId}`);
    expect(body).toContain("<title>FESTI-ICE</title>");
    expect(meta(body, "og:site_name")).toBe("FESTI-ICE");
  });
});
