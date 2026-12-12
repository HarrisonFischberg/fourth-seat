# Fourth Seat · Public reference comparison

**Approved by owner · 12 December 2026**
Approved direction. The first question a player needs answered is “Can I get a compatible seat tonight, and will it still be mine when I arrive?”

## What the public evidence supports

| Source | Observed or documented behavior | Limits |
| --- | --- | --- |
| A · [SpellTable](https://spelltable.wizards.com/) | [Wizards’ historical overview](https://wpn.wizards.com/en/news/remote-magic-made-easy-spelltable-beta) describes support for up to four players. [Table setup guidance](https://wpn.wizards.com/en/news/video-set-webcam-magic-events-spelltable-beta) covers creating games, assigning tables and inviting players. [Commander guidance](https://magic.wizards.com/en/formats/commander) describes brackets as optional conversation aids for aligning intent. | Direct access to the homepage failed in the research tool. Neither a live seat-claim flow nor automatic matching by bracket was verified. The format guidance is separate from the product. |
| B · [Convoke](https://www.convoke.gg/) | The supplied site is a competitive tournament organizer. Its [event page](https://www.convoke.gg/hot-squirrel-summer) shows date, capacity, location, travel details and an external registration link. Its [community page](https://www.convoke.gg/about-1) emphasizes inclusion. | No casual game preference form or live queue was visible. Preferences and matching come from the owner’s brief. No tournament registration, prizes or standings belong in v1. |
| C · [Meetup](https://www.meetup.com/) | Public search supports a typed area. The [Android listing](https://play.google.com/store/apps/details?id=com.meetup&hl=en_US) describes event discovery on a map and group creation. [Recurrence help](https://help.meetup.com/hc/en-us/articles/39795590048781-Creating-a-repeating-event) describes weekly dates on group calendars. [Attendance help](https://help.meetup.com/hc/en-us/articles/45352992737677-Introducing-the-new-attendee-list-and-QR-code-check-in) distinguishes RSVPs, cancellations, waiting and actual attendance. | An event map gives no evidence of live player tracking. The attendance tools describe organizer controls. The [attendee visibility help](https://help.meetup.com/hc/en-us/articles/9389668230541-Manage-attendees-and-track-attendance-for-your-Meetup-event-on-the-web) describes role and subscription restrictions. |

## Decisions proposed for approval

| Player decision | Pattern worth keeping | Change for in-person play |
| --- | --- | --- |
| Where can I play? | C’s map and area search with B’s venue details | Lead with public venues and open seats. Offer an equivalent list and typed search without location permission. Separate temporary player visibility from browsing. Show coarse areas only, never individual player coordinates. Expire visibility after two hours. |
| Is this my kind of game? | A’s four-person scale and the format’s pregame conversation | Show the selected deck’s self-reported bracket alongside play style, experience, teaching intent and time. Reuse saved defaults and show why a pod matches. Let players decide whether to broaden criteria. Avoid a single opaque power score. |
| Do I have a seat? | A’s individual table and C’s distinct attendance states | Show all four places with text states. Preserve confirmed seats when two or three friends seek others. Distinguish a request from a confirmed seat. Only call the pod ready once all four confirm. Reopen a canceled seat and inform remaining players. |
| Who will be there? | C’s attendee preview and B’s community emphasis | Show only the limited, relevant profile information of prospective tablemates to eligible signed-in adults. Keep safety controls free on each profile and pod. Respect blocks in both directions across discovery and chat. |
| What happens next week? | C’s group calendar and weekly series | Announce a weekly public game night with a separate RSVP and pod roster for each date. Avoid carrying a prior week’s attendance into this week. Keep coordination in the relevant pod chat. |

## Review evidence and risk

Three individual observations inform the recommendations below. These are thin qualitative signals from two storefronts for one product. They give no estimate of prevalence or current defect rates. Comments were read manually and paraphrased. No review ranking script ran.

- **Seat reliability.** A [June 2021 iOS review](https://apps.apple.com/us/app/meetup-social-events-groups/id375990038?see-all=reviews) described traveling to a game and losing the spot to a regular. Show confirmed status explicitly. Test two concurrent claims for the last seat and prevent silent replacement.
- **No-shows.** A [January 2024 iOS review](https://apps.apple.com/us/app/meetup-social-events-groups/id375990038?see-all=reviews) reported attendees failing to cancel. Keep cancellation easy and surface changes promptly. Measure games played separately from commitments.
- **Mobile friction.** A [May 2026 Android review](https://play.google.com/store/apps/details?id=com.meetup&hl=en_US) reported difficulty accessing group and event details by phone. Test that a returning player can find the next confirmed plan, time, venue and current roster without traversing a feed.

No comparable store review sample was verified for A or B. Only public pages, storefronts and documentation were used. REA was unavailable. No login, private application inspection, external registration, copied assets or direct tests of the reference products took place. Tap counts, runtime performance and underlying implementations remain unknown.
