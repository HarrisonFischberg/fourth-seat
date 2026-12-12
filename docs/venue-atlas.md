# Public venue discovery

[Map](design/screenshots/atlas-map.png) · [Nearby stores](design/screenshots/atlas-cluster.png) · [List](design/screenshots/atlas-list.png) · [Travel preferences](design/screenshots/atlas-filters.png)

These screens show fictional fixtures in the connected discovery components on an iPhone 17e simulator. No operator directory, GPS reading, third-party tile service or real player data was used.

## Matching and geography

Choose a public area. The operator may supply an area center. If the center is absent, choose a participating public venue as a starting point. The app measures straight-line distance on device. A preferred store can improve ranking within range. It cannot expand the travel radius or override the chosen bracket and play style. The list and compass share a single ordered result set. Each store groups its games, with the highest-ranked match first. Ranking prefers the same experience level, then favorite venues, more confirmed players, an earlier start and finally a stable identifier.

Time buttons use overlapping windows extending 1, 6, 24 or 168 hours from refresh. The last seat of a teaching game without a teacher requires a player who explicitly selected the teacher role. Unmatched stores are available through a separate control for hosting. The default selection shows only stores with matches.

The compass uses a north-up azimuthal equidistant projection centered on the selected public point. The outer circle represents the travel radius. A number on a stack counts stores. Selecting it opens the store chooser. Clusters are screen centroids and do not indicate exact street addresses. This is a local SVG map of public venues. A licensed street basemap, pan and zoom in connected mode and arbitrary future time selection remain open.

## Refresh behavior

The optional [SQL module](../supabase/discovery-realtime.sql) targets private area broadcasts. Its messages contain an empty payload. A subscriber coalesces events for 350 ms and repeats authorized reads. The table rechecks membership before displaying chat. Neither the subscriber nor the broadcast can allocate a seat. Discovery also polls every 10 seconds and table reads normally recur every five seconds. The server limits a temporary profile preview to at most 15 seconds or its earlier expiry. The client deducts the full elapsed request time and clears previews while offline or backgrounded.

The client and SQL tests use separate stand-ins. Real delivery latency, missed updates, provider limits and channel permissions must be checked together in an approved environment. See [Supabase Broadcast](https://supabase.com/docs/guides/realtime/broadcast) and [Realtime Authorization](https://supabase.com/docs/guides/realtime/authorization) for the intended provider interfaces. No project or integration was enabled.
