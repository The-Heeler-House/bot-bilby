/*
 * The Grinch Hunt: day 11 of the Heeler House 12 days of Christmas.
 * Grinch Bilby has stolen the prizes; the server snowballs him into giving
 * them back. Spec: docs/grinch-hunt.md.
 *
 * Temporary — delete this service, its commands and events after the event.
 *
 * All game state lives in one in-memory document (mirrored to MongoDB) and
 * every change to it runs through a single promise queue, so health, floors,
 * beats and the Final Blow can never race.
 */

import config from "config";
import {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ChannelSelectMenuBuilder,
    ChannelType,
    Client,
    EmbedBuilder,
    Events,
    GuildMember,
    Message,
    MessageCreateOptions,
    SnowflakeUtil,
    StringSelectMenuBuilder,
    TextChannel,
    escapeMarkdown,
    PermissionFlagsBits,
} from "discord.js";
import DatabaseService from "../Database";
import GrinchEvent, { GrinchBeat, GrinchStatus } from "../Database/models/grinchEvent";
import GrinchPlayer from "../Database/models/grinchPlayer";
import { THH_SERVER_ID, devIds, roleIds } from "../../constants";
import * as logger from "../../logger";
import { RIDDLES, isCorrect, line } from "./lines";
import { SETTINGS, applySettings, current, isChanged, parse, show, showDefault } from "./settings";

// ---------------------------------------------------------------- config

export const GRINCH = {
    eventChannelId: config.get<string>("grinch.eventChannelId"),
    updatesChannelId: config.get<string>("grinch.updatesChannelId"),
    participantRoleId: config.has("grinch.participantRoleId") ? config.get<string>("grinch.participantRoleId") : null,
    boardChannelId: config.has("grinch.boardChannelId") ? config.get<string>("grinch.boardChannelId") : config.get<string>("grinch.eventChannelId"),
    heistChannelIds: config.get<string[]>("grinch.heistChannelIds"),
    takeoverAt: new Date(config.get<string>("grinch.takeoverAt")),
    /** Planned milestone times (66%, 33%, cornered). Staff can move them with /grinchstaff waypoints. */
    /** One heist picked by staff in advance: it starts at this time (or within the hour, once he's free). */
    plannedHeist: (config.has("grinch.plannedHeist") ? config.get("grinch.plannedHeist") : undefined) as { at: string; channelId: string; big?: boolean } | undefined,
    waypoints: (config.has("grinch.waypoints") ? config.get<string[]>("grinch.waypoints") : []).map(t => t ? new Date(t) : undefined),
};

const DEFAULT_TUNING = {
    maxHp: 500000, /* sized for ~17k members over a ~32 hour hunt */ dmgMin: 80, dmgMax: 120, critChance: 0.1, critMult: 3, cooldownMin: 10,
    blizzardThrowers: 8, blizzardWindowMin: 3, blizzardMin: 5, blizzardGapMin: 30, rallyGapMin: 60,
    heistEveryMin: [60, 120], heistEveryAct3Min: [30, 60], heistNeeded: 8, heistNeededAct3: 12,
    heistWindowMin: [2, 3], heistActiveMin: 10,
    // About 1 in 3 heists is a BIG heist: 5 to 10 minutes, 3× the elves, 3× the hit, double points and heal.
    bigHeistChance: 0.33, bigHeistWindowMin: [5, 10], bigHeistMult: 3,
    heistHit: 0.03, heistHeal: 0.02, cosmeticTheft: true, stolenMaxMin: 30,
    festiveEmoji: ["🎄", "🎁", "⛄", "❄️", "❄", "🦌", "🔔"],
    boardRepostAfterMsgs: 15, boardRepostMinGapMin: 3, boardEditGapSec: 20,
    idleMin: 20, regen: 0.005, regenEveryMin: 10,
    stunMaxMin: 30, voteMin: 15, finaleMin: 10,
    riddleHit: 0.005, riddleFirstN: 10, riddleRetrySec: 30, autoRiddles: 3,
    // The hunt runs ~32 hours, so a busy server needs slowing right down (×0.02 = 50× slower).
    pacingMin: 0.02, pacingMax: 2.5, pacingLate: 5,
};
export const TUNING: typeof DEFAULT_TUNING = config.has("grinch.tuning")
    ? { ...DEFAULT_TUNING, ...config.get<Partial<typeof DEFAULT_TUNING>>("grinch.tuning") }
    : DEFAULT_TUNING;
/** The starting values. TUNING itself changes with /grinchstaff settings. */
export const DEFAULTS = structuredClone(TUNING);
export const DEFAULT_CHANNELS = [...GRINCH.heistChannelIds];

const TICK_MS = 15 * 1000;
const MIN = 60 * 1000;
/** Board-button hits are grouped into one event channel post at most this often. */
const BOARD_HIT_GAP_MS = 4000;
/** Event channel notices wait this long, so they land after the throw that caused them. */
const EVENT_NOTICE_DELAY_MS = 2000;
/** Posts with live counts (votes, riddles) are edited at most this often. */
const LIVE_EDIT_GAP_MS = 3000;
/** The last stand can't end before this share of its planned length. */
const FINALE_MIN_SHARE = 0.8;
const STOLEN_TOPIC = "This topic has been stolen by the Grinch. 🎁";

const VOTE_OPTIONS: Record<GrinchBeat, { id: string; label: string; emoji: string; effect: string }[]> = {
    "66": [
        { id: "footprints", label: "Follow the footprints", emoji: "👣", effect: "He drops riddles as he runs. Solve them for big hits." },
        { id: "trap", label: "Set a cookie trap", emoji: "🍪", effect: "Heists need 25% fewer elves and hit twice as hard, but snowballs do 20% less." },
    ],
    "33": [
        { id: "wake", label: "Wake the whole house", emoji: "🔔", effect: "Blizzards need 2 fewer throwers, but he heals twice as fast when it's quiet." },
        { id: "sneak", label: "Sneak up quietly", emoji: "🤫", effect: "Snowballs do 25% more, but only elf rallies can start a blizzard." },
    ],
};

const PRIZES = ["Server icon contest prize", "Poem contest prize", "Christmas Day"];

// ---------------------------------------------------------------- helpers

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const ts = (d: Date | number, style = "R") => `<t:${Math.floor(new Date(d).getTime() / 1000)}:${style}>`;
const NO_PINGS = { parse: [] as never[] };
/** A text progress bar, e.g. ▰▰▰▱▱. */
const meter = (fraction: number, width: number, on = "█", off = "░") => {
    const n = Math.round(clamp(fraction, 0, 1) * width);
    return on.repeat(n) + off.repeat(width - n);
};

const RUNNING: GrinchStatus[] = ["live", "stunned", "cornered", "finale", "paused"];

/** Fits both send and edit. */
type Payload = { allowedMentions?: { parse: never[] }; content?: string; embeds?: EmbedBuilder[]; components?: ActionRowBuilder<ButtonBuilder>[] };

export type Hit = { name: string; base: number; crit: boolean; urgent: boolean };
export type Reply = { content: string; ephemeral?: boolean; embeds?: EmbedBuilder[]; hit?: Hit; /** Refused because of the cooldown. */ cooling?: boolean };

export function isStaffMember(userId: string, member: GuildMember | null | undefined) {
    return devIds.includes(userId) || !!member?.roles?.cache?.has(roleIds.staff);
}

function newEvent(): GrinchEvent {
    return {
        _id: "event",
        status: "setup",
        testMode: false,
        maxHp: TUNING.maxHp,
        hp: TUNING.maxHp,
        act: 1,
        waypoints: [0.66, 0.33, 0.01].map((hpFraction, i) => ({ hpFraction, ...(GRINCH.waypoints[i] ? { at: GRINCH.waypoints[i] } : {}) })),
        pacing: 1,
        messagesSinceBoard: 0,
        recentDamage: [],
        recentHits: [],
        recentThrowers: [],
        blizzard: {},
        modifiers: {},
        stolen: [],
        riddles: [],
        autoRiddlesPosted: 0,
        usedRiddles: [],
        idleAnnounced: false,
        stats: { throws: 0, crits: 0, blizzards: 0, heistsFoiled: 0, heistsFailed: 0, riddlesSolved: 0, cheers: 0 },
    };
}

function emptyPlayer(userId: string, name: string): GrinchPlayer {
    return { userId, name, points: 0, throws: 0, crits: 0, heistsFoiled: 0, riddlesSolved: 0, cocoa: false, cheered: [], votes: [], riddleRetryAt: {} };
}

// ---------------------------------------------------------------- service

export default class GrinchHuntService {
    private client: Client;
    private database: DatabaseService;
    public ev: GrinchEvent | null = null;
    private queue: Promise<unknown> = Promise.resolve();
    private saveTimer: NodeJS.Timeout | null = null;
    private boardDirty = false;
    private lastBoardEdit = 0;
    private loaded = false;

    constructor(client: Client, database: DatabaseService) {
        this.client = client;
        this.database = database;

        client.once(Events.ClientReady, async () => {
            await database.waitForConnection();
            await this.run(() => this.load());
            setInterval(() => this.run(() => this.tick()), TICK_MS).unref();
        });
    }

    /** Runs fn after every earlier change has finished. Errors are logged, never thrown into the queue. */
    public run<T>(fn: () => Promise<T>): Promise<T> {
        const result = this.queue.then(fn);
        this.queue = result.catch(error => logger.error("Grinch Hunt: queued action failed.\n", error, error?.stack));
        return result;
    }

    private get events() { return this.database.collections.grinchEvent; }
    private get players() { return this.database.collections.grinchPlayers; }

    private async load() {
        this.ev = await this.events.findOne({ _id: "event" });
        applySettings(this.ev?.settings);
        this.loaded = true;
        if (this.ev && RUNNING.includes(this.ev.status)) {
            // Re-attach the board; post a fresh one if it's gone.
            const existing = this.ev.boardMessageId && await this.boardChannel().then(c => c.messages.fetch(this.ev.boardMessageId)).catch(() => null);
            if (!existing) await this.repostBoard();
        }
    }

    private save(now = false) {
        if (!this.ev) return;
        // Never push a waiting save back: steady play would postpone it forever.
        if (!now && this.saveTimer) return;
        if (this.saveTimer) clearTimeout(this.saveTimer);
        const write = () => {
            this.saveTimer = null;
            if (!this.ev) return;
            this.events.replaceOne({ _id: "event" }, this.ev, { upsert: true })
                .catch(error => logger.error("Grinch Hunt: failed to save event.\n", error));
        };
        if (now) write();
        else this.saveTimer = setTimeout(write, 5000);
    }

    private dirty() { this.boardDirty = true; this.save(); }

    // ------------------------------------------------------------ discord io

    private async channel(id: string) {
        return await this.client.channels.fetch(id) as TextChannel;
    }

    /** Fire-and-forget post: Discord latency never holds up the queue. */
    private post(channelId: string, payload: string | MessageCreateOptions): Promise<Message | null> {
        const options = typeof payload === "string" ? { content: payload } : payload;
        return this.channel(channelId)
            .then(c => c.send({ allowedMentions: NO_PINGS, ...options }))
            .catch(error => { logger.error(`Grinch Hunt: couldn't post in ${channelId}.\n`, error); return null; });
    }

    private liveEdits = new Map<string, { timer: NodeJS.Timeout | null; last: number }>();

    /** Edits a post that has live counts, sharing one edit between changes that land close together. */
    private editLive(channelId: string, messageId: string, build: () => Payload, now = false) {
        const state = this.liveEdits.get(messageId) ?? { timer: null, last: 0 };
        this.liveEdits.set(messageId, state);
        if (state.timer) {
            if (!now) return;
            clearTimeout(state.timer);
        }
        const wait = now || !state.last ? 0 : Math.max(0, state.last + LIVE_EDIT_GAP_MS - performance.now());
        state.timer = setTimeout(() => {
            state.timer = null;
            state.last = performance.now();
            this.channel(channelId).then(c => c.messages.edit(messageId, build())).catch(() => null);
        }, wait);
    }

    /** Big moments go to the small-updates channel. The event channel keeps the play-by-play, plus short notices (noticeInEvent). */
    private update(content: string) {
        return this.post(GRINCH.updatesChannelId || GRINCH.eventChannelId, content);
    }

    private announce(content: string) {
        return this.update(`**Grinch Bilby:** ${content}`);
    }

    private say(content: string, channelId = GRINCH.eventChannelId) {
        return this.post(channelId, `**Grinch Bilby:** ${content}`);
    }

    /** A line in the event channel as well as small updates, just after the throw that caused it. */
    private noticeInEvent(content: string) {
        if (!GRINCH.updatesChannelId || GRINCH.updatesChannelId === GRINCH.eventChannelId) return;
        setTimeout(() => { this.flushBoardHits(); this.post(GRINCH.eventChannelId, content); }, EVENT_NOTICE_DELAY_MS);
    }

    // ------------------------------------------------------------ state rules

    public isRunning() { return !!this.ev && RUNNING.includes(this.ev.status); }

    /** Who may play right now. Before the start, and in rehearsal, only staff. */
    public canPlay(userId: string, member: GuildMember | null | undefined) {
        if (!this.ev || this.ev.status === "setup" || this.ev.testMode) return isStaffMember(userId, member);
        return true;
    }

    private floorHp() {
        const ev = this.ev;
        if (ev.status === "defeated") return 0;
        if (ev.status === "finale") {
            // His last 1% can only fall so fast, so the last stand never ends before people arrive.
            const share = (Date.now() - new Date(ev.finaleAt).getTime()) / (TUNING.finaleMin * FINALE_MIN_SHARE * MIN);
            return Math.max(0, Math.round(ev.waypoints[2].hpFraction * ev.maxHp * (1 - share)));
        }
        return Math.round(ev.waypoints[ev.act - 1].hpFraction * ev.maxHp);
    }

    private ceilingHp() {
        const ev = this.ev;
        if (ev.act === 1) return ev.maxHp;
        return Math.round(ev.waypoints[ev.act - 2].hpFraction * ev.maxHp);
    }

    private blizzardActive(now = Date.now()) {
        return !!this.ev?.blizzard.endsAt && new Date(this.ev.blizzard.endsAt).getTime() > now;
    }

    /** Takes base (unpaced) damage off him. Returns the health actually removed. */
    private damage(base: number, byUserId?: string): number {
        const ev = this.ev;
        const before = ev.hp;
        ev.hp = Math.max(this.floorHp(), Math.round(ev.hp - base * ev.pacing));
        ev.recentDamage.push({ base, at: new Date() });
        const dealt = before - ev.hp;
        if (ev.hp <= this.floorHp()) this.reachedFloor(byUserId);
        this.dirty();
        return dealt;
    }

    /** Heals a fraction of max health. Pacing works against healing, never for it. */
    private heal(fraction: number): number {
        const ev = this.ev;
        const before = ev.hp;
        // Heals follow the same tempo as damage when he's slowed down (pacing < 1), and are
        // softened when the server is struggling (pacing > 1), so they never undo hours of play.
        const scale = ev.pacing < 1 ? ev.pacing : 1 / ev.pacing;
        ev.hp = Math.min(this.ceilingHp(), Math.round(ev.hp + fraction * ev.maxHp * scale));
        this.dirty();
        return ev.hp - before;
    }

    private reachedFloor(byUserId?: string) {
        const ev = this.ev;
        if (ev.status === "finale") { if (ev.hp <= 0) this.defeat(byUserId); return; }
        if (ev.status !== "live") return;
        ev.waypoints[ev.act - 1].reachedAt = new Date();
        if (ev.act === 3) this.corner();
        else this.stun(ev.act === 1 ? "66" : "33");
    }

    // ------------------------------------------------------------ beats

    private stun(beat: GrinchBeat) {
        const ev = this.ev;
        ev.status = "stunned";
        ev.stun = { beat, until: new Date(Date.now() + TUNING.stunMaxMin * MIN) };
        this.endBlizzard();
        this.announce(`${line(beat === "66" ? "stun66" : "stun33")}\n🗳️ He's stunned! Vote below on how we chase him. 👇`);
        this.openVote(beat);
        this.noticeInEvent(`😵 **He's stunned, and he dropped something!** Snowballs are on hold while we vote on how to chase him. 🗳️ Vote in <#${GRINCH.updatesChannelId}>!`);
        this.save(true);
    }

    private openVote(beat: GrinchBeat) {
        const options = VOTE_OPTIONS[beat];
        const endsAt = new Date(Date.now() + TUNING.voteMin * MIN);
        // Only two votes all hunt, so they sit with the big moments in small updates.
        const channelId = GRINCH.updatesChannelId || GRINCH.eventChannelId;
        this.ev.vote = { beat, options: options.map(o => o.id), ballots: {}, endsAt, channelId, messageId: "", closed: false };
        this.post(channelId, this.voteMessage()).then(msg => {
            if (msg && this.ev?.vote?.beat === beat) { this.ev.vote.messageId = msg.id; this.save(true); }
        });
    }

    private voteMessage(): Payload {
        const vote = this.ev.vote;
        const options = VOTE_OPTIONS[vote.beat];
        const counts = (id: string) => Object.values(vote.ballots).filter(b => b === id).length;
        const body = options.map(o => `${o.emoji} **${o.label}** (${counts(o.id)}): ${o.effect}`).join("\n");
        const head = vote.closed
            ? `🗳️ **The elves have decided!**`
            : `🗳️ **Which way, elves?** He's getting away! Vote for how we chase him. Closes ${ts(vote.endsAt)}.`;
        return {
            content: `${head}\n${body}`,
            components: vote.closed ? [] : [new ActionRowBuilder<ButtonBuilder>().addComponents(
                options.map(o => new ButtonBuilder().setCustomId(`grinch:vote:${o.id}`).setLabel(o.label).setEmoji(o.emoji).setStyle(ButtonStyle.Primary)),
            )],
        };
    }

    private closeVote() {
        const ev = this.ev;
        const vote = ev.vote;
        vote.closed = true;
        const options = VOTE_OPTIONS[vote.beat];
        const tally = options.map(o => ({ o, n: Object.values(vote.ballots).filter(b => b === o.id).length }));
        const best = Math.max(...tally.map(t => t.n));
        const top = tally.filter(t => t.n === best);
        const winner = top[Math.floor(Math.random() * top.length)].o;
        if (vote.beat === "66") ev.modifiers.act2 = winner.id as "footprints" | "trap";
        else ev.modifiers.act3 = winner.id as "wake" | "sneak";

        if (vote.messageId) {
            this.editLive(vote.channelId, vote.messageId, () => this.voteMessage(), true);
        }
        const result = `🗳️ The elves chose **${winner.emoji} ${winner.label}**! ${winner.effect}`;
        this.update(`${result}\n**Grinch Bilby:** ${line(`vote:${winner.id}` as "vote:footprints")}`);
        this.save(true);
    }

    /** Ends a stun. Waits for the vote, so staff can call it early. */
    private endStun() {
        const ev = this.ev;
        ev.status = "live";
        ev.stun = undefined;
        ev.act = (ev.act + 1) as 2 | 3;
        ev.actStartedAt = new Date();
        ev.lastThrowAt = new Date();
        ev.idleAnnounced = false;
        if (!ev.nextHeistAt || new Date(ev.nextHeistAt).getTime() < Date.now()) this.scheduleHeist();
        if (ev.act === 2 && ev.modifiers.act2 === "footprints") ev.nextRiddleAt = new Date(Date.now() + 5 * MIN);
        this.update(ev.act === 2
            ? `❄️ **The chase is back on!** He's heading for the hills. Snowballs at the ready in <#${GRINCH.eventChannelId}>, elves!`
            : `❄️ **Up on the rooftops!** He's desperate now. He'll be raiding even more often. Back to <#${GRINCH.eventChannelId}>, don't let him get away!`);
        const beat: GrinchBeat = ev.act === 2 ? "66" : "33";
        const chosen = VOTE_OPTIONS[beat].find(o => o.id === (ev.act === 2 ? ev.modifiers.act2 : ev.modifiers.act3));
        this.noticeInEvent(`❄️ **Snowballs are back on!**${chosen ? ` The elves chose **${chosen.emoji} ${chosen.label}**.` : ""} Get him!`);
        this.dirty();
        this.save(true);
    }

    private corner() {
        const ev = this.ev;
        ev.status = "cornered";
        this.endBlizzard();
        this.announce(line("cornered"));
        this.noticeInEvent("🏠 **He's cornered on the roof!** Snowballs are on hold until **THE LAST STAND**. Stay close, elves!");
        this.save(true);
    }

    private endBlizzard() {
        if (this.blizzardActive()) this.ev.blizzard.endsAt = new Date();
    }

    private finalThrow: string | null = null;

    private defeat(byUserId?: string) {
        const ev = this.ev;
        ev.status = "defeated";
        ev.hp = 0;
        ev.defeatedAt = new Date();
        if (byUserId) ev.finalBlowBy = byUserId;
        ev.stun = undefined;
        this.endBlizzard();
        if (ev.heist) this.resolveHeist(false, true);
        if (this.finalThrow && GRINCH.updatesChannelId !== GRINCH.eventChannelId) this.update(this.finalThrow);
        const farewell = line("defeat") + (byUserId ? `\n🎄 **CHRISTMAS IS SAVED!** <@${byUserId}> landed the **Final Blow**! Thank you, every single elf. 💚` : `\n🎄 **CHRISTMAS IS SAVED!** Thank you, every single elf. 💚`);
        this.announce(farewell);
        this.noticeInEvent(`**Grinch Bilby:** ${farewell}`);
        this.restoreAll();
        this.dirty();
        this.save(true);
    }

    // ------------------------------------------------------------ pacing

    private updatePacing(now: number) {
        const ev = this.ev;
        let targetHp: number, targetAt: number;
        if (ev.status === "finale") {
            targetHp = 0;
            targetAt = new Date(ev.finaleAt).getTime() + TUNING.finaleMin * MIN;
        } else {
            const wp = ev.waypoints[ev.act - 1];
            if (!wp.at) return;
            targetHp = Math.round(wp.hpFraction * ev.maxHp);
            targetAt = new Date(wp.at).getTime();
        }
        const remaining = ev.hp - targetHp;
        if (remaining <= 0) return;
        const required = remaining / Math.max((targetAt - now) / MIN, 1);
        // The finale only counts its own throws: nobody could throw while he was cornered.
        const finale = ev.status === "finale";
        const since = new Date(finale ? ev.finaleAt : ev.startedAt).getTime();
        const windowMin = clamp((now - since) / MIN, finale ? 0.5 : 5, 60);
        const observed = ev.recentDamage.filter(d => new Date(d.at).getTime() >= since).reduce((sum, d) => sum + d.base, 0) / windowMin;
        if (observed <= 0) return;
        const raw = required / observed;
        const cap = ev.status === "finale" || now > targetAt ? TUNING.pacingLate : TUNING.pacingMax;
        const next = ev.status === "finale" ? raw : 0.7 * ev.pacing + 0.3 * raw;
        ev.pacing = Math.round(clamp(next, TUNING.pacingMin, cap) * 1000) / 1000;
    }

    // ------------------------------------------------------------ tick

    private async tick() {
        const ev = this.ev;
        if (!ev) return;
        const now = Date.now();
        this.restoreExpired(now);
        // Nothing runs while paused or just after the defeat, but the board still has to show it.
        if (ev.status === "paused" || (ev.status === "defeated" && now - new Date(ev.defeatedAt).getTime() < 60 * MIN)) return await this.refreshBoard(now);
        if (!RUNNING.includes(ev.status)) return;

        ev.recentDamage = ev.recentDamage.filter(d => now - new Date(d.at).getTime() < 60 * MIN);
        ev.recentThrowers = ev.recentThrowers.filter(t => now - new Date(t.at).getTime() < TUNING.blizzardWindowMin * MIN);
        if (ev.blizzard.endsAt && new Date(ev.blizzard.endsAt).getTime() <= now && !ev.blizzard["announcedEnd"]) {
            ev.blizzard["announcedEnd"] = true;
            this.dirty();
        }

        if (ev.vote && !ev.vote.closed && now >= new Date(ev.vote.endsAt).getTime()) this.closeVote();
        if (ev.status === "stunned" && ev.vote?.closed && now >= new Date(ev.stun.until).getTime()) this.endStun();

        if (ev.status === "live" || ev.status === "finale") this.updatePacing(now);

        // A quiet server lets him get comfy.
        if (ev.status === "live" && ev.lastThrowAt && now - new Date(ev.lastThrowAt).getTime() >= TUNING.idleMin * MIN
            && (!ev.lastRegenAt || now - new Date(ev.lastRegenAt).getTime() >= TUNING.regenEveryMin * MIN)
            && ev.hp < this.ceilingHp()) {
            this.heal(TUNING.regen * (ev.act === 3 && ev.modifiers.act3 === "wake" ? 2 : 1));
            ev.lastRegenAt = new Date();
            if (!ev.idleAnnounced) { ev.idleAnnounced = true; this.say(line("idle")); }
        }

        if (ev.heist && now >= new Date(ev.heist.endsAt).getTime()) this.resolveHeist(ev.heist.rescuers.length >= ev.heist.needed);
        else if (!ev.heist && !this.heistPosting && ev.status === "live" && this.plannedHeistDue(now)) {
            ev.plannedHeistDone = GRINCH.plannedHeist.at;
            await this.startHeist(GRINCH.plannedHeist.channelId, GRINCH.plannedHeist.big);
        } else if (!ev.heist && !this.heistPosting && ev.status === "live" && ev.nextHeistAt && now >= new Date(ev.nextHeistAt).getTime()) await this.startHeist();

        if (ev.status === "live" && ev.act === 2 && ev.modifiers.act2 === "footprints"
            && ev.autoRiddlesPosted < TUNING.autoRiddles && ev.nextRiddleAt && now >= new Date(ev.nextRiddleAt).getTime()) {
            this.postAutoRiddle();
        }

        await this.refreshBoard(now);
    }

    // ------------------------------------------------------------ board

    /** Shared or separate board channel? Separate means no re-posting at the bottom. */
    private get boardSharesEventChannel() { return GRINCH.boardChannelId === GRINCH.eventChannelId; }
    private boardChannel() { return this.channel(GRINCH.boardChannelId); }

    public pct() {
        return this.ev ? Math.max(0, Math.ceil((this.ev.hp / this.ev.maxHp) * 100)) : 100;
    }

    private statusLine() {
        const ev = this.ev;
        return {
            setup: "Getting ready…",
            live: ev.act === 1 ? "**Act 1 · The chase**"
                : ev.act === 2 ? `**Act 2 · ${ev.modifiers.act2 === "trap" ? "🍪 The cookie trap" : "👣 Follow the footprints"}**`
                    : `**Act 3 · The rooftops · ${ev.modifiers.act3 === "sneak" ? "🤫 Sneaking up" : "🔔 The whole house is awake"}**`,
            stunned: "😵 **Stunned!** He dropped something. Hold fire!",
            cornered: "🏠 **Cornered on the roof!** The elves are getting ready…",
            finale: "⚔️ **THE LAST STAND! THROW EVERYTHING!**",
            defeated: "🎄 **Christmas is saved!**",
            paused: "⏸️ **Paused** by the elves",
        }[ev.status];
    }

    public buildBoard(top: GrinchPlayer[] = []): Payload {
        const ev = this.ev;
        const pct = this.pct();
        const now = Date.now();
        const bar = meter(ev.hp / ev.maxHp, 20);

        const prizes = ev.waypoints.map((wp, i) => (i === 2 ? ev.status === "defeated" : wp.reachedAt)
            ? `✅ ~~${PRIZES[i]}~~ recovered!` : `🎁 ${PRIZES[i]} · at ${i === 2 ? "0" : Math.round(wp.hpFraction * 100)}%`).join("\n");

        const distinct = new Set(ev.recentThrowers.map(t => t.userId)).size;
        const needed = this.blizzardThreshold();
        const blizzard = this.blizzardActive(now)
            ? `**BLIZZARD!** Double damage, half cooldowns.\nEnds ${ts(ev.blizzard.endsAt)}`
            : ev.act === 3 && ev.modifiers.act3 === "sneak" ? "🤫 Sneaking: only elf rallies"
                : ev.status === "live" || ev.status === "finale"
                    ? `${meter(Math.min(distinct, needed) / needed, needed)} **${Math.min(distinct, needed)}/${needed}**\nthrowers in ${TUNING.blizzardWindowMin} min`
                    : "Calm";

        const heists = [
            ev.heist ? `**HEIST NOW in <#${ev.heist.channelId}>!** 🛑` : null,
            `Stopped **${ev.stats.heistsFoiled}** · Lost **${ev.stats.heistsFailed}**`,
            ev.stolen.length ? `He's holding **${ev.stolen.length}** stolen thing${ev.stolen.length === 1 ? "" : "s"}` : null,
        ].filter(Boolean).join("\n");

        const hits = ev.recentHits.slice(-5).reverse()
            .map(h => `${h.crit ? "💥" : "❄️"} ${escapeMarkdown(h.name)} **−${h.base}** ${ts(h.at)}`).join("\n") || "No hits yet. Be the first!";
        const medal = ["🥇", "🥈", "🥉", "4.", "5."];
        const leaders = top.slice(0, 5).map((p, i) => `${medal[i]} ${escapeMarkdown(p.name)} · **${p.points.toLocaleString("en-US")}**`).join("\n") || "Nobody yet!";

        const embed = new EmbedBuilder()
            .setColor(ev.status === "defeated" ? 0x1f8b4c : this.blizzardActive(now) ? 0x8fd3ff : 0xc8102e)
            .setTitle(ev.status === "defeated" ? "🎄 The Grinch has been defeated!" : `🦹 The Grinch is ${pct}% grumpy`)
            .setDescription([
                `\`${bar}\``,
                `**${ev.hp.toLocaleString("en-US")}** / ${ev.maxHp.toLocaleString("en-US")} grump left`,
                "",
                this.statusLine(),
                ev.status !== "defeated" ? `Throw in <#${GRINCH.eventChannelId}> with \`/snowball\` or the button below.` : null,
            ].filter(v => v !== null).join("\n"))
            .addFields(
                { name: "🎁 The stolen prizes", value: prizes },
                { name: "🌨️ Blizzard", value: blizzard, inline: true },
                { name: "🛑 Heists", value: heists, inline: true },
                { name: "❄️ Latest hits", value: hits },
                { name: "🏆 Top elves", value: leaders },
            )
            .setFooter({ text: `One throw every ${TUNING.cooldownMin} min · /cheer someone for a guaranteed crit · updates live` });

        const buttons = new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder().setCustomId("grinch:throw").setLabel("Throw a snowball").setEmoji("❄️").setStyle(ButtonStyle.Success).setDisabled(ev.status === "defeated"),
            new ButtonBuilder().setCustomId("grinch:me").setLabel("My stats").setEmoji("📊").setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId("grinch:lb").setLabel("Leaderboard").setEmoji("🏆").setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId("grinch:help").setLabel("How to play").setEmoji("❓").setStyle(ButtonStyle.Secondary),
        );
        return { embeds: [embed], components: [buttons] };
    }

    private topPlayers() {
        return this.players.find({ points: { $gt: 0 } }).sort({ points: -1 }).limit(5).toArray().catch(() => [] as GrinchPlayer[]);
    }

    /** Counts chat under the board so a shared-channel board can be re-posted at the bottom. */
    public noteEventChannelMessage(messageId: string) {
        if (!this.ev || !this.isRunning() || !this.boardSharesEventChannel || messageId === this.ev.boardMessageId) return;
        this.ev.messagesSinceBoard++;
    }

    private async refreshBoard(now: number) {
        const ev = this.ev;
        this.refreshBoardChannelName(now);
        const buried = this.boardSharesEventChannel && ev.messagesSinceBoard >= TUNING.boardRepostAfterMsgs
            && (!ev.boardPostedAt || now - new Date(ev.boardPostedAt).getTime() >= TUNING.boardRepostMinGapMin * MIN);
        if (buried || (!ev.boardMessageId && this.isRunning())) { await this.repostBoard(); return; }
        if (!this.boardDirty || this.boardBusy || now - this.lastBoardEdit < TUNING.boardEditGapSec * 1000 || !ev.boardMessageId) return;
        this.boardDirty = false;
        this.boardBusy = true;
        this.lastBoardEdit = now;
        const id = ev.boardMessageId;
        const board = this.buildBoard(await this.topPlayers());
        // Not awaited: a slow Discord must never hold up the queue, and everyone's throws with it.
        this.boardChannel().then(c => c.messages.edit(id, board)).catch(error => {
            this.boardDirty = true;
            if (error?.code === 10008 && this.ev?.boardMessageId === id) this.ev.boardMessageId = undefined; // deleted: the next tick posts a new one
            else logger.warning("Grinch Hunt: couldn't edit the board.\n", error?.message);
        }).finally(() => { this.boardBusy = false; });
    }

    /** A board post or edit is on its way to Discord. */
    private boardBusy = false;
    private boardPost: Promise<void> = Promise.resolve();

    /** Posts a fresh board without holding up the queue. If it fails, the next tick tries again. */
    private async repostBoard() {
        if (this.boardBusy) return;
        this.boardBusy = true;
        const ev = this.ev;
        const old = ev.boardMessageId;
        const board = this.buildBoard(await this.topPlayers());
        this.boardDirty = false;
        this.boardPost = this.boardChannel().then(async channel => {
            const msg = await channel.send({ ...board, allowedMentions: NO_PINGS });
            if (this.ev !== ev) { channel.messages.delete(msg.id).catch(() => null); return; } // reset in the meantime
            ev.boardMessageId = msg.id;
            ev.boardPostedAt = new Date();
            ev.messagesSinceBoard = 0;
            this.lastBoardEdit = Date.now();
            if (old) channel.messages.delete(old).catch(() => null);
            this.save(true);
        }).catch(error => {
            this.boardDirty = true;
            logger.error("Grinch Hunt: couldn't post the board.\n", error);
        }).finally(() => { this.boardBusy = false; });
    }

    /**
     * The board channel's name and topic show his health at a glance, e.g.
     * "❄️┃grinch-61┃▰▰▰▰▰▰▱▱▱▱". Discord allows 2 channel edits per 10 minutes,
     * so this changes at most every 5.5 minutes, name and topic in one edit.
     */
    private boardNameFancy = true;
    private lastNameEditAt = 0;
    private lastNameApplied = "";

    private boardChannelLook(): { name: string; topic: string } {
        const ev = this.ev;
        const pct = this.pct();
        const blizzard = this.blizzardActive();
        const emoji = { setup: "🎄", live: blizzard ? "🌨️" : "❄️", stunned: "😵", cornered: "🏠", finale: "⚔️", defeated: "🎄", paused: "⏸️" }[ev.status];
        const word = { setup: "grinch-hunt", live: blizzard ? `blizzard-${pct}` : `grinch-${pct}`, stunned: "he-dropped-something", cornered: "cornered-at-1",
            finale: "last-stand", defeated: "christmas-saved", paused: `paused-${pct}` }[ev.status];
        const name = this.boardNameFancy
            ? `${emoji}┃${word}${ev.status === "live" ? `┃${meter(ev.hp / ev.maxHp, 10, "▰", "▱")}` : ""}`
            : `${word}`;
        const topic = ev.status === "defeated"
            ? "🎄 The Grinch has been defeated. Christmas is saved! Thank you, elves. 💚"
            : `🦹 The Grinch is ${pct}% grumpy · ${this.statusLine().replace(/\*\*/g, "")} · Throw snowballs in <#${GRINCH.eventChannelId}> with /snowball`;
        return { name: name.slice(0, 100), topic: topic.slice(0, 1024) };
    }

    private refreshBoardChannelName(now: number, force = false) {
        if (this.boardSharesEventChannel || !this.ev) return;
        const look = this.boardChannelLook();
        const key = `${look.name}|${look.topic}`;
        if (key === this.lastNameApplied) return;
        if (!force && now - this.lastNameEditAt < 5.5 * MIN) return;
        this.lastNameEditAt = now;
        this.lastNameApplied = key;
        this.boardChannel()
            .then(c => c.edit({ name: look.name, topic: look.topic, reason: "Grinch Hunt: live board" }))
            .catch(error => {
                // Some symbols can be refused in channel names: fall back to plain text next time.
                logger.warning("Grinch Hunt: couldn't rename the board channel.\n", error?.message);
                if (this.boardNameFancy) { this.boardNameFancy = false; this.lastNameApplied = ""; this.lastNameEditAt = 0; }
            });
    }

    /** Remembers the board channel's own name and topic so reset can put them back. */
    private async rememberBoardChannel() {
        if (this.boardSharesEventChannel || this.ev.boardChannelOriginal) return;
        const c = await this.boardChannel().catch(() => null);
        if (c) this.ev.boardChannelOriginal = { name: c.name, topic: c.topic ?? null };
    }

    private restoreBoardChannel() {
        const original = this.ev?.boardChannelOriginal;
        if (!original) return;
        this.boardChannel().then(c => c.edit({ name: original.name, topic: original.topic ?? "", reason: "Grinch Hunt: reset" })).catch(() => null);
    }

    public async myStats(userId: string): Promise<string> {
        const p = await this.players.findOne({ userId });
        if (!p) return "You haven't thrown a single snowball yet! Head to the event channel and use `/snowball`. ❄️";
        const rank = await this.players.countDocuments({ points: { $gt: p.points } }) + 1;
        const blizzard = this.blizzardActive();
        const cooldown = (blizzard ? TUNING.cooldownMin / 2 : TUNING.cooldownMin) * MIN;
        const ready = !p.lastThrowAt || Date.now() - new Date(p.lastThrowAt).getTime() >= cooldown;
        return [
            `📊 **Your hunt so far**`,
            `🏆 Rank **#${rank}** · **${p.points.toLocaleString("en-US")}** points`,
            `❄️ ${p.throws} snowballs · 💥 ${p.crits} criticals · 🛑 ${p.heistsFoiled} heists stopped · 👣 ${p.riddlesSolved} riddles`,
            ready ? "✅ Your next snowball is **ready**!" : `🧤 Next snowball ${ts(new Date(p.lastThrowAt).getTime() + cooldown)}`,
            p.cocoa ? "☕ You're holding hot cocoa: your next snowball is a **guaranteed crit**!" : null,
        ].filter(Boolean).join("\n");
    }

    private boardHits: { content: string; hit: Hit }[] = [];
    private boardHitTimer: NodeJS.Timeout | null = null;
    private lastBoardHitPost = 0;

    /**
     * Shows a board-button throw in the event channel. Discord limits how fast a bot can post in one
     * channel, so throws that land close together share a post. Never waits, so the button answers in time.
     */
    public showBoardThrow(content: string, hit: Hit) {
        if (hit.urgent) { // a blizzard start or the Final Blow gets its own post, right away
            this.flushBoardHits();
            this.lastBoardHitPost = performance.now();
            this.post(GRINCH.eventChannelId, content);
            return;
        }
        this.boardHits.push({ content, hit });
        if (this.boardHitTimer) return;
        const wait = this.lastBoardHitPost ? this.lastBoardHitPost + BOARD_HIT_GAP_MS - performance.now() : 0;
        this.boardHitTimer = setTimeout(() => this.flushBoardHits(), Math.max(0, wait));
    }

    private flushBoardHits() {
        if (this.boardHitTimer) clearTimeout(this.boardHitTimer);
        this.boardHitTimer = null;
        const hits = this.boardHits;
        if (!hits.length) return;
        this.boardHits = [];
        this.lastBoardHitPost = performance.now();
        if (hits.length === 1) { this.post(GRINCH.eventChannelId, hits[0].content); return; }
        const names = hits.map(h => `**${escapeMarkdown(h.hit.name)}**`);
        const who = names.length <= 5 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : `**${names.length} elves**`;
        const total = hits.reduce((sum, h) => sum + h.hit.base, 0).toLocaleString("en-US");
        const crits = hits.filter(h => h.hit.crit).length;
        this.post(GRINCH.eventChannelId, `❄️ ${who} hit the Grinch for **${total}**!${crits ? ` 💥 ${crits} critical ${crits === 1 ? "hit" : "hits"}!` : ""} · 🦹 Grinch at **${this.pct()}%**`);
    }

    // ------------------------------------------------------------ snowballs

    public throwSnowball(userId: string, name: string, member: GuildMember | null): Promise<Reply> {
        return this.run(async () => {
            const ev = this.ev;
            if (!this.canPlay(userId, member)) return { content: "The hunt hasn't started yet. Keep an eye on announcements! 🎄", ephemeral: true };
            if (!ev || ev.status === "setup") return { content: "The hunt hasn't started yet. The elves are still building the snowball launchers!", ephemeral: true };
            if (ev.status === "defeated") return { content: "The Grinch is already gone. Christmas is saved! 🎄", ephemeral: true };
            if (ev.status === "paused") return { content: "⏸️ The elves have paused the hunt for a moment.", ephemeral: true };
            if (ev.status === "stunned") {
                const next = ev.vote && !ev.vote.closed ? `🗳️ Vote on how we chase him in <#${ev.vote.channelId}>!` : "Snowballs are back on soon.";
                return { content: `${line("refuseStun")} ${next}`, ephemeral: true };
            }
            if (ev.status === "cornered") return { content: line("refuseCornered"), ephemeral: true };

            const now = Date.now();
            const player = await this.players.findOne({ userId }) ?? emptyPlayer(userId, name);
            const blizzard = this.blizzardActive(now);
            const cooldown = (blizzard ? TUNING.cooldownMin / 2 : TUNING.cooldownMin) * MIN;
            if (player.lastThrowAt && now - new Date(player.lastThrowAt).getTime() < cooldown) {
                return { content: `🧤 Your hands are still frozen! Next throw ${ts(new Date(player.lastThrowAt).getTime() + cooldown)}.`, ephemeral: true, cooling: true };
            }

            const cocoa = player.cocoa;
            const crit = cocoa || Math.random() < TUNING.critChance;
            let base = randInt(TUNING.dmgMin, TUNING.dmgMax) * (crit ? TUNING.critMult : 1) * (blizzard ? 2 : 1);
            if (ev.act === 2 && ev.modifiers.act2 === "trap") base *= 0.8;
            if (ev.act === 3 && ev.modifiers.act3 === "sneak") base *= 1.25;
            base = Math.round(base);

            const wasFinale = ev.status === "finale";
            ev.recentHits.push({ userId, name, base, crit, at: new Date() });
            ev.recentHits = ev.recentHits.slice(-5);
            ev.recentThrowers.push({ userId, at: new Date() });
            ev.lastThrowAt = new Date();
            ev.idleAnnounced = false;
            ev.stats.throws++;
            if (crit) ev.stats.crits++;
            const hitText = crit ? `💥 **CRITICAL!** **${escapeMarkdown(name)}** nailed the Grinch for **${base}**!` : `❄️ **${escapeMarkdown(name)}** hit the Grinch for **${base}**!`;
            // If this throw beats him, defeat() posts it in small updates too, just before his last words.
            this.finalThrow = wasFinale ? `${hitText}\n⚔️ **THAT'S THE FINAL BLOW!** 🎄` : null;
            this.damage(base, userId);
            this.finalThrow = null;
            const finalBlow = wasFinale && (ev.status as GrinchStatus) === "defeated";

            await this.players.updateOne({ userId }, {
                $set: { name, lastThrowAt: new Date(), cocoa: false, participated: true },
                $inc: { points: base, throws: 1, crits: crit ? 1 : 0 },
                $setOnInsert: { heistsFoiled: 0, riddlesSolved: 0, cheered: [], votes: [], riddleRetryAt: {} },
            }, { upsert: true });

            const blizzardStarted = !finalBlow && this.maybeBlizzard();

            const parts = [
                hitText,
                cocoa ? "☕ (hot cocoa power)" : null,
                blizzard ? "🌨️ (blizzard bonus)" : null,
                crit && !finalBlow ? `\n> *${line("crit")}*` : null,
                blizzardStarted ? `\n🌨️ **That's ${this.blizzardThreshold()} elves at once! A BLIZZARD has started!** Double damage and half cooldowns for ${TUNING.blizzardMin} minutes!` : null,
                finalBlow ? "\n⚔️ **THAT'S THE FINAL BLOW!** 🎄" : `· 🦹 Grinch at **${this.pct()}%**`,
            ];
            return { content: parts.filter(Boolean).join(" "), hit: { name, base, crit, urgent: blizzardStarted || finalBlow } };
        });
    }

    private blizzardThreshold() {
        const ev = this.ev;
        return TUNING.blizzardThrowers - (ev?.act === 3 && ev.modifiers.act3 === "wake" ? 2 : 0);
    }

    /** Starts a blizzard if enough different people just threw. */
    private maybeBlizzard(): boolean {
        const ev = this.ev;
        if (ev.status !== "live" && ev.status !== "finale") return false; // this throw may just have stunned him
        if (this.blizzardActive() || (ev.act === 3 && ev.modifiers.act3 === "sneak")) return false;
        if (ev.blizzard.lastAt && Date.now() - new Date(ev.blizzard.lastAt).getTime() < TUNING.blizzardGapMin * MIN) return false;
        if (new Set(ev.recentThrowers.map(t => t.userId)).size < this.blizzardThreshold()) return false;
        this.startBlizzard();
        this.say(line("blizzard"));
        return true;
    }

    private startBlizzard() {
        const ev = this.ev;
        ev.blizzard = { endsAt: new Date(Date.now() + TUNING.blizzardMin * MIN), lastAt: new Date() };
        ev.recentThrowers = [];
        ev.stats.blizzards++;
        this.dirty();
    }

    public rally(elfName: string): Promise<string> {
        return this.run(async () => {
            const ev = this.ev;
            if (!ev || (ev.status !== "live" && ev.status !== "finale")) return "You can only rally while the hunt is live.";
            if (this.blizzardActive()) return "There's already a blizzard going!";
            if (ev.lastRallyAt && Date.now() - new Date(ev.lastRallyAt).getTime() < TUNING.rallyGapMin * MIN) {
                return `The sleigh bells need a rest. Next rally ${ts(new Date(ev.lastRallyAt).getTime() + TUNING.rallyGapMin * MIN)}.`;
            }
            ev.lastRallyAt = new Date();
            this.startBlizzard();
            this.post(GRINCH.eventChannelId, `🔔 **${escapeMarkdown(elfName)} rings the sleigh bells! BLIZZARD!** Double damage and half cooldowns for ${TUNING.blizzardMin} minutes. EVERYONE THROW!`);
            this.say(line("rally", { elf: escapeMarkdown(elfName) }));
            this.save(true);
            return "🔔 Rally started.";
        });
    }

    // ------------------------------------------------------------ heists

    private scheduleHeist() {
        const [lo, hi] = this.ev.act === 3 ? TUNING.heistEveryAct3Min : TUNING.heistEveryMin;
        this.ev.nextHeistAt = new Date(Date.now() + rand(lo, hi) * MIN);
    }

    private plannedHeistDue(now: number) {
        const planned = GRINCH.plannedHeist;
        if (!planned || this.ev.plannedHeistDone === planned.at) return false;
        const late = now - new Date(planned.at).getTime();
        return late >= 0 && late < 60 * MIN;
    }

    private heistPosting = false;

    /** Starts a heist in a busy allowed channel (or the given one). `posted` settles once Discord answers: never await it inside the queue. */
    private async startHeist(forcedChannelId?: string, forceBig?: boolean): Promise<{ channelId: string; posted: Promise<boolean> } | null> {
        const ev = this.ev;
        let channel: TextChannel | null = null;
        if (forcedChannelId) {
            channel = await this.channel(forcedChannelId).catch(() => null);
        } else {
            const now = Date.now();
            const candidates: TextChannel[] = [];
            for (const id of GRINCH.heistChannelIds) {
                const c = await this.channel(id).catch(() => null);
                if (!c?.lastMessageId) continue;
                if (now - SnowflakeUtil.timestampFrom(c.lastMessageId) < TUNING.heistActiveMin * MIN) candidates.push(c);
            }
            channel = candidates[Math.floor(Math.random() * candidates.length)] ?? null;
        }
        if (!channel) { ev.nextHeistAt = new Date(Date.now() + 5 * MIN); this.save(); return null; }

        const big = forceBig ?? Math.random() < TUNING.bigHeistChance;
        const base = (ev.act === 3 ? TUNING.heistNeededAct3 : TUNING.heistNeeded) * (big ? TUNING.bigHeistMult : 1);
        // The cookie trap makes heists 25% easier to stop.
        const needed = Math.max(2, Math.round(base * (ev.act === 2 && ev.modifiers.act2 === "trap" ? 0.75 : 1)));
        const [lo, hi] = big ? TUNING.bigHeistWindowMin : TUNING.heistWindowMin;
        const endsAt = new Date(Date.now() + (lo + Math.random() * (hi - lo)) * MIN);
        const intro = line("heistStart", { channel: `<#${channel.id}>` });
        this.heistPosting = true;
        const posted = channel.send({
            content: this.heistText(intro, 0, needed, endsAt, big),
            components: [new ActionRowBuilder<ButtonBuilder>().addComponents(
                new ButtonBuilder().setCustomId("grinch:heist").setLabel("Stop him!").setEmoji("🛑").setStyle(ButtonStyle.Danger),
            )],
            allowedMentions: NO_PINGS,
        }).catch(error => { logger.error("Grinch Hunt: couldn't post heist.\n", error); return null; }).then(msg => this.run(async () => {
            this.heistPosting = false;
            if (!msg) { ev.nextHeistAt = new Date(Date.now() + 5 * MIN); return false; }
            if (this.ev !== ev || ev.status === "defeated") { channel.messages.delete(msg.id).catch(() => null); return false; }
            ev.heist = { channelId: channel.id, messageId: msg.id, needed, rescuers: [], endsAt, big };
            ev["heistIntro"] = intro;
            ev.nextHeistAt = undefined;
            this.save(true);
            // He grabs it as he arrives; stopping him gets it back early.
            if (TUNING.cosmeticTheft) this.steal(channel.id);
            return true;
        }));
        return { channelId: channel.id, posted };
    }

    private heistText(intro: string, have: number, needed: number, endsAt: Date, big?: boolean) {
        return big
            ? `🚨🦹 **Grinch Bilby:** ${intro}\n🚨 **BIG HEIST!** He's going for the whole channel! ${needed} different elves must press **Stop him!** Time runs out ${ts(endsAt)}. Call everyone in! Elves so far: **${have} of ${needed}**`
            : `🦹 **Grinch Bilby:** ${intro}\n**HEIST!** ${needed} different elves must press **Stop him!** Time runs out ${ts(endsAt)}. Elves so far: **${have} of ${needed}**`;
    }

    public pressHeist(userId: string, member: GuildMember | null, messageId: string): Promise<Reply & { update?: boolean; done?: boolean }> {
        return this.run(async () => {
            const ev = this.ev;
            const heist = ev?.heist;
            if (!heist || heist.messageId !== messageId) return { content: "Too late, this heist is over!", ephemeral: true };
            if (!this.canPlay(userId, member)) return { content: "The hunt hasn't opened to everyone yet!", ephemeral: true };
            if (ev.status === "paused") return { content: "⏸️ The elves have paused the hunt for a moment.", ephemeral: true };
            if (heist.rescuers.includes(userId)) return { content: "You've already grabbed his tail! Get more elves!", ephemeral: true };
            heist.rescuers.push(userId);
            await this.markParticipant(userId, member?.displayName ?? userId);
            if (heist.rescuers.length >= heist.needed) {
                return { content: this.resolveHeist(true), update: true, done: true };
            }
            this.save();
            return { content: this.heistText(ev["heistIntro"] ?? "", heist.rescuers.length, heist.needed, heist.endsAt, heist.big), update: true };
        });
    }

    /** Resolves the current heist. Returns the final text for its message. */
    private resolveHeist(foiled: boolean, silent = false): string {
        const ev = this.ev;
        const heist = ev.heist;
        ev.heist = undefined;
        delete ev["heistIntro"];
        if (ev.status !== "defeated") this.scheduleHeist();

        let text: string;
        if (silent) {
            text = "🎄 The Grinch has fled. Heist cancelled!";
        } else if (foiled) {
            ev.stats.heistsFoiled++;
            const hit = TUNING.heistHit * ev.maxHp * (ev.act === 2 && ev.modifiers.act2 === "trap" ? 2 : 1) * (heist.big ? TUNING.bigHeistMult : 1);
            const reward = heist.big ? 300 : 150;
            // Not in the finale: only a snowball may land the Final Blow.
            const dealt = ev.status === "live" ? this.damage(Math.round(hit)) : 0;
            for (const id of heist.rescuers) {
                this.players.updateOne({ userId: id }, {
                    $inc: { points: reward, heistsFoiled: 1 },
                    $setOnInsert: { name: id, throws: 0, crits: 0, riddlesSolved: 0, cocoa: false, cheered: [], votes: [], riddleRetryAt: {} },
                }, { upsert: true }).catch(error => logger.error("Grinch Hunt: heist points failed.\n", error));
            }
            this.restoreChannel(heist.channelId);
            const who = heist.rescuers.length > 12 ? `${heist.rescuers.length} elves` : heist.rescuers.map(id => `<@${id}>`).join(" ");
            text = `✅ **${heist.big ? "BIG HEIST" : "HEIST"} FOILED!** ${who} stopped him! (+${reward} each${dealt ? `, −${dealt} grump` : ""})\n🦹 **Grinch Bilby:** ${line("heistFoiled", { n: heist.rescuers.length })}`;
        } else {
            ev.stats.heistsFailed++;
            const healed = ev.status === "live" ? this.heal(TUNING.heistHeal * (heist.big ? 2 : 1)) : 0;
            text = `❌ **He got away with it!** Only ${heist.rescuers.length} of ${heist.needed} elves made it. (+${healed} grump)\n🦹 **Grinch Bilby:** ${line("heistFailed", { channel: `<#${heist.channelId}>` })}`;
        }
        const finish = () => this.channel(heist.channelId).then(c => c.messages.edit(heist.messageId, { content: text, components: [], allowedMentions: NO_PINGS })).catch(() => null);
        finish();
        // Once more, in case an earlier press's counter update lands after this.
        setTimeout(finish, 2500);
        this.dirty();
        this.save(true);
        return text;
    }

    /** A heist takes, as it starts, the word "topic" out of #off-topic (leaving #off), a festive emoji from the channel name, or else its topic. */
    private async steal(channelId: string) {
        const ev = this.ev;
        const channel = await this.channel(channelId).catch(() => null);
        if (!channel) return;
        const emoji = TUNING.festiveEmoji.find(e => channel.name.includes(e));
        const realName = ev.stolen.find(s => s.channelId === channelId && s.kind === "name")?.original ?? channel.name;
        try {
            if (/topic/i.test(realName)) {
                // He already has it: there's nothing else to take here.
                if (!/topic/i.test(channel.name)) return;
                const name = channel.name.replace(/topic/i, "").replace(/^[-_|・\s]+|[-_|・\s]+$/g, "").replace(/--+/g, "-") || "stolen-by-the-grinch";
                ev.stolen.push({ channelId, kind: "name", original: channel.name, at: new Date() });
                await channel.setName(name, "Grinch Hunt: stolen by the Grinch");
                this.say(line("topicStolen"), channelId);
            } else if (emoji) {
                const name = channel.name.replace(emoji, "").replace(/^[-_|・\s]+|[-_|・\s]+$/g, "").replace(/--+/g, "-") || "stolen-by-the-grinch";
                ev.stolen.push({ channelId, kind: "name", original: channel.name, at: new Date() });
                await channel.setName(name, "Grinch Hunt: stolen by the Grinch");
            // Still showing the stolen topic means it's being put back right now: the real one isn't known yet.
            } else if (channel.topic !== STOLEN_TOPIC && !ev.stolen.some(s => s.channelId === channelId && s.kind === "topic")) {
                ev.stolen.push({ channelId, kind: "topic", original: channel.topic ?? null, at: new Date() });
                await channel.setTopic(STOLEN_TOPIC, "Grinch Hunt: stolen by the Grinch");
                this.say(line("topicStolen"), channelId);
            }
            this.save(true);
        } catch (error) {
            logger.warning("Grinch Hunt: couldn't steal from channel (missing Manage Channels?).\n", error);
        }
    }

    /** Puts one channel back exactly as it was: name and topic. */
    private async restoreChannel(channelId: string) {
        const ev = this.ev;
        const entries = ev.stolen.filter(s => s.channelId === channelId);
        if (!entries.length) return;
        ev.stolen = ev.stolen.filter(s => s.channelId !== channelId);
        this.save(true);
        const name = entries.find(s => s.kind === "name")?.original;
        const topic = entries.find(s => s.kind === "topic");
        const channel = await this.channel(channelId).catch(() => null);
        await channel?.edit({ ...(name ? { name } : {}), ...(topic ? { topic: topic.original ?? "" } : {}), reason: "Grinch Hunt: recovered from the Grinch" })
            .catch(error => logger.warning("Grinch Hunt: couldn't restore channel.\n", error));
    }

    /** Nothing stays stolen for long, whether or not anyone stops a heist. Runs while paused too. */
    private restoreExpired(now: number) {
        const expired = this.ev.stolen.filter(s => now - new Date(s.at).getTime() >= TUNING.stolenMaxMin * MIN);
        for (const id of new Set(expired.map(s => s.channelId))) this.restoreChannel(id);
        if (expired.length) this.dirty();
    }

    private restoreAll() {
        for (const id of new Set(this.ev.stolen.map(s => s.channelId))) this.restoreChannel(id);
    }

    // ------------------------------------------------------------ votes

    public castVote(userId: string, member: GuildMember | null, option: string): Promise<Reply> {
        return this.run(async () => {
            const vote = this.ev?.vote;
            if (!vote || vote.closed || !vote.options.includes(option)) return { content: "This vote has closed!", ephemeral: true };
            if (!this.canPlay(userId, member)) return { content: "The hunt hasn't opened to everyone yet!", ephemeral: true };
            if (this.ev.status === "paused") return { content: "⏸️ The elves have paused the hunt for a moment.", ephemeral: true };
            if (vote.ballots[userId]) return { content: "You've already voted, elf!", ephemeral: true };
            vote.ballots[userId] = option;
            await this.players.updateOne({ userId }, {
                $set: { participated: true }, $inc: { points: 25 }, $push: { votes: `${vote.beat}:${option}` },
                $setOnInsert: { name: userId, throws: 0, crits: 0, heistsFoiled: 0, riddlesSolved: 0, cocoa: false, cheered: [], riddleRetryAt: {} },
            }, { upsert: true });
            if (vote.messageId) this.editLive(vote.channelId, vote.messageId, () => this.voteMessage());
            this.save();
            const o = VOTE_OPTIONS[vote.beat].find(x => x.id === option);
            // Private, so a busy vote doesn't flood the updates channel; the vote post shows live counts.
            return { content: `🗳️ You voted **${o.emoji} ${o.label}**! (+25)`, ephemeral: true };
        });
    }

    // ------------------------------------------------------------ riddles

    private postAutoRiddle() {
        const ev = this.ev;
        const unused = RIDDLES.map((_, i) => i).filter(i => !ev.usedRiddles.includes(i));
        ev.autoRiddlesPosted++;
        // Spread the rest over the act's planned time, at least 30 min apart.
        const wpAt = ev.waypoints[1].at ? new Date(ev.waypoints[1].at).getTime() : 0;
        const left = TUNING.autoRiddles - ev.autoRiddlesPosted;
        const gap = left > 0 && wpAt > Date.now() ? Math.max(30 * MIN, (wpAt - Date.now()) / (left + 1)) : 45 * MIN;
        ev.nextRiddleAt = new Date(Date.now() + gap);
        if (!unused.length) return;
        const pick = unused[Math.floor(Math.random() * unused.length)];
        ev.usedRiddles.push(pick);
        this.postRiddle(RIDDLES[pick].question, RIDDLES[pick].answers);
    }

    public postRiddle(question: string, answers: string[]): Promise<number> {
        const ev = this.ev;
        const n = ev.riddles.length + 1;
        const channelId = GRINCH.updatesChannelId || GRINCH.eventChannelId;
        return this.post(channelId, this.riddleMessage(n, question, [])).then(msg => this.run(async () => {
            if (!msg) return 0;
            ev.riddles.push({ n, act: ev.act, question, answers, channelId, messageId: msg.id, solvers: [], postedAt: new Date() });
            this.save(true);
            return n;
        }));
    }

    /** The post itself names the first solvers, so solves don't each need a message of their own. */
    private riddleMessage(n: number, question: string, solvers: string[]): Payload {
        const first = solvers.slice(0, TUNING.riddleFirstN).map(id => `<@${id}>`).join(" ");
        return {
            allowedMentions: NO_PINGS,
            content: `👣 **Grinch Bilby:** ${line("riddle")}\n📜 **Note #${n}:** *${question}*\n${solvers.length} ${solvers.length === 1 ? "elf has" : "elves have"} followed these footprints so far. The first ${TUNING.riddleFirstN} hit him hard!${first ? `\n💥 **First to find him:** ${first}` : ""}`,
            components: [new ActionRowBuilder<ButtonBuilder>().addComponents(
                new ButtonBuilder().setCustomId(`grinch:riddle:${n}`).setLabel("Answer").setEmoji("👣").setStyle(ButtonStyle.Primary),
            )],
        };
    }

    /** Can this user open the answer box for riddle n? Returns a refusal, or null if yes. */
    public async riddleRefusal(userId: string, member: GuildMember | null, n: number): Promise<string | null> {
        const ev = this.ev;
        const riddle = ev?.riddles.find(r => r.n === n);
        if (!riddle || ev.status !== "live" || ev.act !== riddle.act) return "These footprints have melted away!";
        if (!this.canPlay(userId, member)) return "The hunt hasn't opened to everyone yet!";
        if (riddle.solvers.includes(userId)) return "You've already followed these footprints!";
        const player = await this.players.findOne({ userId });
        const retry = player?.riddleRetryAt?.[String(n)];
        if (retry && new Date(retry).getTime() > Date.now()) return `Brr, think it over! Try again ${ts(retry)}.`;
        return null;
    }

    public answerRiddle(userId: string, name: string, member: GuildMember | null, n: number, answer: string): Promise<Reply> {
        return this.run(async () => {
            const refusal = await this.riddleRefusal(userId, member, n);
            if (refusal) return { content: refusal, ephemeral: true };
            const ev = this.ev;
            const riddle = ev.riddles.find(r => r.n === n);
            if (!isCorrect(answer, riddle.answers)) {
                await this.players.updateOne({ userId }, {
                    $set: { name, participated: true, [`riddleRetryAt.${n}`]: new Date(Date.now() + TUNING.riddleRetrySec * 1000) },
                    $setOnInsert: { points: 0, throws: 0, crits: 0, heistsFoiled: 0, riddlesSolved: 0, cocoa: false, cheered: [], votes: [] },
                }, { upsert: true });
                return { content: `Not quite… those footprints go somewhere else. Try again in ${TUNING.riddleRetrySec} seconds.`, ephemeral: true };
            }
            riddle.solvers.push(userId);
            ev.stats.riddlesSolved++;
            const early = riddle.solvers.length <= TUNING.riddleFirstN;
            const dealt = early ? this.damage(Math.round(TUNING.riddleHit * ev.maxHp), userId) : 0;
            const points = early ? 200 : 50;
            await this.players.updateOne({ userId }, {
                $set: { name, participated: true }, $inc: { points, riddlesSolved: 1 },
                $setOnInsert: { throws: 0, crits: 0, heistsFoiled: 0, cocoa: false, cheered: [], votes: [], riddleRetryAt: {} },
            }, { upsert: true });
            this.editLive(riddle.channelId, riddle.messageId, () => this.riddleMessage(n, riddle.question, riddle.solvers));
            this.save();
            // Always private: the riddle post names the first solvers.
            return { content: `👣 You got it! You followed the footprints on note #${n}.${early ? ` Ambush! **−${dealt}** grump` : ""} (+${points})`, ephemeral: true };
        });
    }

    // ------------------------------------------------------------ cheer

    public cheer(giverId: string, giverName: string, member: GuildMember | null, target: GuildMember): Promise<Reply> {
        return this.run(async () => {
            const ev = this.ev;
            if (!this.canPlay(giverId, member)) return { content: "The hunt hasn't started yet. Keep an eye on announcements! 🎄", ephemeral: true };
            if (!ev || !RUNNING.includes(ev.status)) return { content: "There's no hunt on right now!", ephemeral: true };
            if (target.user.bot) return { content: "Bots don't drink cocoa. Especially not that one. 👀", ephemeral: true };
            if (target.id === giverId) return { content: "Cheer is for sharing! Pick someone else. 💚", ephemeral: true };
            const day = new Date().toISOString().slice(0, 10);
            const giver = await this.players.findOne({ userId: giverId }) ?? emptyPlayer(giverId, giverName);
            if (giver.cheerDay === day) return { content: "You've already shared your cocoa today! You get another mug tomorrow (UTC).", ephemeral: true };
            if (giver.cheered.includes(target.id)) return { content: `You've already given ${escapeMarkdown(target.displayName)} cocoa this Christmas. Spread it around! 💚`, ephemeral: true };
            const recipient = await this.players.findOne({ userId: target.id });
            if (recipient?.cocoa) return { content: `${escapeMarkdown(target.displayName)} is already holding a mug!`, ephemeral: true };

            await this.players.updateOne({ userId: target.id }, {
                $set: { cocoa: true, name: target.displayName },
                $setOnInsert: { points: 0, throws: 0, crits: 0, heistsFoiled: 0, riddlesSolved: 0, cheered: [], votes: [], riddleRetryAt: {} },
            }, { upsert: true });
            await this.players.updateOne({ userId: giverId }, {
                $set: { cheerDay: day, name: giverName, participated: true }, $inc: { points: 25 }, $push: { cheered: target.id },
                $setOnInsert: { throws: 0, crits: 0, heistsFoiled: 0, riddlesSolved: 0, cocoa: false, votes: [], riddleRetryAt: {} },
            }, { upsert: true });
            ev.stats.cheers++;
            this.save();
            return { content: `☕ <@${giverId}> gave <@${target.id}> a mug of hot cocoa! Their next snowball is a **guaranteed critical hit**. (+25)\n> *Grinch Bilby: ${line("cheer", { user: escapeMarkdown(giverName), target: escapeMarkdown(target.displayName) })}*` };
        });
    }

    // ------------------------------------------------------------ boards & results

    public async leaderboard(): Promise<string> {
        const top = await this.players.find({ points: { $gt: 0 } }).sort({ points: -1 }).limit(10).toArray();
        if (!top.length) return "🏆 No one's on the board yet. Throw a snowball!";
        const medal = ["🥇", "🥈", "🥉"];
        return "🏆 **Top elves**\n" + top.map((p, i) => `${medal[i] ?? `${i + 1}.`} <@${p.userId}> · **${p.points.toLocaleString("en-US")}**`).join("\n");
    }

    public help(): string {
        return [
            "❄️ **How to save Christmas**",
            `• **Throw snowballs** with \`/snowball\` or the button: ${TUNING.dmgMin} to ${TUNING.dmgMax} damage, and 1 in ${Math.round(1 / TUNING.critChance)} is a critical hit for triple. One throw every ${TUNING.cooldownMin} minutes.`,
            `• **Blizzards:** when ${TUNING.blizzardThrowers} different elves throw within ${TUNING.blizzardWindowMin} minutes, a blizzard gives double damage and half cooldowns for ${TUNING.blizzardMin} minutes. Call your friends in!`,
            `• **Heists:** the Grinch raids busy channels and steals something as soon as he arrives. ${TUNING.heistNeeded} different elves must press **Stop him!** within a few minutes to get it straight back, or he keeps it for a while and heals. Watch out for **BIG heists**: they last up to ${TUNING.bigHeistWindowMin[1]} minutes and need a crowd, but they're worth double!`,
            "• **Cheer:** `/cheer @someone` gives them hot cocoa, so their next snowball is a guaranteed critical hit. One mug a day.",
            "• **Votes:** when he drops a prize, the elves vote on how to chase him, and that changes the rules.",
            "• If the server goes quiet, he gets comfy and heals. Keep the pressure on!",
            `• The live board is in <#${GRINCH.boardChannelId}>. Its buttons work too, including **My stats**.`,
            "Points: your damage, +150 per heist stopped, +200 per riddle, +25 per vote and per cheer sent. Everyone who joins in gets the **Christmas 2026** role, and the top elves get something extra!",
        ].join("\n");
    }

    /** Looks members up 100 at a time, retrying failures. Anyone in `unchecked` couldn't be looked up, which isn't the same as having left. */
    private async fetchMembers(ids: string[]) {
        const guild = await this.client.guilds.fetch(THH_SERVER_ID);
        const members = new Map<string, GuildMember>();
        const unchecked: string[] = [];
        for (let i = 0; i < ids.length; i += 100) {
            const chunk = ids.slice(i, i + 100);
            let found: { forEach(fn: (m: GuildMember, id: string) => void): void } | null = null;
            for (let attempt = 0; attempt < 3 && !found; attempt++) {
                found = await guild.members.fetch({ user: chunk, time: 20_000 })
                    .catch(error => { logger.warning("Grinch Hunt: member lookup failed.\n", error?.message); return null; });
            }
            if (found) found.forEach((m, id) => members.set(id, m));
            else unchecked.push(...chunk);
        }
        return { members, unchecked };
    }

    public async results(): Promise<{ staff: string; public: string }> {
        const ev = this.ev;
        const all = await this.players.find({}).toArray();
        const { members, unchecked } = await this.fetchMembers(all.map(p => p.userId));
        const eligible = all.filter(p => {
            const m = members.get(p.userId);
            return m && !m.user.bot && m.joinedAt && m.joinedAt < GRINCH.takeoverAt;
        });
        const top10 = [...eligible].sort((a, b) => b.points - a.points).slice(0, 10).filter(p => p.points > 0);
        const hero = [...eligible].filter(p => p.heistsFoiled > 0).sort((a, b) => b.heistsFoiled - a.heistsFoiled || b.points - a.points)[0];
        const s = ev?.stats;
        const fmt = (p: GrinchPlayer) => `<@${p.userId}> (${p.points.toLocaleString("en-US")})`;

        const publicText = [
            "🎄 **The Grinch Hunt: results**",
            s ? `❄️ ${s.throws.toLocaleString("en-US")} snowballs · 💥 ${s.crits} criticals · 🌨️ ${s.blizzards} blizzards · 🛑 ${s.heistsFoiled} heists stopped (${s.heistsFailed} lost) · 👣 ${s.riddlesSolved} riddles solved · ☕ ${s.cheers} mugs of cocoa · 🧝 ${all.filter(p => p.participated).length} elves` : null,
            ev?.finalBlowBy ? `⚔️ **Final Blow:** <@${ev.finalBlowBy}>` : null,
            hero ? `🛑 **Heist Hero:** <@${hero.userId}> with ${hero.heistsFoiled} heists stopped` : null,
            top10.length ? `🏆 **Christmas Saviours (top 10):**\n${top10.map((p, i) => `${i + 1}. ${fmt(p)}`).join("\n")}` : null,
        ].filter(Boolean).join("\n");

        const staffText = [
            unchecked.length ? `⚠️ **Discord didn't answer for ${unchecked.length} of ${all.length} players, so these winners may be wrong. Run this again before giving awards.**` : null,
            "**Award winners** (only members who joined before the takeover count). Give the roles by hand:",
            `Top 10: ${top10.map(p => `${p.name} \`${p.userId}\``).join(", ") || "none"}`,
            `Final Blow: ${ev?.finalBlowBy ? `\`${ev.finalBlowBy}\`` : "none yet"}`,
            `Heist Hero: ${hero ? `${hero.name} \`${hero.userId}\`` : "none"}`,
        ].filter(Boolean).join("\n");
        return { staff: staffText, public: publicText };
    }

    private markParticipant(userId: string, name: string) {
        return this.players.updateOne({ userId }, {
            $set: { participated: true },
            $setOnInsert: { name, points: 0, throws: 0, crits: 0, heistsFoiled: 0, riddlesSolved: 0, cocoa: false, cheered: [], votes: [], riddleRetryAt: {} },
        }, { upsert: true }).catch(error => logger.error("Grinch Hunt: couldn't record a participant.\n", error));
    }

    /**
     * Everyone who did anything: threw, pressed a heist button, voted, answered a riddle
     * or gave cocoa. Getting cocoa from someone else doesn't count on its own.
     */
    public participants() {
        return this.players.find({ participated: true }).sort({ points: -1 }).toArray();
    }

    /** Gives the participant role to every participant still in the server. Skips bots. */
    public async giveParticipantRole(onProgress?: (done: number, total: number) => void) {
        if (this.roleProgress) throw new Error(`Already giving out the role: ${this.roleProgress}. Check again in a bit.`);
        this.roleProgress = "just started";
        try {
            return await this.handOutRole(onProgress);
        } finally {
            this.roleProgress = null;
        }
    }

    private roleProgress: string | null = null;

    private async handOutRole(onProgress?: (done: number, total: number) => void) {
        const roleId = GRINCH.participantRoleId;
        if (!roleId) throw new Error("No grinch.participantRoleId in the config.");
        const list = await this.participants();
        const result = { total: list.length, given: 0, already: 0, left: 0, unchecked: 0, failed: [] as string[] };
        for (let i = 0; i < list.length; i += 100) {
            const chunk = list.slice(i, i + 100);
            const { members, unchecked } = await this.fetchMembers(chunk.map(p => p.userId));
            result.unchecked += unchecked.length;
            for (const p of chunk) {
                if (unchecked.includes(p.userId)) continue;
                const m = members.get(p.userId);
                if (!m || m.user.bot) { result.left++; continue; }
                if (m.roles.cache.has(roleId)) { result.already++; continue; }
                await m.roles.add(roleId, "Grinch Hunt participant")
                    .then(() => { result.given++; })
                    .catch(() => { result.failed.push(p.userId); });
            }
            this.roleProgress = `${Math.min(i + 100, list.length)} of ${list.length} checked`;
            onProgress?.(Math.min(i + 100, list.length), list.length);
        }
        logger.command("Grinch Hunt: participant role hand-out finished.", JSON.stringify(result));
        return result;
    }

    /** Read-only: does Bilby have every permission the hunt needs? */
    public async checkPermissions(): Promise<string> {
        const F = PermissionFlagsBits;
        const guild = await this.client.guilds.fetch(THH_SERVER_ID);
        const me = await guild.members.fetchMe();
        const name = (flag: bigint) => Object.entries(F).find(([, v]) => v === flag)?.[0] ?? String(flag);
        const basic = [F.ViewChannel, F.SendMessages, F.EmbedLinks, F.ReadMessageHistory];
        const wanted: [string, string, bigint[], string][] = [
            ["Event", GRINCH.eventChannelId, basic, ""],
            ["Board", GRINCH.boardChannelId, [...basic, F.ManageChannels], "Manage Channels: live name and topic"],
            ["Updates", GRINCH.updatesChannelId, basic, ""],
            ...GRINCH.heistChannelIds.map((id): [string, string, bigint[], string] =>
                ["Raid", id, [F.ViewChannel, F.SendMessages, F.ReadMessageHistory, F.ManageChannels], "Manage Channels: stealing emoji and topics"]),
        ];
        const lines: string[] = [];
        let ok = true;
        for (const [label, id, flags, why] of wanted) {
            const channel = await guild.channels.fetch(id).catch(() => null);
            if (!channel) { ok = false; lines.push(`❌ ${label} \`${id}\`: Bilby can't find this channel`); continue; }
            const perms = me.permissionsIn(channel);
            const missing = flags.filter(f => !perms.has(f));
            if (missing.length) ok = false;
            let extra = "";
            if (label === "Board" && channel.permissionsFor(guild.roles.everyone)?.has(F.SendMessages)) extra = " · ⚠️ members can still send messages here";
            lines.push(`${missing.length ? "❌" : "✅"} ${label} <#${id}>${missing.length ? `: missing ${missing.map(name).join(", ")}${why && missing.includes(F.ManageChannels) ? ` (${why})` : ""}` : ""}${extra}`);
        }
        if (GRINCH.participantRoleId) {
            const role = await guild.roles.fetch(GRINCH.participantRoleId).catch(() => null);
            const canManage = me.permissions.has(F.ManageRoles);
            const above = role && me.roles.highest.comparePositionTo(role) > 0;
            if (!role || !canManage || !above) ok = false;
            lines.push(!role ? `❌ Participant role \`${GRINCH.participantRoleId}\` not found`
                : `${canManage && above ? "✅" : "❌"} Participant role ${role.name}${!canManage ? ": missing Manage Roles" : ""}${!above ? ": Bilby's role must be above it" : ""}`);
        }
        return `${ok ? "✅ **Bilby has everything he needs.**" : "⚠️ **Some permissions are missing.**"}\n${lines.join("\n")}`;
    }

    // ------------------------------------------------------------ live settings

    /** The private staff panel. The nonce makes Discord forget the last pick, so the same setting can be opened again. */
    public settingsPanel(notice = "") {
        const nonce = Date.now().toString(36);
        const row = (s: typeof SETTINGS[number]) => `${isChanged(s) ? "✏️" : "▫️"} ${s.label}: **${show(s, current(s))}**${isChanged(s) ? ` (default ${showDefault(s)})` : ""}`;
        return {
            content: notice,
            embeds: [new EmbedBuilder()
                .setTitle("⚙️ Grinch Hunt settings")
                .setColor(0x3a7d44)
                .setDescription(`${SETTINGS.map(row).join("\n")}\n\n🦹 **Raid channels:** ${GRINCH.heistChannelIds.map(id => `<#${id}>`).join(" ")}`)
                .setFooter({ text: "Changes work straight away and survive restarts. Anything already running keeps its old length." })],
            components: [
                new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(new StringSelectMenuBuilder()
                    .setCustomId(`grinch:set-pick:${nonce}`).setPlaceholder("Pick a setting to change")
                    .addOptions(SETTINGS.map(s => ({ label: s.label, value: s.key, description: `Now ${show(s, current(s))}` })))),
                new ActionRowBuilder<ChannelSelectMenuBuilder>().addComponents(new ChannelSelectMenuBuilder()
                    .setCustomId(`grinch:set-channels:${nonce}`).setPlaceholder("Pick the raid channels")
                    .setChannelTypes(ChannelType.GuildText).setMinValues(1).setMaxValues(10).setDefaultChannels(GRINCH.heistChannelIds.slice(0, 10))),
                new ActionRowBuilder<ButtonBuilder>().addComponents(
                    new ButtonBuilder().setCustomId("grinch:set-refresh").setLabel("Refresh").setEmoji("🔄").setStyle(ButtonStyle.Secondary)),
            ],
        };
    }

    public changeSetting(key: string, input: string, by: string): Promise<string> {
        return this.run(async () => {
            const s = SETTINGS.find(s => s.key === key);
            if (!s) return "❌ I don't know that setting.";
            const value = parse(s, input);
            if (typeof value === "string") return `❌ ${value} Nothing changed.`;
            const before = show(s, current(s));
            const ev = this.ensureEvent();
            ev.settings = { ...ev.settings, [key]: value };
            applySettings(ev.settings);
            // The next heist was already timed with the old gap.
            const gap = ev.act === 3 ? "heistEveryAct3Min" : "heistEveryMin";
            const retimed = key === gap && ev.status === "live" && !ev.heist && !this.heistPosting;
            if (retimed) this.scheduleHeist();
            this.dirty(); this.save(true);
            logger.command(`Grinch Hunt: ${by} changed ${key} from ${before} to ${show(s, value)}.`);
            return `✅ **${s.label}**: ${before} → **${show(s, value)}**${retimed ? ". The next heist was re-timed." : ""}`;
        });
    }

    public async changeRaidChannels(ids: string[], by: string): Promise<string> {
        const guild = await this.client.guilds.fetch(THH_SERVER_ID);
        const me = await guild.members.fetchMe();
        const F = PermissionFlagsBits;
        const noTheft: string[] = [];
        for (const id of ids) {
            if (id === GRINCH.boardChannelId && !this.boardSharesEventChannel) return `❌ Nobody can talk in <#${id}>, so he can't raid it. Nothing changed.`;
            const channel = await guild.channels.fetch(id).catch(() => null);
            const perms = channel && me.permissionsIn(channel);
            if (!perms?.has([F.ViewChannel, F.SendMessages, F.ReadMessageHistory])) return `❌ Bilby can't see or post in <#${id}>. Nothing changed.`;
            if (!perms.has(F.ManageChannels)) noTheft.push(id);
        }
        return await this.run(async () => {
            const ev = this.ensureEvent();
            ev.settings = { ...ev.settings, heistChannels: ids };
            applySettings(ev.settings);
            this.save(true);
            logger.command(`Grinch Hunt: ${by} set the raid channels to ${ids.join(", ")}.`);
            return `✅ He now raids ${ids.map(id => `<#${id}>`).join(" ")}.${noTheft.length ? ` ⚠️ Bilby can't edit ${noTheft.map(id => `<#${id}>`).join(" ")}, so he won't steal anything there.` : ""}`;
        });
    }

    public status(): string {
        const ev = this.ev;
        if (!ev) return "No hunt set up yet.";
        const wp = ev.waypoints.map((w, i) => `${["66%", "33%", "1%"][i]}: ${w.at ? ts(w.at, "f") : "not set"}${w.reachedAt ? " ✅" : ""}`).join(" · ");
        return [
            `**Status:** ${ev.status}${ev.testMode ? " (rehearsal, staff only)" : ""} · act ${ev.act} · ${ev.hp}/${ev.maxHp} hp · pacing ×${ev.pacing}`,
            `**Waypoints:** ${wp}`,
            `**Modifiers:** act 2 ${ev.modifiers.act2 ?? "—"} · act 3 ${ev.modifiers.act3 ?? "—"}`,
            `**Next heist:** ${ev.heist ? `live in <#${ev.heist.channelId}>` : ev.nextHeistAt ? ts(ev.nextHeistAt) : "—"} · **stolen:** ${ev.stolen.length}`,
            ev.stun ? `**Stunned until:** ${ts(ev.stun.until)} (vote ${ev.vote?.closed ? "closed" : `closes ${ts(ev.vote?.endsAt)}`})` : null,
            `**Stats:** ${JSON.stringify(ev.stats)}`,
        ].filter(Boolean).join("\n");
    }

    // ------------------------------------------------------------ staff controls

    private ensureEvent(): GrinchEvent {
        if (!this.ev) this.ev = newEvent();
        return this.ev;
    }

    public start(test: boolean): Promise<string> {
        return this.run(async () => {
            const ev = this.ensureEvent();
            if (RUNNING.includes(ev.status)) {
                return ev.testMode && !test
                    ? "A rehearsal is running. Run `/grinchstaff reset` first, then start for real."
                    : "The hunt is already running.";
            }
            if (ev.status === "defeated") return "This hunt is over. `/grinchstaff reset` to start again.";
            const now = new Date();
            Object.assign(ev, { status: "live", testMode: test, startedAt: now, actStartedAt: now, lastThrowAt: now });
            this.scheduleHeist();
            // The opening goes in both channels, with the same line.
            const opening = line("huntStart");
            this.say(opening);
            if (GRINCH.updatesChannelId && GRINCH.updatesChannelId !== GRINCH.eventChannelId) this.announce(opening);
            await this.rememberBoardChannel();
            await this.repostBoard();
            this.refreshBoardChannelName(Date.now(), true);
            this.save(true);
            return test
                ? "🧪 Rehearsal started. Only staff can play. `/grinchstaff reset` wipes it when you're done."
                : "🎄 The Grinch Hunt is live for everyone!";
        }).then(async result => {
            await Promise.race([this.boardPost, new Promise(r => setTimeout(r, 5000))]);
            return this.isRunning() && !this.ev.boardMessageId ? `${result}\n⚠️ The board hasn't posted yet. Bilby keeps trying.` : result;
        });
    }

    public pause(): Promise<string> {
        return this.run(async () => {
            const ev = this.ev;
            if (!ev || !RUNNING.includes(ev.status) || ev.status === "paused") return "Nothing to pause.";
            ev.pausedFrom = ev.status;
            ev.status = "paused";
            ev.pausedAt = new Date();
            this.dirty(); this.save(true);
            return "⏸️ Paused. Throws, heists, healing and timers are frozen.";
        });
    }

    public resume(): Promise<string> {
        return this.run(async () => {
            const ev = this.ev;
            if (ev?.status !== "paused") return "The hunt isn't paused.";
            ev.status = ev.pausedFrom ?? "live";
            ev.pausedFrom = undefined;
            ev.lastThrowAt = new Date();
            this.unfreezeTimers();
            if (ev.nextHeistAt && new Date(ev.nextHeistAt).getTime() < Date.now()) this.scheduleHeist();
            this.dirty(); this.save(true);
            return "▶️ Resumed.";
        });
    }

    /** Pushes everything that was still running when the hunt was paused back by the length of the pause. */
    private unfreezeTimers() {
        const ev = this.ev;
        if (!ev.pausedAt) return;
        const from = new Date(ev.pausedAt).getTime();
        const length = Date.now() - from;
        ev.pausedAt = undefined;
        const later = (d: Date | undefined) => d && new Date(d).getTime() > from ? new Date(new Date(d).getTime() + length) : d;
        ev.nextHeistAt = later(ev.nextHeistAt);
        ev.nextRiddleAt = later(ev.nextRiddleAt);
        ev.blizzard.endsAt = later(ev.blizzard.endsAt);
        if (ev.stun) ev.stun.until = later(ev.stun.until);
        if (ev.status === "finale") ev.finaleAt = new Date(new Date(ev.finaleAt).getTime() + length);
        if (ev.vote && !ev.vote.closed) {
            ev.vote.endsAt = later(ev.vote.endsAt);
            if (ev.vote.messageId) this.editLive(ev.vote.channelId, ev.vote.messageId, () => this.voteMessage(), true);
        }
        if (ev.heist) {
            const heist = ev.heist;
            heist.endsAt = later(heist.endsAt);
            const content = this.heistText(ev["heistIntro"] ?? "", heist.rescuers.length, heist.needed, heist.endsAt, heist.big);
            this.channel(heist.channelId).then(c => c.messages.edit(heist.messageId, { content, allowedMentions: NO_PINGS })).catch(() => null);
        }
    }

    public continueStun(): Promise<string> {
        return this.run(async () => {
            const ev = this.ev;
            if (ev?.status !== "stunned") return "He isn't stunned right now.";
            if (!ev.vote?.closed) {
                ev.stun.until = new Date(ev.vote.endsAt);
                this.save(true);
                return `The vote is still open. The hunt carries on as soon as it closes, ${ts(ev.vote.endsAt)}.`;
            }
            this.endStun();
            return "❄️ The chase is back on.";
        });
    }

    public setWaypoints(times: (Date | null)[]): Promise<string> {
        return this.run(async () => {
            const ev = this.ensureEvent();
            times.forEach((t, i) => { if (t) ev.waypoints[i].at = t; });
            this.save(true);
            return this.status();
        });
    }

    public adjustHp(action: "set" | "damage" | "heal", amount: number): Promise<string> {
        return this.run(async () => {
            const ev = this.ev;
            if (!ev || !RUNNING.includes(ev.status)) return "The hunt isn't running.";
            const target = action === "set" ? amount : action === "damage" ? ev.hp - amount : ev.hp + amount;
            const floor = ev.status === "finale" ? 0 : this.floorHp(); // by hand, staff may end the last stand early
            ev.hp = Math.round(clamp(target, floor, this.ceilingHp()));
            if (ev.hp <= floor) this.reachedFloor();
            this.dirty(); this.save(true);
            return `Health is now ${ev.hp}/${ev.maxHp} (status: ${ev.status}).`;
        });
    }

    public forceHeist(channelId?: string, big?: boolean): Promise<string> {
        return this.run(async () => {
            const ev = this.ev;
            if (ev?.status !== "live") return "Heists only happen while the hunt is live.";
            if (ev.heist || this.heistPosting) return "There's already a heist going.";
            return await this.startHeist(channelId, big ?? undefined) ?? "No allowed channel has had a message in the last 10 minutes. Try picking one.";
        }).then(async r => {
            if (typeof r === "string") return r;
            return await r.posted ? `🦹 Heist started in <#${r.channelId}>.` : `Couldn't post the heist in <#${r.channelId}>.`;
        });
    }

    public staffRiddle(question: string, answers: string[]): Promise<string> {
        return this.run(async () => {
            if (this.ev?.status !== "live") return "Riddles only work while the hunt is live.";
            return "posting";
        }).then(async result => {
            if (result !== "posting") return result;
            const n = await this.postRiddle(question, answers);
            return n ? `📜 Posted riddle #${n}.` : "Couldn't post the riddle.";
        });
    }

    public finale(): Promise<string> {
        return this.run(async () => {
            const ev = this.ev;
            if (ev?.status !== "cornered") return "The finale can only start once he's cornered at 1%.";
            ev.status = "finale";
            ev.finaleAt = new Date();
            ev.lastThrowAt = new Date();
            const lastStand = `${line("finale")}\n⚔️ **THE LAST STAND!** He's out of places to run. **EVERY ELF, THROW EVERYTHING YOU'VE GOT** in <#${GRINCH.eventChannelId}>! Whoever lands the final hit gets the **Final Blow**!`;
            this.announce(lastStand);
            this.noticeInEvent(`**Grinch Bilby:** ${lastStand}`);
            this.dirty(); this.save(true);
            return "⚔️ Finale started.";
        });
    }

    public forceDefeat(): Promise<string> {
        return this.run(async () => {
            const ev = this.ev;
            if (!ev || !RUNNING.includes(ev.status)) return "The hunt isn't running.";
            this.defeat();
            return "🎄 He's defeated.";
        });
    }

    public reset(): Promise<string> {
        return this.run(async () => {
            const ev = this.ev;
            if (ev && RUNNING.includes(ev.status) && !ev.testMode) return "The real hunt is running. Reset only works on a rehearsal, or before or after the event.";
            if (ev) {
                this.restoreAll();
                if (ev.boardMessageId) this.boardChannel().then(c => c.messages.delete(ev.boardMessageId)).catch(() => null);
                this.restoreBoardChannel();
                this.lastNameApplied = "";
                if (ev.heist) this.channel(ev.heist.channelId).then(c => c.messages.edit(ev.heist.messageId, { content: "🧪 Rehearsal over.", components: [] })).catch(() => null);
            }
            const waypoints = ev?.waypoints.map(w => ({ hpFraction: w.hpFraction, at: w.at }));
            const removed = await this.players.deleteMany({});
            if (this.saveTimer) clearTimeout(this.saveTimer);
            this.ev = { ...newEvent(), ...(waypoints ? { waypoints } : {}), ...(ev?.settings ? { settings: ev.settings } : {}) };
            await this.events.replaceOne({ _id: "event" }, this.ev, { upsert: true });
            return `🧹 Reset. Cleared ${removed.deletedCount} players. Waypoint times and settings were kept.`;
        });
    }
}

/** Christmas cards wait while a real hunt is still going (the Grinch stole them too). */
