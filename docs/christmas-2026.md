# Christmas Cards 2026 — Design

Anonymous Christmas card exchange for The Heeler House. Members write a card, staff vet it, and on Christmas Day Bilby delivers each card to a random other participant. Nobody learns who wrote their card or who received theirs.

Requirements (from JOLLY Zak, with ideas from Tsudoki and Mohemmat in #event-forums › Christmas 2026):

| # | Requirement | Covered by |
|---|---|---|
| 1 | Button/command to submit a card to a central place | Panel button + `/christmas card`, both open a modal |
| 2 | Check cards for rule violations (manual is fine) | Auto-screen on submit + staff review queue |
| 3 | One card per person | Unique active card per author, enforced in the database |
| 4 | Cards delivered to participants on the 25th | Scheduler delivers 25 Dec 12:00 UTC |
| 5 | Sender and receiver fully anonymous; reject names/signatures | Bilby delivers, nobody else sees the pairing, name/sign-off screening |
| — | Opt-in, so we never touch all 17k members (Tsudoki) | Only people who submit a card take part |
| — | Dedicated channel for event commands (Mohemmat) | Panel lives in an event channel; `/christmas` group leaves room for `/christmas game` |

## Member flow

1. **Write.** A pinned panel in the event channel has a **✉️ Write a card** button (`/christmas card` does the same). It opens a modal with one paragraph field, 1000 characters max. The panel explains the rules: no names, no signatures, no mentions, be kind.
2. **Instant feedback.** On submit the card is auto-screened (below). Anything that fails a hard rule is bounced straight back in an ephemeral reply with the reason, and the text is pre-filled so they can fix it rather than retype. Otherwise: "Your card is with the elves for checking 🎄".
3. **Review outcome.** If staff reject it, Bilby DMs the reason and the member can write a new one. Approval is silent; they find out on the 25th.
4. **Manage.** **📮 My card** on the panel shows their card and its status, and lets them withdraw it any time before submissions close.
5. **Christmas.** At 25 Dec 12:00 UTC Bilby DMs each participant the card they were matched with. That time falls on the 25th everywhere from Los Angeles (04:00) to Sydney (23:00). If a DM fails because their DMs are closed, the panel's **🎁 Open my card** button shows it to them ephemerally instead. The button also works for anyone who just wants to read it again.

**Participation = sending.** Writing a card is the opt-in. Everyone whose card is approved receives exactly one card, and never their own. This guarantees every receiver gets a card and every card gets read.

## Moderation

### Auto-screen (on submit, before staff see it)

| Check | Result |
|---|---|
| Slurs / bad words — the `badWordFilter` list deleted in 52a37d6 is recovered for this | Hard bounce |
| User, role or channel mentions (`<@…>`, `@everyone`) | Hard bounce |
| Links and invites | Hard bounce |
| Sign-off patterns — "love,", "from ___", "– name", "xoxo ___", "sincerely" at the end | Flag for review |
| Contains the username or display name of any participant | Flag for review |
| Writer's own username/display name | Hard bounce |

Flags never auto-reject anything ("from" and common names are too noisy). They show up as a warning line on the review card so staff look closely.

### Review queue

Every card that passes the hard checks is posted to a staff review channel as an embed showing the card ID (e.g. `C-7F3K`), the text and any auto-flags, with **Approve** and **Reject** buttons. Reject opens a modal for a reason, which is sent to the author.

**The author is not shown to reviewers.** That keeps reviews unbiased and keeps anonymity real even inside staff. The author ID is stored, so a card that is actually abusive can still be acted on: `bilby, xmas_reveal C-7F3K` is restricted to leadership and every use is logged to the leadership channel.

## Matching and delivery

- **Submissions close** 22 Dec 23:59 UTC. That leaves two days to clear the review queue. Pending cards still in the queue at delivery time are left out, and their authors get a "sorry, we didn't get to it" DM.
- **Matching** runs at delivery time over approved cards whose author is still in the server: a random derangement, so nobody receives their own. With fewer than 2 participants nothing is sent. Pairings are written to each card (`recipientId`) and never displayed anywhere.
- **Delivery** sends DMs about one per second, under Discord's DM rate limits; a few hundred cards take a few minutes. Each card is marked `deliveredAt` once it is sent. A restart mid-delivery resumes from where it stopped, and nobody gets a card twice.

Message format (from Bilby, no author info):

> 🎄 **Someone in The Heeler House wrote you a Christmas card!**
> *(card text)*
> Merry Christmas from Bilby and the staff team 🦘

## Surviving restarts

Every push to `main` redeploys and restarts Bilby, and this event spans three weeks of pushes. So:

- **No collectors.** Panel and review buttons use fixed `customId`s (`xmas:write`, `xmas:mine`, `xmas:open`, `xmas:approve:<cardId>`, `xmas:reject:<cardId>`). A single `InteractionCreate` event handles them, so buttons keep working on messages posted weeks earlier.
- **No in-memory state.** Everything lives in MongoDB.
- **Scheduler** is a once-a-minute check that compares the time to the event dates and to flags in the database. It is idempotent, so restarting at any moment is safe.

## Data

New collection `christmasCards`:

```ts
interface ChristmasCard {
    cardId: string;           // short public ID, e.g. "C-7F3K" — the only handle staff see
    authorId: Snowflake;
    content: string;
    status: "pending" | "approved" | "rejected" | "withdrawn";
    autoFlags: string[];      // reasons from the auto-screen
    submittedAt: Date;
    reviewMessageId?: Snowflake;
    reviewedBy?: Snowflake;
    reviewedAt?: Date;
    rejectReason?: string;
    recipientId?: Snowflake;  // set at matching
    deliveredAt?: Date;
    deliveredVia?: "dm" | "button";
}
```

A unique partial index on `authorId` where `status ∈ {pending, approved}` enforces one active card per person at the database level, so double-clicks and races cannot create two.

## Privacy and intents

- **No new privileged intents.** Cards come in through modals (interactions), not messages, so this does not depend on the Message Content intent request. The "DM your card to Bilby" idea would have needed Message Content plus DM intents; modals avoid that.
- **Retention.** Card text is stored member content. All card records are purged on 24 Jan 2027, inside the 30-day `DATA_RETENTION_DAYS` window after delivery. PRIVACY.md gets a short "Seasonal events" section saying so.

## Staff commands (prefix `bilby, `, matching existing tooling)

| Command | Who | Does |
|---|---|---|
| `xmas_setup <#channel> <#review-channel>` | staff | Posts the panel and records both channels |
| `xmas_status` | staff | Counts by status, review backlog, DMs failed |
| `xmas_close` / `xmas_open` | staff | Close or reopen submissions early |
| `xmas_deliver_now` | dev | Manual trigger, for testing in the dev server |
| `xmas_reveal <cardId>` | leadership | Shows the author of a card; every use logged |
| `xmas_purge` | dev | Deletes all card data (also runs automatically 24 Jan) |

## Files

- `src/Services/Database/models/christmasCard.ts` — model, plus the collection and index in `Database/index.ts`
- `src/Commands/slash/christmas.ts` — `/christmas card`
- `src/Events/events/christmasInteractions.ts` — persistent button and modal router
- `src/Helper/ChristmasHelper.ts` — screening, matching, delivery
- `src/Services/Christmas/index.ts` — scheduler (delivery, deadline, purge)
- `src/Commands/text/xmas_*.ts` — staff commands above
- `config/default.json` — event dates; channel IDs are set by `xmas_setup`
- `PRIVACY.md` — seasonal events section

## Timeline

| Date | |
|---|---|
| 7–10 Dec | Build, test end to end in the dev server with `xmas_deliver_now` |
| ~11 Dec | `xmas_setup`, announcement, submissions open |
| 22 Dec 23:59 UTC | Submissions close |
| 23–24 Dec | Staff clear the review queue |
| 25 Dec 12:00 UTC | Delivery |
| 24 Jan | Automatic purge |

## Open questions

1. **Receive without sending?** The design pools senders only. Allowing "just receive" means some people get nothing unless staff write extra cards.
2. **Text only, or images too?** Drawn cards would be lovely, but images cannot be auto-screened, and a name or signature in an image can only be caught by eye.
3. **Should the reveal command exist?** It is the only way to act on an abusive card, but it means staff anonymity is "logged and restricted" rather than absolute.
4. **Delivery time** — 25 Dec 12:00 UTC (above), or a time that suits the core audience better?
5. **Deadline** — 22 Dec gives reviewers two days. Fine?
