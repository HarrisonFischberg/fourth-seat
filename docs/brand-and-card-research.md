# Fourth Seat · Brand, deck brackets and card data

Reviewed 2026-12-12. Engineering guidance for a free, independent meetup app. Rights and release copy need review before distribution.

## Recommended v1

Let a player save multiple decks by nickname and self-selected bracket, then choose one per game. Match on the bracket and game preferences separately. This works offline without sending a deck list to a third party. Use original artwork and text. No external card catalog, images, game rules engine or paid services are necessary for this flow. No vendor integration, account creation or permission request took place during this review.

## Branding and access

The [Wizards Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy) restricts trademark and logo use, requires an unofficial notice, and prohibits conditioning fan content access on downloads or email registration, among other conditions. Its FAQ permits login for private group play in a D&D example. That example leaves open whether an app that helps strangers find public groups can rely on the same exception. The [Terms of Use, especially section 6](https://company.wizards.com/en/legal/terms) and [Code of Conduct](https://company.wizards.com/en/legal/code-conduct) also apply where the policy governs.

- **Protect people.** Keep authentication and the adult gate for profiles, attendance, presence and chat. Never expose player information publicly to satisfy a content access requirement. Avoid distributing protected content behind the gate. Link to independently accessible public guidance if needed.
- **Use an independent identity.** Keep Wizards marks, game names, abbreviations, mana symbols, card art, logos, trade dress and reference brands out of the name, icon, screenshots and store listing. A possible store description is “Find three local players for a four-player tabletop card game. Compare decks, pick a public venue and confirm your seats.” Fourth Seat remains a working name without a completed name clearance search.
- **Draft notice for review.** “Fourth Seat is an independent, unofficial fan project. Wizards of the Coast does not sponsor or endorse it.” Place the notice before sign-in and in About. If incorporating licensed materials, review the complete notice in policy section 2, including its ownership and copyright language, before use. Do not claim permission that has yet to be established.
- **Release review.** Check the final wording, any descriptive references to the game, bracket labels, rights to app assets and the interaction of install and sign-in requirements with the policy. Obtain written authorization for uses outside the policy or omit those materials. A disclaimer alone does not grant rights.

## Matchmaking semantics

The [official format page](https://magic.wizards.com/en/formats/commander) describes an optional beta framework. The [panel’s bracket guide](https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-october-21-2025) and [February 2026 update](https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-february-9-2026) inform these original short descriptions.

| Bracket | What the player expects |
| --- | --- |
| 1 · Exhibition | Show off a theme or unusual idea. |
| 2 · Core | Enjoy a low-pressure game with a straightforward plan. |
| 3 · Upgraded | Bring stronger synergies and more interaction. |
| 4 · Optimized | Expect fast, consistent and powerful decks outside the tournament metagame. |
| 5 · cEDH | Play for the win against competitive metagame decks. |

Keep the deck rating independent of player experience. An experienced teacher may bring a bracket 2 deck. Prefer exact matches and disclose any proposed mismatch before confirmation. Do not silently combine brackets 4 and 5 or treat a preconstructed deck as proof of bracket 2. Show that the rating comes from the player. Recheck labels before release and avoid automated claims about deck legality or strength.

## Optional card data

**Scryfall is a candidate if card lookup becomes necessary.** The [API guidelines](https://scryfall.com/docs/api) offer free access for qualifying software, subject to the fan policy and [service terms](https://scryfall.com/docs/terms). The guidelines allow free accounts or anonymous access to card data. Provide additional value, avoid paywalls and engagement requirements, and never simply redistribute or proxy the catalog. Do not suggest endorsement. Avoid artwork entirely. Scryfall restricts image edits and requires artist and copyright information to remain identifiable. These terms cannot settle the independent Wizards access issue above.

For a future approved implementation, identify the app and version in User-Agent and include Accept. The [endpoint limits](https://scryfall.com/docs/api/rate-limits) specify at most two requests per second for search, named, random and collection card routes and ten per second for other methods. On HTTP 429 pause for at least 30 seconds, respect any longer retry instruction and lower the request rate. Cache results for at least a day where appropriate. Use [bulk files](https://scryfall.com/docs/api/bulk-data) for rapid lookups. Keep personal information, locations and private deck nicknames out of requests. Record any new data flow before enabling it.

The research browser could not retrieve Scryfall directly. The public API documentation, rate limits and service terms were subsequently read over ordinary HTTPS from Scryfall. No live card queries were issued.

**Alternative reviewed.** [MTGJSON files](https://www.mtgjson.com/faq/) are free and its [MIT license](https://www.mtgjson.com/license/) requires preserving the notice for covered copies. Third-party material still needs a rights check. Its [GraphQL beta](https://www.mtgjson.com/mtggraphql/) requires subscriber credentials, so exclude it under the current budget.
