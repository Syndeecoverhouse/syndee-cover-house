# Minshop feature integration plan

Target application: Syndee Cover House (Cloudflare Worker + D1 + static storefront).
Reference project: Minshop (Astro SSR + Cloudflare Workers + D1 + R2).

## Safety decision

Do not merge Minshop's application code or replace the existing Worker. The two apps have different runtime and data models. Reuse selected patterns and adapt them to the current Worker.

All integration work is isolated on the `minshop-feature-integration` branch. Keep `main` unchanged until changes are tested and reviewed.

## Existing Syndee features to preserve

- Product families with multiple compatible phone models and colour variants.
- A reusable phone brand / series / model catalogue.
- Per-model-and-colour price, regular price, stock, SKU, active state and gallery.
- One listing-level thumbnail and one listing-level video with a captured poster frame.
- Product detail gallery, model/colour selection, phone finder and WhatsApp cart checkout.
- D1-backed product catalogue and authenticated admin APIs.

## Main gap identified

The current storefront checkout creates a WhatsApp message and opens WhatsApp. It does not persist an order in D1. The admin dashboard currently focuses on catalogue management, so there is no durable order history, order-status workflow, or admin order queue.

## Proposed integration stages

1. **Order intake and records**
   - Add additive D1 tables for orders and order-item snapshots.
   - Save customer name, phone, delivery address, selected model/colour, SKU, quantity and price snapshot.
   - Generate a human-readable order reference.
   - Keep WhatsApp as the customer contact/confirmation channel.

2. **Safe stock reservation**
   - Reuse Minshop's conditional, transactional reservation approach, adapted to Syndee's JSON variant records.
   - Reserve finite stock when an order is accepted into the order workflow.
   - Release reservations exactly once on rejection/cancellation/expiry.
   - Treat stock set to null as untracked/unlimited, matching current catalogue behavior.

3. **Admin order management**
   - Add an Orders area without disturbing the existing product editor.
   - Show new/pending orders and customer details.
   - Support confirm, reject, status updates and order lookup.

4. **Notifications and exports**
   - Add admin notification cues and customer status messages through the existing WhatsApp workflow first.
   - Consider email/provider integrations only when credentials and costs are understood.
   - Add CSV export and backup guidance.

## Minshop patterns worth adapting

- Transactional stock reservations and idempotent release.
- Order/item snapshots rather than relying on mutable product records.
- Explicit order lifecycle states.
- Server-side validation and authoritative price/stock checks.
- Admin order list, filtering and CSV export patterns.

## Patterns not to copy directly

- Astro pages, Tailwind build pipeline, Minshop's product schema and migrations.
- Minshop's payment-provider setup (Stripe, Lightning, OpenNode) unless Syndee explicitly chooses online payments.
- Minshop's R2 media layer: Syndee currently uses ImageKit for videos and stores product media through its existing implementation.

## Validation before production

- Test on this branch only.
- Never run destructive schema changes or reset the production D1 database.
- Preserve existing product family/variant records and uploaded media.
- Verify the storefront, admin login, product editor, phone finder, galleries, video playback and WhatsApp checkout after each integration stage.
