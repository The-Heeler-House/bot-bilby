# The Grinch Hunt

Day 11 of the Heeler House 12 days of Christmas. The Grinch takes over Bilby and steals the contest prizes and the rest of the celebration, including Christmas Day itself. Staff play elves who lead the whole server in a snowball fight to win everything back. The fight ends with the day 12 Christmas Day announcement.

Temporary feature: delete it after the event, along with the card exchange. Files are listed in section 8.

**Status:** built and tested against a fake Discord client. It's on branch `grinch-hunt` and **not live yet**. It must go live **before the ~1:30pm transform**, so Bilby restarts before the takeover and `/grinchstaff start` exists at 2pm.

---

## 1. Our event

### 1.1 Timeline (EST, with UTC)

| When | What happens | Who |
|---|---|---|
| Before ~13:25 | Put the Grinch Hunt code live. Bilby restarts in about a minute. | Dev |
| **Dec 24, ~13:30** (18:30 UTC) | **Transform.** Bilby becomes Grinch Bilby (nickname and avatar), using existing commands (1.2). This is also the cut-off for awards (section 6). | Staff |
| 13:30 to 14:00 | Staff and Grinch Bilby "yap" in announcements: `bilby, announce …` or `/grinchstaff say channel:#announcements`. | Staff |
| **14:00** (19:00 UTC) | **Official start.** `/grinchstaff start` (the milestone times are built in, 1.4). Bilby posts the live board in the board channel and his opening line in the event channel. | Staff |
| Act 1 (100% to 66%), 14:00 to ~22:00 | The chase: snowballs, blizzards, heists, cheer. | Everyone |
| **66% beat**, ~22:00 Dec 24 | He's stunned: *"ARGHHH! You knocked it right out of my sack! I DROPPED THE PRIZE WINNER!"* The chase vote opens. A staff elf posts the **server icon contest winner** (Nitro plus role), then runs `/grinchstaff continue`. If nobody does, it carries on by itself 30 minutes after the stun. | Bot, then staff |
| Act 2 (66% to 33%), overnight to ~14:00 Dec 25 | 👣 Follow the footprints (riddle trail) or 🍪 the cookie trap, whichever won the vote. | Everyone |
| **33% beat**, ~14:00 Dec 25 | He's stunned again: *"NOT AGAIN! Stop hitting the SACK! There goes the POEM CONTEST WINNER!"* A staff elf posts the **poem contest winner**. There's a second vote, then `continue` or the automatic carry-on. | Bot, then staff |
| Act 3 (33% to 1%), to ~21:30 Dec 25 | The rooftops: heists come twice as often. 🔔 Wake the whole house or 🤫 sneak up quietly, whichever won. | Everyone |
| **Cornered** (1%), ~21:30 Dec 25 | He's stuck at 1% and snowballs are refused. He waits there as long as needed. | Bot |
| **Finale**, ~21:50 Dec 25 | `/grinchstaff finale` opens a roughly 10 minute last stand. Whoever deals the last hit gets the **Final Blow**, he flees, and everything stolen is put back. Staff then post the **day 12 Christmas Day announcement**. | Staff, then everyone |
| After | `/grinchstaff results` lists the winners for staff to give roles by hand, and `results public:true` posts the summary. `bilby, set character Santa Bilby` (freed in time for Christmas) or `Bot Bilby` turns him back. | Staff |

### 1.2 Takeover with existing commands

1. Post `docs/grinch-bilby.png` in any channel and copy the image link.
2. `bilby, add character "Grinch Bilby" <image link>` stores the avatar in the database, so the link expiring later is fine.
3. `bilby, set character Grinch Bilby` sets the server nickname and the **global** avatar. Discord allows about 2 avatar changes an hour.
4. `bilby, announce <message>` posts in server-announcements.

Draft takeover announcement:

> Bilby? Bilby doesn't live here any more. This is the **GRINCH**.
> I've helped myself to your contest prizes, and while I was in there, the rest of your cute little 12 days of Christmas. Day 12? Cancelled. Christmas? Mine.
> Merry Christmas, Heeler House. Or not. 🎁

Draft elf follow-up, from a staff member:

> 🚨 ELVES TO THE WORKSHOP 🚨 The Grinch has taken over Bilby and stolen the prizes AND our Christmas Day celebration. We're building snowball launchers right now. Be ready at 2pm EST, we're going to need every single one of you.

### 1.3 Channels

Bilby finds every channel by its ID, so renaming them is fine. The names here and on the review page are placeholders.

| Channel | ID | Used for |
|---|---|---|
| Event channel | `1585704455989362889` | Members chat and play here: the play-by-play (hits, cheer, blizzards, quiet taunts, his opening line). `/snowball` and `/cheer` only work here. |
| Board channel | `1585718190540071033` | Read-only for members. It holds only the live board (3.3). Its **name and topic** show his health too, e.g. `❄️┃grinch-61┃▰▰▰▰▰▰▱▱▱▱`. |
| Server announcements | `961056736398172200` | Staff's big posts: the takeover (`bilby, announce`) and the day 12 announcement. Bilby posts nothing here automatically. |
| Small updates | `1582034503017304274` | The big moments: the 66% and 33% prize drops, the two votes and their results, "the chase is back on" and "up on the rooftops", the riddles, which name their first 10 solvers, and cornered. His opening line, the last stand, the Final Blow throw and the defeat post here **and** in the event channel. When throwing stops or reopens, the event channel also gets a one-line notice (3.12). |
| Raid channels | `962936076404686859` (off-topic), `1585704455989362889` (event), `961057412465438822`, `1012812013795295233`, `1448942142306258975` | Where heists can appear, and where he steals emoji or topics. |

### 1.4 Milestone times

Pacing aims for these times (section 4). They're **built in** through `grinch.waypoints` in the config, so the hunt uses them from `start`. Staff can move any of them at any time with `/grinchstaff waypoints`:

| Waypoint | Moment | Time |
|---|---|---|
| `t66` | Icon contest beat | Dec 24, 22:00 EST |
| `t33` | Poem contest beat | Dec 25, 14:00 EST |
| `t1` | Cornered | Dec 25, 21:30 EST. He waits on the roof until staff run `finale`. Run it around 21:50 for a Final Blow around 22:00, before the day 12 announcement. |

To move one, for example: `/grinchstaff waypoints t33:2026-12-25 15:00`. Pacing re-aims within a couple of minutes. A busy server can still arrive a little early, and the prize drop happens as soon as he reaches it.

**Sizing:** 500,000 health and a pacing range of ×0.02 to ×2.5 were picked with a 32-hour simulation of the real schedule. With 12, 40, 120 or about 1,500 elves active at peak, every milestone landed within 5 minutes of its time. With only about 30 at peak he falls behind: the 66% beat came 13 minutes late, and the 33% about 3 hours late. 

### 1.5 Christmas cards

The hunt doesn't touch the card exchange. Cards run on their own schedule, and staff handle them separately.

---

## 2. The cast

- **Grinch Bilby:** the bot, and the only villain.
  - His automatic posts start with `**Grinch Bilby:**` and come from the line bank (section 10).
  - Staff can make him say anything with `/grinchstaff say`, which posts the text exactly as written, with no prefix.
  - Staff can make him react with `/grinchstaff react`, or post one of his lines with `/grinchstaff line`.
- **Elves:** the staff, in character with elf nicknames. Staff means anyone with the staff role (`1073391142881722400`) or a dev ID. Their in-world powers:
  - `/grinchstaff rally` starts a blizzard straight away: "🔔 *{elf}* rings the sleigh bells! BLIZZARD!"
  - `/grinchstaff riddle` posts a riddle of their own.
- **Everyone else:** throws snowballs and saves Christmas.

---

## 3. How it plays

Every number here is a default in `src/Services/GrinchHunt/index.ts` (section 7.2).

### 3.1 Who can play

- **Before `start`:** nobody. Commands answer "The hunt hasn't started yet."
- **Rehearsal** (`start rehearsal:true`): staff only. Members are told the hunt hasn't started.
- **Live:** everyone in the server. Accounts that joined after the takeover can play but can't win awards (section 6).

### 3.2 Public and private replies

The channel should feel lively, so these post publicly:
- snowball hits, including ones thrown from the board button
- cheer
- `/grinch leaderboard`

These are private, so they never flood the chat:
- your own vote confirmation, riddle solves, and refusals: on cooldown, stunned, cornered, paused, already voted, already pressed, a wrong riddle answer, or the wrong channel
- the board's My stats, Leaderboard and How to play buttons
- `/grinch help`

Mentions in Bilby's posts never ping anyone.

### 3.3 The live board

The board is a single message, the only thing in the read-only board channel, edited in place at most every 20 seconds when something changes:

```
[red embed; light blue in a blizzard; green once he's defeated]
🦹 The Grinch is 61% grumpy
`████████████░░░░░░░░`
**30,512** / 500,000 grump left

**Act 2 · 👣 Follow the footprints**          (status line, see below)
Throw in #event with /snowball or the button below.

🎁 The stolen prizes
✅ ~~Server icon contest prize~~ recovered!
🎁 Poem contest prize · at 33%
🎁 Christmas Day · at 0%

🌨️ Blizzard                    🛑 Heists
████░░░░ 4/8                   Stopped 2 · Lost 1
throwers in 3 min              He's holding 1 stolen thing   (or: HEIST NOW in #channel! 🛑)

❄️ Latest hits    (last 5, newest first, 💥 for crits, with "x minutes ago")
🏆 Top elves      (top 5 by points)
footer: One throw every 10 min · /cheer someone for a guaranteed crit · updates live
[❄️ Throw a snowball] [📊 My stats] [🏆 Leaderboard] [❓ How to play]
```

- **Status line:**

  | State | Line |
  |---|---|
  | Act 1 | **Act 1 · The chase** |
  | Act 2 | **Act 2 · 👣 Follow the footprints** or **🍪 The cookie trap** |
  | Act 3 | **Act 3 · The rooftops · 🔔 The whole house is awake** or **🤫 Sneaking up** |
  | Stunned | "😵 Stunned! He dropped something. Hold fire!" |
  | Cornered | "🏠 Cornered on the roof! The elves are getting ready…" |
  | Finale | "⚔️ THE LAST STAND! THROW EVERYTHING!" |
  | Paused | "⏸️ Paused by the elves" |
  | Defeated | "🎄 Christmas is saved!" |

- **Blizzard box:** shows "BLIZZARD! … Ends {time}" during a blizzard, "🤫 Sneaking: only elf rallies" under sneak, and "Calm" while stunned or cornered.
- **Buttons:** they keep the board channel clean.
  - **Throw a snowball:** posts your hit publicly in the event channel, and tells you privately "Splat! Your snowball landed."
    - Discord limits how fast a bot can post in one channel, so board throws within about 4 seconds of each other share one post: "❄️ **a**, **b** and **c** hit the Grinch for **506**! 💥 1 critical hit!", or "**14 elves**" when there are more than 5.
    - A throw that starts a blizzard, or lands the Final Blow, always gets its own post. So does every `/snowball`.
  - **My stats:** privately shows your rank, points, throws, crits, heists, riddles, when your next snowball is ready, and whether you're holding cocoa.
  - **Leaderboard** and **How to play:** private.
  - Old boards' buttons keep working.
- **The channel name and topic** show his health at a glance, edited together. Discord allows 2 channel edits per 10 minutes, so they change at most every 5.5 minutes.

  | State | Channel name |
  |---|---|
  | Live | `❄️┃grinch-61┃▰▰▰▰▰▰▱▱▱▱` |
  | Blizzard | `🌨️┃blizzard-61┃…` |
  | Stunned | `😵┃he-dropped-something` |
  | Cornered | `🏠┃cornered-at-1` |
  | Finale | `⚔️┃last-stand` |
  | Paused | `⏸️┃paused-61` |
  | Defeated | `🎄┃christmas-saved` |

  - The topic reads "🦹 The Grinch is 61% grumpy · {status} · Throw snowballs in #event with /snowball".
  - If Discord refuses the symbols, it falls back to plain names like `grinch-61`.
  - `start` remembers the channel's own name and topic, and `reset` puts them back.
- **If the board channel is ever set to the same channel as the event channel**, the old behaviour comes back: the board re-posts itself at the bottom after 15 messages, at most every 3 minutes.

### 3.4 Snowballs

- Thrown with `/snowball` in the event channel (anywhere else gives a private pointer to it) or the board button.
- **Damage:** a roll of 80 to 120, ×3 on a critical hit (10%, or guaranteed with cocoa), ×2 during a blizzard, ×0.8 under the cookie trap (act 2), ×1.25 under sneak (act 3), then rounded. That number is what the reply shows and what the player scores. His health drops by that number × pacing (section 4).
- **Cooldown:** 10 minutes from your last throw, or 5 if a blizzard is on when you throw. A refused throw doesn't use it. If you're on cooldown you're told privately when you can throw next.
- **Replies** end with his current health, e.g. "· 🦹 Grinch at **61%**":
  - `❄️ **name** hit the Grinch for **104**!`
  - `💥 **CRITICAL!** **name** nailed the Grinch for **312**!` with one of his crit lines quoted underneath.
  - Then `☕ (hot cocoa power)` and `🌨️ (blizzard bonus)` where they apply, and the blizzard start or `⚔️ THAT'S THE FINAL BLOW! 🎄` when that happens.
- Every hit goes on the board's feed.

### 3.5 Blizzards

- **Natural:** **8** different throwers within **3 minutes** start a blizzard (6 under 🔔 wake). It's announced in the reply of the throw that triggered it, plus a Grinch line. There's at least **30 minutes** between natural blizzards, and none at all under 🤫 sneak.
- **Rally:** `/grinchstaff rally` works while live or in the finale, except during a blizzard. It ignores the 30 minute gap but has its own shared **60 minute** cooldown, and works even under sneak.
- **Effect:** **5 minutes** of double damage and halved cooldowns. The board shows the countdown.
- A blizzard ends straight away when he's stunned or cornered. The thrower count starts again from zero after each blizzard.

### 3.6 Heists

- **When:** the first comes 60 to 120 minutes after the start. Each later one is a fresh random gap after the last ends: 60 to 120 minutes, or 30 to 60 once it's act 3. A heist only starts while the hunt is live, so if one comes due during a stun or pause, it waits until play resumes.
- **Where:** a random raid channel with a message in the last **10 minutes**, judged by the age of its last message, without reading it. If none qualifies, it tries again in 5 minutes. Staff can start one anywhere with `/grinchstaff heist channel:`.
- **Two sizes:**

  | | Normal | **Big heist** (about 1 in 3) |
  |---|---|---|
  | Lasts | 2 to 3 minutes | **5 to 10 minutes** |
  | Elves needed | 8 (12 in act 3) | 24 (36 in act 3) |
  | Foiled | 3% hit, +150 each | 9% hit, +300 each |
  | Lost | heals 2% | heals 4% |

  The cookie trap cuts the elves needed by 25%, never below 2. Staff can choose the size with `/grinchstaff heist big:true` or `big:false`.
- **The post:**
  > 🦹 **Grinch Bilby:** {heist line}
  > **HEIST!** 8 different elves must press **Stop him!** Time runs out {in 3 minutes}. Elves so far: **3 of 8**
  >
  > [🛑 Stop him!]

  A big heist starts with 🚨 and reads "**BIG HEIST!** He's going for the whole channel! … Call everyone in!". Each press updates the counter. Pressing twice is refused privately.
- **Foiled** the moment the last elf presses:
  - He takes 3% of 500,000 × pacing, doubled under the cookie trap. This only happens while he's live: in the finale only snowballs hurt him, so nobody misses out on the Final Blow.
  - Every rescuer gets **+150** (+300 for a big heist) and a heist credit.
  - What he stole from that channel is put back straight away.
  - The post becomes "✅ **HEIST FOILED!** @… stopped him! (+150 each, −N grump)" with a foiled line. With more than 12 rescuers it shows a count instead of names.
- **Failed** when time runs out:
  - He heals 2% (section 3.10), only while live.
  - He keeps what he stole until its 30 minutes are up.
  - The post becomes "❌ **He got away with it!** Only x of y elves made it. (+N grump)" with a gloat line.
- **A planned heist** (`grinch.plannedHeist` in the config) starts once at its set time, in its set channel: a BIG heist in #off-topic at 9:40pm EST on Dec 24. If he's stunned or busy then, it starts as soon as he's free, within the hour.
- **What he steals** (`cosmeticTheft`), the moment the heist starts:
  - In **#off-topic** he literally steals the "topic": the channel becomes **#off**, and he gloats there ("Nice channel topic. Mine now."). The channel's description isn't touched.
  - Anywhere else, if the channel name has a festive emoji (🎄 🎁 ⛄ ❄️ 🦌 🔔), he removes the first one and tidies any leftover `-`, `_` or `|`.
  - If it doesn't, he steals the **topic** instead. It becomes "This topic has been stolen by the Grinch. 🎁" and he gloats in that channel. Each channel's topic can only be stolen once at a time.
  - Foiling the heist puts that channel's name and topic back early. The defeat and `reset` put back everything.
  - Discord allows about 2 name or topic changes per channel every 10 minutes. The theft and the return use both, so a second heist in the same channel within 10 minutes changes it late.
  - **Nothing stays stolen longer than 30 minutes** (`stolenMaxMin`), counted from the start of the heist. After that the channel's name and topic go back on their own, whether or not a heist was stopped, and even while the hunt is paused.
  - This needs Manage Channels. Without it, heists still work and the theft is just skipped, with a note in the bot logs.
- If he's defeated during a heist, it's cancelled ("🎄 The Grinch has fled. Heist cancelled!").

### 3.7 The 66% and 33% beats

1. He's **stunned**:
   - His line is posted in small updates, with the vote right under it.
   - Any blizzard ends.
   - Throws are refused: "He's digging through the snow for what he dropped. Hold fire!", with a link to the vote, or "Snowballs are back on soon." once the vote has closed.
   - Riddles can't be answered.
2. **The vote opens** in small updates, right under his line, and lasts **15 minutes**. There are only two votes all hunt, so they sit with the big moments:

   | Beat | Option | Next act |
   |---|---|---|
   | 66% | 👣 **Follow the footprints** | The riddle trail (3.8). |
   | 66% | 🍪 **Set a cookie trap** | Heists need 25% fewer elves and do double damage. Snowballs do 20% less. |
   | 33% | 🔔 **Wake the whole house** | Blizzards need 6 throwers. He heals twice as fast when it's quiet. |
   | 33% | 🤫 **Sneak up quietly** | Snowballs do 25% more. Only elf rallies can start blizzards. |

   - The post updates its counts live, at most every 3 seconds so a busy vote doesn't fall behind.
   - Each member gets one vote, worth **+25**. The confirmation is private ("🗳️ You voted …! (+25)"), so a busy vote doesn't flood the channel.
   - **When it closes:** the most votes wins, and a tie is decided at random. The post changes to "🗳️ **The elves have decided!**", the result and his in-character reaction go to small updates.
3. **A staff elf posts the prize:** the icon contest at 66%, the poem contest at 33%.
4. **It carries on** when both of these are true:
   - the vote has closed
   - either 30 minutes have passed since the stun, or staff ran `/grinchstaff continue`

   Running `continue` while the vote is still open makes it carry on as soon as the vote closes. Bilby then posts "❄️ **The chase is back on!**" (act 2) or "❄️ **Up on the rooftops!**" (act 3).

### 3.8 Riddle trail

- **Automatic riddles:** only in act 2, and only if 👣 footprints won. Bilby posts **3** from the bank in section 11, never repeating one.
  - The first comes 5 minutes into the act.
  - The rest are spread over the time left before the 33% waypoint, at least 30 minutes apart, or every 45 minutes if that waypoint isn't set.
- **Staff riddles:** `/grinchstaff riddle question: answers:a|b|c` posts one straight away, in any act, while the hunt is live.
- **The post** goes in small updates, since there are only a few all hunt:
  > 👣 **Grinch Bilby:** Oops, dropped a note in the snow. Definitely not a clue. Don't read it.
  > 📜 **Note #n:** *riddle*
  > k elves have followed these footprints so far. The first 10 hit him hard!
  > 💥 **First to find him:** @… @… (once someone has)
  >
  > [👣 Answer]

  The button opens a one-line answer box.
- **Checking:** answers are lowercased, accents and punctuation are removed, a leading a/an/the is dropped, and a trailing "s" is trimmed. "The Snowflakes!" matches `snowflake`.
- **Wrong:** private "Not quite…", and that person waits 30 seconds before trying that riddle again.
- **Right:** among the first **10** solvers, each deals 0.5% of 500,000 × pacing and scores **+200**. Later solvers get **+50** and do no damage. Every solve is confirmed privately ("👣 You got it! …"). The riddle post is edited to name the first 10, without pinging them, so solves don't fill the channel.
- A riddle belongs to the act it was posted in. It closes when that act ends, and can't be answered while he's stunned or cornered.

### 3.9 Cheer

- `/cheer member:` in the event channel gives that member hot cocoa: their next snowball is a **guaranteed critical hit**.
- **Rules:**
  - one mug per giver per UTC day
  - not yourself, and not a bot
  - never the same person twice in the event
  - not someone who's already holding a mug
- The giver gets **+25**. The public post is "☕ @giver gave @member a mug of hot cocoa! …", with a disgusted Grinch line.

### 3.10 Floors, healing and waypoints

| Act | He can't drop below | He can't heal above |
|---|---|---|
| 1 | 330,000 (66%), which triggers the 66% beat | 500,000 |
| 2 | 165,000 (33%), which triggers the 33% beat | 330,000 |
| 3 | 5,000 (1%), which triggers cornered | 165,000 |
| Finale | 5,000 at first, falling to 0 over 8 minutes; 0 is the defeat | — |

- Progress is never lost: a recovered prize stays recovered.
- **Quiet server:** while live, if nobody has thrown for **20 minutes**, he heals 0.5% every **10 minutes** (twice that under 🔔 wake). The first heal of each quiet spell posts an idle taunt. Any throw stops it.
- **Healing and pacing:** when he's slowed down (pacing below 1), healing slows by the same amount, so a quiet night can't undo a day of play. When pacing is above 1, healing is divided by it, so a struggling server is never pushed back harder.

### 3.11 Cornered and finale

- **Cornered:**
  - The line is posted in small updates, and any blizzard ends.
  - Throws are refused ("He's cornered on the roof! The elves are getting ready…").
  - No new heists. One already running finishes as normal.
- **`/grinchstaff finale`** (only while cornered):
  - Posts his finale line and "⚔️ **THE LAST STAND!** … EVERY ELF, THROW EVERYTHING YOU'VE GOT in #event!" to small updates and the event channel.
  - The floor falls steadily from 1% to 0 over the first 8 minutes, so a rush can't end it before people arrive. After that the next hits can finish him.
  - Pacing targets **0 health 10 minutes later**, unsmoothed and capped at ×5, counting only throws since the finale began.
  - No heists or riddles in the finale.
- **The Final Blow** goes to whoever's snowball takes him to 0. The winning throw posts in both channels. Right after it, both get the defeat line and "🎄 **CHRISTMAS IS SAVED!** @user landed the **Final Blow**!", and everything stolen is put back.
- `/grinchstaff defeat` forces it at any point, with no Final Blow.

### 3.12 Event channel notices

The event channel hears about the moments that change whether you can throw, 2 seconds later so they land after the throw that caused them:

- **66% and 33%:** "😵 **He's stunned, and he dropped something!** Snowballs are on hold while we vote on how to chase him. 🗳️ Vote in #updates!"
- **Act 2 and act 3 start:** "❄️ **Snowballs are back on!** The elves chose **{vote winner}**. Get him!"
- **Cornered:** "🏠 **He's cornered on the roof!** Snowballs are on hold until **THE LAST STAND**. Stay close, elves!"
- **Finale and defeat:** the full message, the same as in small updates.

---

## 4. Pacing

Every 15 seconds, while live or in the finale:

```
target    = finale ? (0 hp, finaleAt + 10 min) : (this act's waypoint hp, its time)
            no time set → pacing unchanged (starts at ×1)
required  = (hp − targetHp) / max(minutes until target, 1)
observed  = unpaced damage in the last 60 min / clamp(minutes since start, 5, 60)
            nothing dealt yet → pacing unchanged
raw       = required / observed
pacing    = finale ? raw : 0.7 · pacing + 0.3 · raw
pacing    = clamp(pacing, 0.02, finale or past the target time ? 5 : 2.5)
```

- Unpaced damage includes snowballs, heists and riddles.
- **Points never use pacing.** The leaderboard is raw rolls, so nobody's score is ever skewed.
- A busy server can still reach a waypoint early. The floor holds him there until the beat runs.
- `/grinchstaff status` shows the current pacing.

---

## 5. Points

| Source | Points |
|---|---|
| Snowball | The number shown in the reply: roll × crit × blizzard × vote modifier, not pacing |
| Foiled heist | +150 to each rescuer, +300 for a big heist |
| Riddle | +200 for the first 10 solvers, then +50 |
| Vote | +25 |
| Cheer sent | +25 |

The leaderboard (`/grinch leaderboard` or the board button) is public and shows the top 10 with points above 0.

## 6. Participants and awards

### 6.1 Christmas 2026 role for everyone who took part

- Bilby marks a member as a **participant** the first time they:
  - throw a snowball
  - press a heist's Stop him! button, whether or not the heist is stopped
  - vote
  - answer a riddle, even wrongly
  - give cocoa

  Only receiving cocoa doesn't count.
- **Join date doesn't matter.** Anyone who took part counts, unlike the awards.
- **`/grinchstaff participants`** privately shows how many took part, with a CSV file (`user_id,name,points`).
- **`/grinchstaff participants give_role:true`** gives the **Christmas 2026** role (`1583873373203730713`, `grinch.participantRoleId`) to every participant still in the server. It skips bots and people who already have the role, shows progress as it goes, and lists anyone it couldn't give the role to. It's safe to run again.
- This needs **Manage Roles**, and Bilby's highest role must be above Christmas 2026 in the role list.
- A `reset` wipes the participant list too, so rehearsal players never count.

### 6.2 Awards (staff give the roles by hand)

- **Eligible:** members still in the server, not bots, who **joined before the transform** (`grinch.takeoverAt` = `2026-12-24T18:30:00Z`, 1:30pm EST).
- **Christmas Saviour:** the top 10 eligible players by points.
- **Final Blow:** whoever dealt the last hit, whatever their join date.
- **Heist Hero:** the eligible player with the most foiled heists, with points as the tie-break.
- **`/grinchstaff results`:** privately shows the public summary plus the winners' names and user IDs.
- **`results public:true`:** also posts the summary in the event channel. It covers:
  - totals: snowballs, crits, blizzards, heists stopped and lost, riddles, cocoa and elves
  - the Final Blow, the Heist Hero and the top 10

---

## 7. Staff reference

### 7.1 `/grinchstaff`

It's hidden from members by default (Manage Messages), and also checks for the staff role or a dev ID. All replies are private.

| Subcommand | Options | Effect |
|---|---|---|
| `start` | `rehearsal` (yes/no) | Posts his opening line (event channel) and the board (board channel), renames the board channel, and schedules the first heist. With rehearsal, only staff can play. You can't start for real while a rehearsal is running: `reset` it first. |
| `check` | | Read-only: checks Bilby's permissions in every hunt channel and for the participant role, and lists anything missing. |
| `status` | | Status, act, health, pacing, waypoints, modifiers, the next heist, the theft count, the stun or vote timer, and stats. |
| `pause` / `resume` | | Pause stops throws, votes, heists, healing and the tick. Resuming pushes every running end time (vote, stun, heist, blizzard, finale) back by the length of the pause, and resets the quiet-server timer. Milestone times don't move. |
| `continue` | | Ends a stun: straight away if the vote is closed, otherwise as soon as it closes. |
| `say` | `message`, `channel` (default: event channel), `reply_to` (message link), `image` | Bilby posts the message exactly as written. User mentions ping. Replies with a link to the post. |
| `react` | `message_link`, `emoji` | Bilby reacts. |
| `line` | `trigger` (any line bank key except the refusals), `channel` | Posts a random line for that trigger, prefixed `**Grinch Bilby:**`. |
| `rally` | | The elf rally blizzard (3.5). |
| `heist` | `channel` (default: a busy raid channel), `big` (default: random) | Starts a heist now. Live only, one at a time. |
| `riddle` | `question`, `answers` (separated by `\|`) | Posts a riddle now. Live only. |
| `waypoints` | `t66`, `t33`, `t1` | Sets pacing targets. Accepts `21:30` or `9:30pm` (EST, the next time that comes round), `2026-12-25 09:00` (EST), a Discord timestamp `<t:…>`, or Unix seconds. Works before `start` too. |
| `hp` | `action` (set/damage/heal), `amount` | Changes his health by hand, clamped to the current floor and ceiling. Landing on the floor triggers the beat. |
| `finale` | | Cornered only. Opens the last stand. |
| `defeat` | | Forces the defeat. |
| `results` | `public` (yes/no) | Section 6.2. |
| `participants` | `give_role` (yes/no) | The participant list as a CSV; with `give_role`, hands out the Christmas 2026 role (6.1). |
| `settings` | | A private panel with the live settings: cooldown, damage, crits, heists, blizzards, vote, stun, healing and raid channels. Changes work straight away; anything already running keeps its old length. |
| `reset` | | Only on a rehearsal, or before or after the real hunt. Puts back everything stolen, deletes the board, wipes all players and stats, and keeps the waypoint times. |

### 7.2 Member commands

- `/snowball`: throw a snowball. Event channel only.
- `/cheer member`: give someone cocoa. Event channel only.
- `/grinch leaderboard`: the public top 10.
- `/grinch help`: the rules, privately.

### 7.3 Tuning defaults

These are in `DEFAULT_TUNING` in `src/Services/GrinchHunt/index.ts`. Any of them can be overridden with a `grinch.tuning` object in the config, which then needs a restart. The 17 settings staff are most likely to need, plus the raid channels, can also be changed live with `/grinchstaff settings` (`src/Services/GrinchHunt/settings.ts`). Those changes are saved with the event, so they survive restarts and `reset`. Each one has a safe range, and typing `default` puts it back.

| Key | Default | Key | Default |
|---|---|---|---|
| `maxHp` | 500000 | `heistWindowMin` / `bigHeistWindowMin` | [2, 3] / [5, 10] |
| `dmgMin` / `dmgMax` | 80 / 120 | `heistActiveMin` | 10 |
| `critChance` / `critMult` | 0.1 / 3 | `heistHit` / `heistHeal` | 0.03 / 0.02 |
| `cooldownMin` | 10 | `cosmeticTheft` | true |
| `blizzardThrowers` | 8 | `boardRepostAfterMsgs` | 15 |
| `blizzardWindowMin` | 3 | `boardRepostMinGapMin` | 3 |
| `blizzardMin` | 5 | `boardEditGapSec` | 20 |
| `blizzardGapMin` | 30 | `idleMin` / `regenEveryMin` / `regen` | 20 / 10 / 0.005 |
| `rallyGapMin` | 60 | `stunMaxMin` / `voteMin` / `finaleMin` | 30 / 15 / 10 |
| `heistEveryMin` | [60, 120] | `riddleHit` / `riddleFirstN` | 0.005 / 10 |
| `heistEveryAct3Min` | [30, 60] | `riddleRetrySec` / `autoRiddles` | 30 / 3 |
| `heistNeeded` / `heistNeededAct3` | 8 / 12 (`bigHeistMult` 3, `bigHeistChance` 0.33) | `pacingMin` / `pacingMax` / `pacingLate` | 0.02 / 2.5 / 5 |

### 7.4 Permissions Bilby needs

- **Event channel and small updates:** View, Send Messages, Embed Links, Read Message History.
- **Board channel:** View, Send Messages, Embed Links, Read Message History, and **Manage Channels** for the live name and topic.
- **Raid channels:** View, Send Messages, Read Message History, and **Manage Channels** for stealing emoji and topics.
- **Server-wide:** **Manage Roles**, with Bilby's role above Christmas 2026, only for `participants give_role:true` at the end.
- **Not needed:** the Message Content intent, because nothing reads what people write.

---

## 8. Implementation

### 8.1 Files

```
config/default.json                           "grinch" section (8.4)
src/Services/GrinchHunt/index.ts              GrinchHuntService: state, queue, tick, pacing, board, snowballs,
                                              blizzards, heists, theft, votes, riddles, cheer, results, staff
                                              actions
src/Services/GrinchHunt/lines.ts              line bank, riddle bank, answer normalisation
src/Services/Database/models/grinchEvent.ts   event document type
src/Services/Database/models/grinchPlayer.ts  player document type
src/Services/Database/index.ts                registers grinchEvent and grinchPlayers (unique index on userId)
src/Services/index.ts                         services.grinch
src/Commands/slash/snowball.ts                /snowball
src/Commands/slash/cheer.ts                   /cheer
src/Commands/slash/grinch.ts                  /grinch leaderboard | help
src/Commands/slash/grinchstaff.ts             /grinchstaff, plus parseTime()
src/Events/events/grinchInteractions.ts       buttons and the riddle answer box
src/Events/events/grinchMessages.ts           counts event-channel messages (board re-post, shared-channel mode only)
docs/grinch-bilby.png                         the avatar
```

Interaction IDs:
- buttons: `grinch:throw`, `grinch:me`, `grinch:lb`, `grinch:help`, `grinch:heist`, `grinch:vote:<option>`, `grinch:riddle:<n>`
- answer box: `grinch:riddle-answer:<n>`

They're fixed IDs handled by one global InteractionCreate event, so old messages keep working after a restart. They only respond in The Heeler House.

### 8.2 State and persistence

- **One event document:** `grinchEvent` with `_id: "event"`, held in memory. The fields are in `models/grinchEvent.ts`:
  - status, rehearsal flag, health, act, waypoints, pacing
  - board message and the count of messages since it was posted
  - recent damage, hits and throwers
  - blizzard, rally, stun, vote and modifiers
  - the current heist and when the next is due
  - thefts, riddles, timers and stats
- **Players:** one `grinchPlayers` document per user, with points, throws, crits, heists foiled, riddles solved, last throw, cocoa, last cheer day, who they've cheered, votes and riddle retry times.
- **No races:** every change goes through one promise queue, so health, floors, beats and the Final Blow can't clash. Discord posts are started from the queue but never waited on, so a slow API never holds up throws.
- **Saving:** the event is saved 5 seconds after a change, and straight away on status changes, heists, theft, new votes and new riddles. Player updates are atomic upserts, so points are never lost. A crash loses at most 5 seconds of health changes.
- **On restart:** it reloads the event and re-posts the board if it's missing. Every timer works from a stored end time, so anything that was due while it was down resolves on the first tick.

### 8.3 The tick (every 15 seconds while running and not paused)

1. Drop recent-damage entries older than 60 minutes and blizzard-window throwers older than 3 minutes.
2. Close a vote whose time is up. End a stun whose vote is closed and whose time is up.
3. Update pacing (live or finale).
4. Quiet-server healing.
5. Resolve a heist whose time is up, or start one if it's due and he's live.
6. Post the next automatic riddle if it's due.
7. Re-post the board if it's buried, otherwise edit it if it's changed and 20 seconds have passed.

### 8.4 Config

```json
"grinch": {
    "eventChannelId": "1585704455989362889",
    "boardChannelId": "1585718190540071033",
    "updatesChannelId": "1582034503017304274",
    "heistChannelIds": ["962936076404686859", "1585704455989362889", "961057412465438822", "1012812013795295233", "1448942142306258975"],
    "takeoverAt": "2026-12-24T18:30:00Z",
    "participantRoleId": "1583873373203730713",
    "waypoints": ["2026-12-25T03:00:00Z", "2026-12-25T19:00:00Z", "2026-12-26T02:30:00Z"]
}
```

### 8.5 Testing

A fake-client run of the whole fight passes **103 checks**:
- **Getting started:** nobody plays before the start; the board posts in the board channel; the board channel's name and topic update and are restored on reset; throws are public and show his health; cooldowns; My stats.
- **Throws and blizzards:** points equal the raw roll; a blizzard at 8 throwers.
- **Cheer:** one mug a day, none to yourself, and a guaranteed crit.
- **Heists:** foiled by 5; the theft happens as the heist starts ("topic" from #off-topic, the emoji from a name, or the topic); foiling it puts it back, failing leaves it stolen for up to 30 minutes.
- **Pacing:** stays within its clamps.
- **Beats and votes:** the 66% stun; throws refused while stunned; double votes refused; `continue` waits for the vote; the footprints act.
- **Riddles:** an automatic riddle; wrong answers and the retry wait; a normalised right answer; healing capped at 66%.
- **Later beats:** the 33% stun and its automatic carry-on into act 3 sneak; cornered.
- **Ending:** the finale and the Final Blow; everything stolen restored.
- **Afterwards:** participants tracked (cocoa alone doesn't count); results eligibility; reset; rehearsal (staff only, real start blocked); the board renders; time parsing.

It hasn't been run in real Discord yet. A rehearsal (`start rehearsal:true`, then `reset`) is the first real check, but it posts in the real event channel, so only do it while members can't see that channel.

---

## 9. Not doing

- An inside elf or clues: Bilby himself is the Grinch.
- A webhook persona.
- Automatic award roles. Staff give those by hand; only the participant role is handed out by command.
- Staff pings: staff watch the event channel.
- Pinning the board: it has its own channel.
- Reading or scoring chat messages.

---

## 10. Line bank (`lines.ts`)

One line per trigger is picked at random. `{channel}`, `{user}`, `{target}`, `{elf}` and `{n}` are filled in.

| Trigger | Lines | Where |
|---|---|---|
| `huntStart` | "Oh, you want them back? Come and get them. Bring a coat. 🎁" · "Snowballs? SNOWBALLS? That's your plan? Go on then. Try it." | Event channel and small updates, at `start` |
| `crit` | "OW. Right in the hat." · "My EAR. You got my EAR." · "That one had ICE in it!" | Quoted under a crit reply |
| `idle` | "Awfully quiet in here. I could get used to this." · "Is that it? Is the snowball war over? Did I win?" · "Shh. Hear that? That's the sound of nobody saving Christmas." | Event channel, first heal of a quiet spell |
| `blizzard` | "Who turned on the WEATHER?!" · "Too many snowballs! TOO MANY SNOWBALLS!" | Event channel, natural blizzard |
| `rally` | "{elf} rang the sleigh bells and now EVERYONE'S throwing. Rude." | Event channel, elf rally |
| `heistStart` | "Ooh, what a festive little channel {channel} is. Nobody's using all this cheer, right?" · "Don't mind me, just borrowing some tinsel from {channel}. Forever." · "{channel} looks far too happy. Let me fix that." | Heist post |
| `heistFoiled` | "ACK. Fine. Keep it. It was crooked anyway." · "{n} elves?! That's cheating!" | Foiled heist |
| `heistFailed` | "Too slow! It's mine now. I'm going to put it in my cave and NOT decorate it." · "Hah! Snoozers are losers, {channel}." | Failed heist |
| `topicStolen` | "Nice channel topic. Mine now." | The robbed channel |
| `cheer` | "{user} gave {target} a mug of hot cocoa. Disgusting. Wholesome. Disgusting." · "{user} handed {target} some hot cocoa. Ugh, the FRIENDSHIP in here." | Quoted under a cheer |
| `stun66` | "ARGHHH! You knocked it right out of my sack! I DROPPED THE PRIZE WINNER!" | Small updates |
| `stun33` | "NOT AGAIN! Stop hitting the SACK! There goes the POEM CONTEST WINNER!" | Small updates |
| `vote:footprints` | "Footprints? You'll never follow my footprints. I'm extremely light on my feet." | Small updates, with the vote result |
| `vote:trap` | "A cookie trap? Please. I'm far too clever for a… are those choc chip?" | Small updates, with the vote result |
| `vote:wake` | "Everyone's AWAKE?! It's the middle of the night!" | Small updates, with the vote result |
| `vote:sneak` | "Why is it so quiet? I don't like it when it's quiet." | Small updates, with the vote result |
| `riddle` | "Oops, dropped a note in the snow. Definitely not a clue. Don't read it." | Riddle post, small updates |
| `cornered` | "You'll never get me up here! …Why are there so many of you. Why are you all holding snowballs." | Small updates |
| `finale` | "FINE! COME AND GET ME! I'm not scared of a few hundred… oh no." | Event channel and small updates |
| `defeat` | "This server is TOO CHEERFUL. I give up! Take your prizes. Take your Christmas. Take your silly little bilby back!" | Event channel and small updates |
| `refuseStun` | "He's digging through the snow for what he dropped. Hold fire!" | Private refusal |
| `refuseCornered` | "He's cornered on the roof! The elves are getting ready…" | Private refusal |

## 11. Riddle bank

| Riddle | Accepted answers |
|---|---|
| The more of me you make, the more you leave behind in the snow. | footprint, footstep, track |
| I'm hung up with care but I've only got one foot. | stocking, christmas stocking |
| I've got needles but I never sew, and lights but I'm never switched on at the wall. | christmas tree, tree |
| You pull me at dinner, I go bang, and there's a paper crown inside. | cracker, christmas cracker, bon bon, bonbon |
| I fall from the sky without getting hurt. Six points, and no two of us are the same. | snowflake, snow flake |
| Coal for eyes, a carrot for a nose, and I'm gone as soon as the sun comes out. | snowman, snow man |
| I've got a very long list and a very short deadline, and I only work one night a year. | santa, santa claus, father christmas, saint nick |

---

## 12. Still open

1. Put the code live before the transform.
2. The review page has previews of every automatic message and drafts of every staff post.
3. Bilby needs **Send Messages** in small updates (`1582034503017304274`) and **Manage Channels** in `961057412465438822`. A read-only check on Dec 24 found everything else in place. Run `/grinchstaff check` to confirm.
