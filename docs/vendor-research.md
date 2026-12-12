# Maps, store discovery and backend hosting

Research snapshot · 12 December 2026 · USD · Assumes US billing for pricing examples only. Confirm the actual launch and billing regions before contracting. No accounts, credentials, requests to live service APIs, deployments or expenses are authorized by this document.

## Recommendation

Use Expo development builds with a shared TypeScript app and local Supabase for development. Separate map rendering, venue discovery and temporary player visibility. The map provider never needs a list of players or their individual positions. Use the player's chosen neighborhood for searches and keep device location optional. Keep browsing separate from sharing.

For the $0 build, use an original local map style, synthetic geographic features and synthetic public venues with **MapLibre React Native**. Label this data as a demo and keep it out of release builds. Run text and distance filters over the fixtures. No network requests for styles, tiles, fonts or venue search are needed for this test. [MapLibre's native setup](https://maplibre.org/maplibre-react-native/docs/setup/getting-started/) covers Android and iOS and requires a native rebuild. Its demo tiles are for development. The renderer alone supplies neither a production basemap nor a searchable business directory.

For live store search, recommend **Google Maps SDK on both phones with Places Text Search (New)** once an owner-approved billing setup and usage controls exist. Switch the whole map and search implementation together. Without those approvals, keep the integration disabled and mark live search unverified. A verified local directory of independently contributed public venues could support a limited pilot with MapLibre, subject to rights, freshness and regional map coverage checks. It would only find participating venues.

## Map and search controls

| Service | Free allowance | First paid tier |
| --- | --- | --- |
| Standard native Maps SDK SKU | Unlimited | No per-load fee on this SKU |
| Places Text Search Pro | 5,000 requests/month | $32 per 1,000 above the allowance |
| Place Details Pro, if added | 5,000 requests/month | $17 per 1,000 above the allowance |

The [global price list](https://developers.google.com/maps/billing-and-pricing/pricing) and [monthly SKU categories](https://developers.google.com/maps/billing-and-pricing/pricing-categories) apply separately to each service. For example, 6,000 Text Search Pro requests in a month would cost $32 with the full allowance available and no other charges. [Production Places usage requires billing](https://developers.google.com/maps/documentation/places/web-service/usage-and-billing/). A demo key is limited to prototyping. A free quota cannot guarantee a zero bill.

- Use [Text Search](https://developers.google.com/maps/documentation/places/web-service/text-search) for an explicit search such as “trading card game store” in the selected area. Limit the field mask to place ID, display name, formatted address, location and required attribution. The display name triggers Pro. Avoid higher-priced extras such as ratings or opening hours. A search match alone cannot establish that a shop hosts games. Label confirmed pods using the app's own records.
- Avoid automatic searches on pans, typing, player updates or refreshes. If later authorized, enforce a conservative shared monthly request ceiling before requests leave the backend. Include retries and pagination. Disable search on uncertain usage or exhaustion. Keep venue selection from independently supplied records available. Budget alerts alone cannot cap costs.
- Under [Google service terms §15](https://cloud.google.com/maps-platform/terms/maps-service-terms) for the assumed region, ordinary Places API content can appear on a Google map or in an attributed standalone list. Never put these results on MapLibre or Apple Maps. Preserve provider and third-party credits. Follow the [display, privacy and caching policies](https://developers.google.com/maps/documentation/places/web-service/policies). Publish appropriate terms and privacy disclosures before use. Review EEA terms separately if applicable.
- Store only the exempt place ID from Google. Fetch other details on demand. Keep independently provided venue information and its provenance separate for offline plans and sharing. Never copy Google names, addresses or coordinates into a permanent venue index, analytics or exported plans. [Place IDs can change](https://developers.google.com/maps/documentation/places/web-service/place-id), so handle unavailable venues.
- No game publisher store locator has been cleared for this product. No scraping, undocumented calls or directory imports. Require documented API permission and compatible reuse terms for any new locator.
- For an open-data regional basemap, assess [OpenStreetMap's ODbL obligations](https://www.openstreetmap.org/copyright) and [visible attribution](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines) before distributing extracts. Keep player data independent. Public [raster tiles](https://operations.osmfoundation.org/policies/tiles/) prohibit bulk offline downloads. Public [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) forbids autocomplete and systematic harvesting. Neither is a production dependency here.

## Identity, data and live updates

Start with [local Supabase](https://supabase.com/docs/guides/local-development), a compatible local container runtime and synthetic accounts. Use local email capture only. The [hosted Free plan](https://supabase.com/pricing) is a later pilot option subject to account approval. It includes 500 MB of database per project, 1 GB file storage, 50,000 monthly active users, 5 GB egress and another 5 GB cached egress. Inactive projects can pause after one week. Automatic backups are excluded. Pro starts at $25/month and is outside budget. [Default hosted SMTP](https://supabase.com/docs/guides/auth/auth-smtp) restricts recipients to team members. Public email authentication requires separately approved delivery arrangements or another verified sign-in flow.

[Realtime Free](https://supabase.com/docs/guides/realtime/pricing) includes 2 million monthly messages and 200 peak connections. The [throughput limit](https://supabase.com/docs/guides/realtime/limits) is 100 messages per second. Restrict subscriptions to relevant areas and confirmed pods. At 100 recipients, one broadcast per minute for 30 days would deliver 4.32 million messages before chat and other traffic. Avoid global broadcasts and per-second countdown events.

Use [PostGIS](https://supabase.com/docs/guides/database/extensions/postgis) for distances to independently sourced public venues and coarse area matching. Keep exact device coordinates off the server. Enforce expiry and blocks on server reads. Use [private Realtime channels](https://supabase.com/docs/guides/realtime/authorization) for refresh hints, then re-fetch authorized views. Avoid publishing profiles, coordinates or chat bodies to area channels. Expire visibility locally and on the server after two hours at most. Never auto-renew on reconnect. On disconnect mark live results stale and disable seat changes. Reconcile with authoritative state on reconnect.

## Verification still required

Check both native builds for map rendering, accessible equivalent lists and clear attribution. Test denied location access, no outbound demo traffic, stale data, offline plan provenance, expiry, block revocation, capacity races, reconnects, quota exhaustion and account deletion. Verify vendor logging and retention, backup recovery, regional terms and permissions before any live pilot. All cost figures are planning estimates from public documentation, with no live billing or performance tests.

## Further $0 venue source review

**Outcome.** Regional open data could support an offline pilot without a billing account. No live directory was selected or queried. The brief requires a documented public API and compatible terms before relying on a store locator. Keep prototype fixtures synthetic. Treat adoption of a file-based source as a separate decision if it would replace the requested Places fallback.

| Candidate | What is documented | Decision |
| --- | --- | --- |
| OpenStreetMap with a regional extract | The [game shop tag](https://wiki.openstreetmap.org/wiki/Tag%3Ashop%3Dgames) covers tabletop games including trading cards. [Geofabrik](https://download.geofabrik.de/) offers free, usually daily regional data downloads. The [public Overpass API](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html) discourages using shared servers as the backend for a consumer app. | No app traffic to public Overpass. A regional extract can be evaluated locally for game stores in the selected pilot market. Keep map and venue data separate from player and event records. Review [ODbL and distribution duties](https://www.openstreetmap.org/copyright) and supply [visible attribution](https://osmfoundation.org/wiki/Attribution_Guidelines) before any release. |
| Overture Places | [Cloud access](https://docs.overturemaps.org/getting-data/cloud-sources/) uses a machine-readable catalog and release files. The [places guide](https://docs.overturemaps.org/guides/places/) documents per-source licenses and warns about duplicates and incomplete records. The [taxonomy](https://docs.overturemaps.org/guides/places/taxonomy-explorer/) changes with releases. | No verified hosted nearby-store search API here. Defer. Check each source license, notices, data quality and category fit before considering a regional import. |

For pilot evaluation, count unique open stores found against a separately verified local sample. Check false matches such as video game shops, closed stores and non-public locations. Record the extract date, duplicate rate, missing addresses and distance errors. Never infer that a venue hosts games from a retail category. Keep listing provenance distinct from a pod actually scheduled there. No pilot geography or sample was supplied, so coverage remains unmeasured.
