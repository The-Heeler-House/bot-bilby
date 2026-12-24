# The Grinch Hunt: full spec

Day 11 of the Heeler House 12 days of Christmas. The Grinch takes over Bilby and steals the contest prizes and the rest of the celebration, including Christmas Day itself. Staff play elves who lead the whole server in a snowball fight to win everything back. The fight ends with the day 12 Christmas Day announcement.

Temporary feature: remove after the event, like the card exchange.

---

## 1. Timeline (EST, with UTC)

| When | Beat | Who |
|---|---|---|
| Dec 24, 14:00 (19:00 UTC) | **Takeover.** Bilby becomes Grinch Bilby (nickname and avatar) and announces the theft in server-announcements. Elves sound the alarm. Uses existing commands, no new code. | Staff |
| 14:00 to hunt start | Grinch Bilby taunts through `bilby, say` / `/grinchstaff say`. Elves "build snowball launchers" in character and tease the opening time. | Staff |
| **Hunt start** (target 19:00, or whenever it's built and rehearsed) | `/grinchstaff start` posts the live board in the event channel. Snowballs, blizzards, heists and cheer go live. | Staff |
| Act 1 (100% to 66%) | The chase. | Everyone |
| **66% beat** (staff pick the time) | Stun: "ARGH, I dropped the prize winner!" A staff elf posts the server icon contest result (Nitro plus role), and the chase vote runs. Then act 2. | Bot, then staff |
| Act 2 (66% to 33%) | Follow the footprints (riddle trail) or the cookie trap, depending on the vote. | Everyone |
| **33% beat** (staff pick the time) | Same stun beat: he drops the **poem contest winner**, and a staff elf posts it. Chase vote, then act 3. | Bot, then staff |
| Act 3 (33% to 1%) | The rooftops: heists come twice as often. Wake the whole house or sneak up quietly, depending on the vote. | Everyone |
| **Cornered** (1%) | Snowballs stop doing damage, and he waits there for staff. | Bot |
| **Finale** (day 12 announcement time) | `/grinchstaff finale` opens a 10 minute last stand and someone gets the Final Blow. Grinch Bilby flees, and staff post the day 12 Christmas Day announcement. | Staff, then everyone |
| After | `/grinchstaff results` posts the stats and award winners, and staff give out the roles by hand. Bilby goes back to normal with `bilby, set character Santa Bilby`, freed just in time for Christmas, or `Bot Bilby`. | Staff |

### 1.1 Takeover with existing commands

1. Post `docs/grinch-bilby.png` in any channel and copy the image link.
2. `bilby, add character "Grinch Bilby" <image link>` stores the avatar in the database, so the link expiring later is fine.
3. `bilby, set character Grinch Bilby` sets the server nickname and the **global** avatar. Discord allows about 2 avatar changes an hour, so don't flip it back and forth.
4. `bilby, announce <message>` posts in server-announcements. `bilby, say <message>` posts in off-topic.

Draft takeover announcement:

> Bilby? Bilby doesn't live here any more. This is the **GRINCH**.
> I've helped myself to your contest prizes, and while I was in there, the rest of your cute little 12 days of Christmas. Day 12? Cancelled. Christmas? Mine.
> Merry Christmas, Heeler House. Or not. 🎁

Draft elf follow-up, from a staff member:

> 🚨 ELVES TO THE WORKSHOP 🚨 The Grinch has taken over Bilby and stolen the prizes AND our Christmas Day celebration. We're building snowball launchers right now. Be ready tonight at 7pm EST, we're going to need every single one of you.

### 1.2 Channels

| Channel | ID | Used for |
|---|---|---|
| Event channel | `1585704455989362889` | Members chat and play here. The live board, public snowball, cheer and vote results, blizzards, riddles, and Grinch Bilby's automatic lines. |
| Server announcements | `961056736398172200` | Big posts by staff: the takeover (`bilby, announce`) and the day 12 announcement. |
| Small updates | `1582034503017304274` | Bilby posts each beat here automatically: the 66% and 33% drops, vote results, cornered, and the defeat. Staff follow-ups can go here or in announcements. |
| Heist channels | `962936076404686859`, `1585704455989362889`, `961057412465438822`, `1012812013795295233`, `1448942142306258975` | Where heists can appear. The event channel is one of them. |

---

## 2. The cast

- **Grinch Bilby:** the bot, and the only villain. Automatic lines come from the line bank (section 9). Staff can make him say or react to anything at any time with `/grinchstaff say` and `/grinchstaff react`.
- **Elves:** the staff, in character with elf nicknames such as "Elf Jalen". They have two in-world powers:
  - `/grinchstaff rally`: "Elf X rings the sleigh bells!" starts a blizzard straight away. It has a shared 60 minute cooldown and is for waking up a quiet chat.
  - `/grinchstaff riddle`: posts a riddle during the footprints act.
- **Everyone else:** the server, throwing snowballs and saving Christmas.

---

## 3. Mechanics

All numbers live in `config.grinch.tuning`, so they can change without a code change. Defaults are below.

### 3.1 The live board

There's one board message in the event channel, edited at most every 20 seconds when something changes. Members chat there too, so it's **sticky**: whenever 15 or more messages have been posted below it, and at most every 3 minutes, Bilby deletes the old board and posts it again at the bottom. It isn't pinned, because each re-post would add a "pinned a message" notice.

```
[embed, red]  The Grinch is 61% grumpy
███████████▌░░░░░░░░  30,512 / 50,000
Act 2 · Follow the footprints          (or: Stunned / Cornered / Blizzard!)
Recovered: Server icon contest prize ✓ · ??? (33%) · Christmas Day (0%)
Blizzard building: 5 of 8 throwers (last 3 min)          (or: BLIZZARD for 3:12)
Last hits: bingo_fan −104 · muffin.c −312 (critical!) · chilli_mum −91
Top 3: muffin.c 2,410 · stripe_ok 2,155 · jean-luc 1,980
[Throw a snowball] [Leaderboard] [How to play]
```

- **Leaderboard** posts the top 10 publicly.
- **How to play** shows the rules from section 3, and only the person who pressed it sees it.

**Replies are public** so the channel feels lively: snowball hits, cheer, votes and riddle solves all post in the channel for everyone. Only refusals are private (on cooldown, he's stunned, already voted, wrong riddle answer), so they don't flood the chat.

### 3.2 Snowballs

- Thrown with `/snowball` from anywhere, or the board button.
- Damage is 80 to 120, uniform. 10% are critical hits for ×3.
- Cooldown is 10 minutes, or 5 during a blizzard. It's counted from the last throw that landed. A refused throw (stunned, cornered or paused) uses no cooldown.
- The reply is public, for example:
  - "Direct hit! −104. Next throw in 10 minutes."
  - "CRITICAL! −312, right in the Santa hat."
- Each hit adds one line to the board's feed.

### 3.3 Blizzards

- Triggered by 8 different throwers within 3 minutes, or by a staff rally.
- Lasts 5 minutes: damage ×2 and cooldown halved.
- At most one every 30 minutes. A rally ignores this gap but has its own 60 minute cooldown.
- When one starts, there's a public post in the event channel with a line, and the board shows a countdown.

### 3.4 Heists

- **Schedule:** a random gap of 60 to 120 minutes after the previous heist ends, or 30 to 60 in act 3. There are none while stunned, cornered, paused or in the finale.
- **Where:** a random channel from `heistChannelIds` whose last message is under 10 minutes old, read from `lastMessageId` through `SnowflakeUtil`, so it doesn't need Message Content. If none qualifies, it tries again in 5 minutes.
- **Post:** Grinch Bilby's heist line with a 🛑 **Stop him!** button and a live counter: "Elves needed: 3 of 5 · 0:47 left". Each person can press once.
- **Needed:** 5 different people within 90 seconds, or 7 in act 3. The cookie trap lowers this by 2.
- **Foiled:** he takes 3% of total health (paced), doubled under the cookie trap. Each rescuer gets +150 points and a "heist foiled" credit. The message is edited with the foiled line.
- **Failed:** he heals 2%, capped (section 3.7). The message is edited with the gloat line.
- **He really steals something** (`tuning.cosmeticTheft`, on):
  - On a failed heist, if the channel name has one of the festive emoji (🎄🎁⛄❄️🦌🔔), Bilby removes the first one.
  - If it doesn't, he **steals the channel topic** instead and replaces it with "This topic has been stolen by the Grinch. 🎁"
  - Bilby saves the original either way. The next foiled heist anywhere puts back the oldest stolen thing, and the defeat puts back everything.
  - Discord allows 2 name or topic edits per 10 minutes per channel, which heists never come near.
  - Bilby needs Manage Channels on the heist channels.

### 3.5 Chase votes

They open at the 66% and 33% beats and run for 15 minutes while he's stunned. Each option is a button, each member gets one vote worth +25 points, and the counts are shown live. A tie is decided at random.

| Beat | Option | Effect on the next act |
|---|---|---|
| 66% | 👣 **Follow the footprints** | The riddle trail (3.6). Everything else is normal. |
| 66% | 🍪 **Set a cookie trap** | Heists need 2 fewer people and do double damage. Snowballs do 20% less. |
| 33% | 🔔 **Wake the whole house** | Blizzards need 2 fewer throwers. He heals twice as fast when the server is quiet. |
| 33% | 🤫 **Sneak up quietly** | Snowballs do 25% more. Only staff rallies can start a blizzard. |

The result is announced with a Grinch line that reacts to it and shown on the board.

### 3.6 Riddle trail (only in the footprints act)

- There are 3 riddles in the act. Bilby posts one roughly every third of the act's planned time. Staff can post their own at any time with `/grinchstaff riddle question answers`, where `answers` is a list separated by `|`.
- If staff don't post any, it falls back to the bank in section 10.
- **The post:** "The Grinch dropped a note in the snow…" plus the riddle and an **Answer** button. The button opens a modal with one text field.
- **Checking:** answers are lowercased, punctuation and a leading a/an/the are removed, and a trailing "s" is trimmed. Then they're compared with the accepted answers.
- A wrong answer gives a 30 second retry cooldown for that person on that riddle.
- **Correct:** for the first 10 solvers, each deals 0.5% of total health (paced) and gets +200 points. Later solvers get +50 and do no damage. Each solve is announced publicly ("{user} followed the footprints!") without giving the answer away, and the riddle post counts the solvers.
- A riddle closes when the act ends.

### 3.7 Floors, healing and waypoints

- His health can't go below the **next waypoint** (66%, 33%, then 1%) until that beat has run.
- Healing (failed heists and the quiet server) is capped at the **last waypoint passed**, so a recovered prize is never lost.
- **Quiet server:** if nobody has thrown for 20 minutes, he heals 0.5% of total health every 10 minutes, or twice that under "Wake the whole house". It shows on the board as "The Grinch is getting comfy…".

### 3.8 Beats

- **Stun at 66% and 33%:**
  1. Grinch Bilby posts the beat line in the event channel and the small-updates channel.
  2. The chase vote opens in the event channel.
  3. Throws are refused in character, without using the cooldown: "He's digging through the snow for what he dropped. Hold fire!"
  4. A staff elf posts the recovered prize: the icon contest at 66%, the poem contest at 33%.
  5. It ends on `/grinchstaff continue`, or by itself after 30 minutes. Either way it waits at least until the vote has closed.
- **Cornered at 1%:**
  - Throws are refused: "He's cornered on the roof! The elves are getting ready…"
  - Posted in the event channel and small updates.
- **Finale:**
  - `/grinchstaff finale`, only valid while cornered, posts the finale line and the elves' rally.
  - The floor is lifted. Damage gets an extra multiplier so the last 1% falls in about 10 minutes at the current throw rate.
  - Whoever deals the last hit gets the **Final Blow**.
  - If nobody has thrown after `finaleMin`, `/grinchstaff defeat` ends it by force.
- **Defeat:**
  1. The defeat line.
  2. The board's final state: "Christmas is saved."
  3. Cosmetic theft is put back.
  4. Staff post the day 12 announcement.

### 3.9 Cheer

- `/cheer member` sends a mug of hot cocoa: the member's next snowball is a guaranteed critical hit.
- The giver gets +25 points, and Bilby posts a public line in the event channel mentioning both.
- Once per UTC day per giver. Not yourself, not a bot, and not the same person twice in the event.
- Cocoa doesn't stack. Giving it to someone who already has some is refused: "They're already holding a mug!"

---

## 4. Pacing: he falls on schedule

Staff set waypoint times: 66% at T1, 33% at T2 and 1% at T3. T3 should be shortly before the day 12 announcement.

Every 15 seconds:

```
target    = next waypoint not yet reached
required  = (hp − target.hp) / max(target.at − now, 1 min)     # health per minute
observed  = paced-free damage dealt in the last 60 min / 60   # first hour: use required
raw       = required / observed
cap       = now > target.at ? 5 : 2.5
pacing    = clamp(0.7 · pacing + 0.3 · raw, 0.5, cap)
```

- Damage is multiplied by `pacing`. Healing is divided by it when it's above 1, so a struggling server is never pushed back harder.
- **Points never are.** The leaderboard uses raw rolls, so pacing never changes anyone's score.
- A busy server can still reach a waypoint early. The floor then holds him there until the beat, and staff can `continue` early or wait.
- `/grinchstaff waypoints` can move the times mid-event.

---

## 5. Points, eligibility and awards

| Source | Points |
|---|---|
| Snowball | The rolled damage, including crit, blizzard and vote modifiers. Not pacing. |
| Foiled heist | +150 to each rescuer |
| Riddle | +200 for the first 10 solvers, then +50 |
| Vote | +25 |
| Cheer sent | +25 |

- **Eligible for awards:** members who joined the server before the takeover and aren't bots. Anyone can play, but newer accounts can't win, which stops alt farming.
- **Christmas Saviour:** the top 10 by points.
- **Final Blow:** the last hit.
- **Heist Hero:** the most foiled heists, with points as the tie-break.

`/grinchstaff results` shows staff (privately) the winners with their user IDs, so staff can give out the roles by hand. `results public:true` posts the public summary: total snowballs, crits, blizzards, heists foiled and failed, riddles solved, players, the top 10, the Final Blow and the Heist Hero.

---

## 6. Architecture

It follows the card exchange's patterns: buttons that survive restarts through fixed customIds and one global InteractionCreate handler, a timer started on ClientReady, and staff-only access until it's started.

```
src/Services/GrinchHunt/
  index.ts      GrinchHuntService: state, action queue, tick, pacing, beats, results
  heists.ts     scheduling, channel pick, resolve, cosmetic theft and restore
  riddles.ts    posting, modal answers, answer normalisation
  board.ts      board embed and buttons
  lines.ts      line bank (section 9) and riddle bank (section 10)
src/Services/Database/models/grinchEvent.ts
src/Services/Database/models/grinchPlayer.ts
src/Commands/slash/snowball.ts       /snowball
src/Commands/slash/cheer.ts          /cheer member
src/Commands/slash/grinch.ts         /grinch leaderboard · /grinch help
src/Commands/slash/grinchstaff.ts    staff controls (hidden by default perms plus staff role check)
src/Events/events/grinchInteractions.ts
    buttons: grinch:throw · grinch:lb · grinch:help · grinch:heist · grinch:vote:<option> · grinch:riddle:<n>
    modal:   grinch:riddle-answer:<n>
```

`GrinchHuntService` is registered in `Services` next to `christmas`.

### 6.1 Data (MongoDB)

`grinchEvent`, a single document with `_id: "event"`:

```ts
{
  status: "setup" | "live" | "stunned" | "cornered" | "finale" | "defeated" | "paused",
  pausedFrom?: Status,
  maxHp: number, hp: number, act: 1 | 2 | 3,
  waypoints: { hpFraction: 0.66 | 0.33 | 0.01, at: Date, reachedAt?: Date }[],
  pacing: number,
  boardMessageId?: Snowflake, messagesSinceBoard: number, boardPostedAt?: Date,
  recentHits: { userId: Snowflake, raw: number, crit: boolean, at: Date }[],   // pruned to 60 min
  recentThrowers: { userId: Snowflake, at: Date }[],                          // blizzard window
  blizzard: { endsAt?: Date, lastAt?: Date }, lastRallyAt?: Date,
  stun?: { beat: "66" | "33", until: Date },
  vote?: { beat: "66" | "33", options: string[], ballots: Record<Snowflake, string>, endsAt: Date, messageId: Snowflake },
  modifiers: { act2?: "footprints" | "trap", act3?: "wake" | "sneak" },
  heist?: { channelId, messageId, needed: number, rescuers: Snowflake[], endsAt: Date },
  nextHeistAt?: Date,
  stolen: { channelId: Snowflake, kind: "name" | "topic", original: string | null, at: Date }[],
  riddles: { n: number, question: string, answers: string[], messageId: Snowflake, solvers: Snowflake[], postedAt: Date }[],
  nextRiddleAt?: Date,
  lastThrowAt?: Date, lastRegenAt?: Date,
  takeoverAt: Date, startedAt?: Date, finaleAt?: Date, defeatedAt?: Date, finalBlowBy?: Snowflake,
  stats: { throws, crits, blizzards, heistsFoiled, heistsFailed, riddlesSolved, cheers }
}
```

`grinchPlayers`, with a unique index on `userId`:

```ts
{ userId, points, throws, crits, heistsFoiled, riddlesSolved, lastThrowAt?, cocoa: boolean,
  cheerDay?: "YYYY-MM-DD", cheered: Snowflake[], votes: string[], riddleRetryAt?: Record<n, Date> }
```

### 6.2 Concurrency and persistence

- The bot runs as a single process. The event document is kept in memory, and every change goes through one promise queue (`this.queue = this.queue.then(fn)`). Health, floors, beats and the Final Blow can't race.
- The event document is saved at most every 5 seconds, and immediately on any status, beat or heist change. Player updates are atomic `$inc`/`$set` upserts, so points are never lost.
- On ClientReady it loads the document, re-attaches the board, and resolves anything whose `endsAt` passed while it was down (heist, vote, stun).

### 6.3 Tick, every 15 seconds while the event is running

1. Expire the blizzard. Close the vote and apply its modifier. End the stun once its time is up and the vote is closed.
2. Recompute pacing (section 4).
3. Quiet-server healing.
4. Heists: resolve one that's due, or start one if `nextHeistAt` has passed.
5. Riddles: post the next one if it's due in the footprints act.
6. Edit the board if anything changed and 20 seconds have passed, or re-post it at the bottom if it has been buried (section 3.1). Counting messages below the board uses MessageCreate events in the event channel only, and never reads their content.

### 6.4 Throw flow, inside the queue

1. Check the status: stunned, cornered and paused get their in-character refusal with no cooldown used. Then check the cooldown.
2. Roll damage, using up cocoa if the player has it. Multiply by the blizzard, vote and pacing modifiers.
3. Take the damage, held at the floor.
4. If he's at a waypoint, start that beat (section 3.8). If it's the finale and he's at 0, he's defeated and the thrower gets the Final Blow.
5. Add the raw points. Record the thrower in the blizzard window, and start a blizzard if the threshold is met.
6. Reply.

### 6.5 `/grinchstaff`

| Subcommand | Effect |
|---|---|
| `start` | Posts the board, sets `startedAt`, opens all member commands, and schedules the first heist. |
| `pause` / `resume` | Freezes or unfreezes everything: throws, heists, healing and timers. |
| `continue` | Ends a stun once the vote has closed. |
| `say channel message [reply_to] [image]` | Grinch Bilby posts. `reply_to` is a message link. |
| `react message_link emoji` | Grinch Bilby reacts. |
| `line trigger [channel]` | Posts a random line for that trigger. |
| `rally` | An elf rally starts a blizzard. Shared 60 minute cooldown. |
| `heist [channel]` | Starts a heist now. |
| `riddle question answers` | Posts a riddle (footprints act only). |
| `waypoints t66 t33 t1` | `HH:MM` EST today or tomorrow, or a Unix time. |
| `hp set\|damage\|heal amount` | Changes his health by hand. Floors apply except in the finale. |
| `finale` | Cornered only. Opens the last stand. |
| `defeat` | Forces the defeat. |
| `results [public]` | Shows staff the winners, or posts the public summary. |
| `reset` | Testing only: allowed before `start` or after `defeated`. Wipes the event and players, deletes the board, and puts back anything stolen. |

**Rehearsal:** `/grinchstaff start rehearsal:true` runs everything for real, but only staff can play, and it doesn't hold back the Christmas cards. When you're done, `/grinchstaff reset` wipes it and keeps the waypoint times. Then use `/grinchstaff start` for the real thing.

### 6.6 Config (`config/default.json`)

```json
"grinch": {
  "eventChannelId": "1585704455989362889",
  "updatesChannelId": "1582034503017304274",
  "heistChannelIds": ["962936076404686859", "1585704455989362889", "961057412465438822", "1012812013795295233", "1448942142306258975"],
  "tuning": {
    "maxHp": 50000, "dmgMin": 80, "dmgMax": 120, "critChance": 0.1, "critMult": 3, "cooldownMin": 10,
    "blizzardThrowers": 8, "blizzardWindowMin": 3, "blizzardMin": 5, "blizzardGapMin": 30, "rallyGapMin": 60,
    "heistEveryMin": [60, 120], "heistEveryAct3Min": [30, 60], "heistNeeded": 5, "heistNeededAct3": 7,
    "heistWindowSec": 90, "heistActiveMin": 10, "heistHit": 0.03, "heistHeal": 0.02, "cosmeticTheft": true,
    "festiveEmoji": ["🎄", "🎁", "⛄", "❄️", "🦌", "🔔"], "boardRepostAfterMsgs": 15, "boardRepostMinGapMin": 3,
    "idleMin": 20, "regen": 0.005, "regenEveryMin": 10,
    "stunMaxMin": 30, "voteMin": 15, "finaleMin": 10,
    "riddleHit": 0.005, "riddleFirstN": 10, "riddleRetrySec": 30,
    "pacingMin": 0.5, "pacingMax": 2.5, "pacingLate": 5
  }
}
```

### 6.7 Permissions

Bilby needs these in the event channel, small updates and the heist channels:
- Send messages
- Embed links
- Add reactions
- Read message history
- Manage Channels on the heist channels, for stealing emoji and topics

Award roles are given by hand, so Bilby doesn't need Manage Roles.

No Message Content intent is needed, because nothing reads message text.

### 6.8 Card exchange

Cards are set to go out on 25 Dec at 12:00 UTC (07:00 EST) as DMs from Bilby. If the Grinch is still standing then, they'd arrive with his avatar. The proposal is to hold delivery until he's defeated, so the cards become part of the celebration he stole. While the hunt is running, `ChristmasService.tick` would also need `grinchEvent.status === "defeated"`. To be decided.

### 6.9 Testing

The fake-client script, as for the card exchange, covers:
- floors, waypoints and healing caps
- stun, vote and `continue`, including a timeout after a restart
- the cornered state, the finale and the Final Blow
- blizzards from throwers and from a rally
- heists foiled and failed, stealing names and topics and putting them back
- the sticky board re-posting
- pacing clamps
- cheer rules
- riddle answer normalisation and the first-10 cutoff
- points ignoring pacing

Then a staff rehearsal in the live server and `/grinchstaff reset`.

---

## 7. Build order (about 6 to 7 hours)

1. Service, models, board, `/snowball`, floors, beats, pacing, staff core (`start`, `pause`, `continue`, `say`, `hp`, `waypoints`, `finale`, `defeat`, `reset`). **Enough to open the hunt.**
2. Blizzards and rally, then heists with cosmetic theft.
3. Votes and modifiers. Not needed until 66%, so this can ship during act 1.
4. `/cheer` and riddles. Riddles aren't needed until act 2, and only if footprints wins.
5. Results and awards. Not needed until the finale.
6. Test script and staff rehearsal.

---

## 8. Not doing

- Webhook persona or an inside elf: Bilby himself is the Grinch.
- Giving out roles automatically: staff do it by hand.
- Staff pings: staff watch the event channel.
- Reading or scoring chat messages.

---

## 9. Line bank (`lines.ts`, edit freely)

`{channel}`, `{user}`, `{elf}`, `{n}` and `{option}` are filled in automatically. Each trigger picks one line at random.

| Trigger | Lines |
|---|---|
| `huntStart` | "Oh, you want them back? Come and get them. Bring a coat." · "Snowballs? SNOWBALLS? That's your plan?" |
| `crit` (board feed only) | "OW. Right in the hat." · "My EAR. You got my EAR." |
| `idle` | "Awfully quiet in here. I could get used to this." · "Is that it? Is the snowball war over? Did I win?" · "Shh. Hear that? That's the sound of nobody saving Christmas." |
| `blizzard` | "Who turned on the WEATHER?!" · "Too many snowballs! TOO MANY SNOWBALLS!" |
| `rally` | "{elf} rang the sleigh bells and now EVERYONE'S throwing. Rude." |
| `heistStart` | "Ooh, a Christmas tree in {channel}. Nobody's using it, right?" · "Don't mind me, just borrowing some tinsel from {channel}. Forever." · "{channel} looks far too festive. Let me fix that." |
| `heistFoiled` | "ACK. Fine. Keep your silly tree. It was crooked anyway." · "{n} elves?! That's cheating!" |
| `heistFailed` | "Too slow! It's mine now. I'm going to put it in my cave and NOT decorate it." · "Hah! Snoozers are losers, {channel}." |
| `topicStolen` | "Nice channel topic. Mine now." |
| `cheer` | "{user} gave {target} a mug of hot cocoa. Disgusting. Wholesome. Disgusting." |
| `stun66` | "ARGHHH! You knocked it right out of my sack! I DROPPED THE PRIZE WINNER!" |
| `stun33` | "NOT AGAIN! Stop hitting the SACK! There goes the POEM CONTEST WINNER!" |
| `vote:footprints` | "Footprints? You'll never follow my footprints. I'm extremely light on my feet." |
| `vote:trap` | "A cookie trap? Please. I'm far too clever for a… are those choc chip?" |
| `vote:wake` | "Everyone's AWAKE?! It's the middle of the night!" |
| `vote:sneak` | "Why is it so quiet? I don't like it when it's quiet." |
| `riddle` | "Oops, dropped a note in the snow. Definitely not a clue. Don't read it." |
| `cornered` | "You'll never get me up here! …Why are there so many of you. Why are you all holding snowballs." |
| `finale` | "FINE! COME AND GET ME! I'm not scared of a few hundred… oh no." |
| `defeat` | "This server is TOO CHEERFUL. I give up! Take your prizes. Take your Christmas. Take your silly little bilby back!" |
| `refuseStun` (ephemeral) | "He's digging through the snow for what he dropped. Hold fire!" |
| `refuseCornered` (ephemeral) | "He's cornered on the roof! The elves are getting ready…" |

## 10. Riddle bank (fallback for the footprints act)

| Riddle | Accepted answers |
|---|---|
| The more of me you make, the more you leave behind in the snow. | footprint, footstep, track |
| I'm hung up with care but I've only got one foot. | stocking |
| I've got needles but I never sew, and lights but I'm never switched on at the wall. | christmas tree, tree |
| You pull me at dinner, I go bang, and there's a paper crown inside. | cracker, christmas cracker, bon bon |
| I fall from the sky without getting hurt. Six points, and no two of us are the same. | snowflake |
| Coal for eyes, a carrot for a nose, and I'm gone as soon as the sun comes out. | snowman |
| I've got a very long list and a very short deadline, and I only work one night a year. | santa, santa claus, father christmas |

---

## 11. Open questions

1. When does the hunt open? The target is 19:00 EST, about 5 hours after the takeover, so it can be built and rehearsed.
2. When are the 66% beat, the 33% beat and the finale (the day 12 announcement)? These set the pacing, and staff can change them later with `/grinchstaff waypoints`.
3. Should card delivery wait until the Grinch is defeated?
