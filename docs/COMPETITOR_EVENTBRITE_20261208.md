# ALKAO — Direct competitor benchmark: Eventbrite

Date: 2026-12-08 · Scope: assigned seating, checkout, event operations, fees and growth.

## Sources checked

- Eventbrite Canada Reserved Seating: https://www.eventbrite.ca/organizer/features/reserved-seating/
- Eventbrite Reserved Seating product page: https://www.eventbrite.com/features/reserved-seating/
- Eventbrite Help Center — manage reserved seating: https://www.eventbrite.com/help/en-us/articles/216108/
- Eventbrite Canada organizer pricing: https://www.eventbrite.ca/organizer/pricing/
- Eventbrite Canada pricing Help Center: https://www.eventbrite.ca/help/en-us/articles/755615/how-much-does-it-cost-for-organizers-to-use-eventbrite/
- Eventbrite November 2026 roadmap: https://www.eventbrite.ca/product-updates/roadmap-2026/

## Competitor position

Eventbrite's reserved seating is a mature, integrated product, not merely a seat picker. Its official product materials describe venue maps with sections, rows, individual seats, aisles, accessible seating, stages/objects/text, drag-and-drop layout, ticket tiers and section/seat pricing, holds for VIP/staff/sponsors, automatic best-available seat selection, buyer seat choice in checkout, QR ticket seat assignment, check-in integration, real-time section sales analytics, and a reserved-seating dashboard showing sold/held/available seats. Its help center also documents printable venue maps, order management and adding attendees.

The November 2026 roadmap says the reserved-seating experience is being rebuilt, and lists anti-bot checks already added to checkout; automated waitlist re-offers and anti-scalping improvements are on the roadmap. The roadmap wording indicates planned work, not necessarily a universally released feature.

## Public pricing (Canada)

The Eventbrite Canada organizer pricing page currently displays 3.7% + C$1.79 per paid ticket plus 2.9% payment processing per order, while the Eventbrite Canada Help Center lists 3.5% + C$1.29 per paid ticket plus 2.9% per order. These official pages conflict. Treat the exact rate as account/event-specific and confirm in the organizer's own fee preview before using a numeric sales comparison. Free events are advertised as fee-free; fees can be passed to buyers or absorbed by the organizer.

## ALKAO comparison — verified source status

| Capability | Eventbrite | ALKAO status after Run 115 |
|---|---|---|
| Section/row/seat map | Yes; detailed custom venue maps | Initial rectangular grid, one section per event; no drag/drop or venue objects |
| Aisles, accessibility, tables/objects | Documented | Not implemented |
| Seat holds and duplicate protection | Documented | PostgreSQL live-seat uniqueness + transactional hold reservations added in branch; CI pending |
| Buyer seat selection | Integrated checkout | Buyer picker added; CI pending |
| Ticket QR seat details | Documented | Ticket-seat DB association added; buyer ticket display and scanner seat presentation not yet verified |
| Tiered pricing by section/seat | Documented | Not implemented; current ticket types/pricing are event-level |
| Best-available assignment | Documented | Not implemented |
| Print venue map / seated dashboard | Documented | Not implemented |
| Seat sales analytics by section | Documented | Not implemented |
| Waitlist auto-re-offer | On Eventbrite roadmap (Nov 2026) | ALKAO issue #120 is a proposal/documented branch only; no certified FIFO code yet |
| Anti-bot / anti-scalping | Anti-bot check described as shipped; anti-scalping on roadmap | Not certified in ALKAO |
| Marketplace discovery and marketing | Eventbrite marketplace, ads, email, audiences | ALKAO has branded storefront, share/UTM and campaign components; equivalent marketplace reach is not established |

## Competitive assessment

Eventbrite currently leads ALKAO in seat-map sophistication, organizer tooling, discoverability, and proven end-to-end production maturity. Run 115 closes only the first core gap: tenant-isolated seat inventory, hold-time locking, buyer seat selection and a basic /ops layout editor. It does not yet match Eventbrite's full venue builder or operational dashboard.

ALKAO's defensible direction is a merchant-owned, tenant-isolated ticketing system integrated with TAKATAK identity, marketing and operational services, rather than trying to replicate Eventbrite's marketplace scale. Preserve independent merchant data and revenue boundaries. The next seat iterations should prioritize: visual drag/drop and multiple sections; aisles/accessibility/objects; per-section ticket tiers; manual/VIP holds; best-available; visible seat assignment on buyer ticket and scanner; printable maps; section-level reporting.

## Verification limits

This benchmark uses official Eventbrite product, help, pricing and roadmap pages. Product marketing describes advertised capabilities, not a hands-on acceptance test. Feature availability can vary by market, plan and event type. ALKAO code status is source-level only until PR #127 CI is green and owner-approved deployment evidence exists.
