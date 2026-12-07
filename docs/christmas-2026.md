# Christmas Cards 2026

Temporary event. Members submit an image of a Christmas card, staff approve it, and on Christmas Day Bilby DMs every participant a random card from someone else. Neither side knows who the other is.

## Members

- **`/christmas card image:<file>`** — attach the card and you're in. One command, works on mobile. Reply: "Your card is in! 🎄 You'll get one back on Christmas Day."
  - One card per person. A rejected card can be replaced; otherwise it's "you've already sent one".
- **`/christmas open`** — shows the card you received (ephemeral), for anyone whose DMs are closed or who wants to see it again.

Sending a card is the opt-in: everyone whose card is approved gets exactly one, never their own.

## Staff

Each submission is posted by Bilby to a review channel with the image, the author, and **✅ Approve / ❌ Reject** buttons. Reject DMs the author: "Your card couldn't be accepted — please make sure it has no names or signatures and follows the server rules, then send another with `/christmas card`."

Staff can see who wrote each card so they can act on rule-breaking ones; members never can.

## Christmas Day

At **25 Dec 12:00 UTC** (the 25th everywhere from LA to Sydney), Bilby shuffles the approved cards so nobody gets their own and DMs each person their card: "🎄 Someone in The Heeler House sent you a Christmas card!" + image. Pending cards that were never reviewed are skipped.

## Implementation notes

- **Images are re-hosted in the review channel.** Discord attachment URLs expire after ~24h, so the user's original link would be dead by the 25th. Bilby re-uploads the image into the review post. At delivery it re-fetches that message, which gives a fresh URL, and attaches the image to the DM. No S3 needed.
- **Survives restarts.** Every push to main restarts Bilby, so the review buttons use fixed `customId`s (`xmas:approve:<id>`, `xmas:reject:<id>`) handled by one `InteractionCreate` event, not collectors. Delivery is a once-a-minute check that marks each card as sent, so a restart mid-delivery resumes without double-sending.
- **Data** — `christmasCards` collection: `authorId`, `reviewMessageId`, `status` (pending/approved/rejected), `recipientId`, `deliveredAt`.
- **Testing** — `bilby, xmas_deliver_now` (dev only) runs delivery immediately in the dev server.

## Files

- `src/Commands/slash/christmas.ts` — `/christmas card`, `/christmas edit`, `/christmas open`
- `src/Events/events/christmasReview.ts` — approve/reject buttons
- `src/Services/Christmas/index.ts` — Christmas Day delivery
- `src/Services/Database/models/christmasCard.ts` + collection in `Database/index.ts`
- `src/Commands/text/xmas_deliver_now.ts`
- `config/default.json` — review channel ID, delivery time

## Editing a card

`/christmas edit image:<file>` sends a new version to the review channel. If the old card is still pending, the new one simply replaces it in the queue (the old review post is marked replaced and its buttons removed). If the old card was already approved, it **stays in** until staff approve the edit; a rejected edit leaves the previous card in place and DMs the author.

## /begin (staff)

- `/begin` — opens the exchange to everyone.
- `/begin reset:Delete all cards, then open to everyone` — wipe, then open.
- `/begin reset:Delete all cards only (testing)` — wipe cards and review posts, but keep it staff-only.
