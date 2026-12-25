import { Snowflake } from "discord.js";

export type GrinchStatus = "setup" | "live" | "stunned" | "cornered" | "finale" | "defeated" | "paused";
export type GrinchBeat = "66" | "33";

export interface GrinchWaypoint {
    /** Fraction of max health this waypoint sits at: 0.66, 0.33 or 0.01. */
    hpFraction: number;
    /** When pacing should aim to reach it. Unset: no pacing towards it. */
    at?: Date;
    reachedAt?: Date;
}

export interface GrinchHeist {
    channelId: Snowflake;
    messageId: Snowflake;
    needed: number;
    rescuers: Snowflake[];
    endsAt: Date;
    /** A big heist: longer, needs more elves, worth more. */
    big?: boolean;
}

export interface GrinchRiddle {
    n: number;
    act: number;
    question: string;
    answers: string[];
    channelId: Snowflake;
    messageId: Snowflake;
    solvers: Snowflake[];
    postedAt: Date;
}

export interface GrinchStolen {
    channelId: Snowflake;
    kind: "name" | "topic";
    original: string | null;
    at: Date;
}

export default interface GrinchEvent {
    _id: "event";
    status: GrinchStatus;
    pausedFrom?: GrinchStatus;
    pausedAt?: Date;
    /** Rehearsal: everything runs, but only staff can play. */
    testMode: boolean;
    maxHp: number;
    hp: number;
    act: 1 | 2 | 3;
    waypoints: GrinchWaypoint[];
    /** Changes made with /grinchstaff settings, as staff typed them. Anything missing uses its default. */
    settings?: Record<string, number | [number, number] | string[]>;
    pacing: number;
    boardMessageId?: Snowflake;
    /** The board channel's own name and topic, put back on reset. */
    boardChannelOriginal?: { name: string; topic: string | null };
    boardPostedAt?: Date;
    messagesSinceBoard: number;
    /** Damage before pacing, last 60 minutes: drives pacing. */
    recentDamage: { base: number; at: Date }[];
    /** Last few snowball hits, for the board feed. */
    recentHits: { userId: Snowflake; name: string; base: number; crit: boolean; at: Date }[];
    /** Throwers inside the blizzard window. */
    recentThrowers: { userId: Snowflake; at: Date }[];
    blizzard: { endsAt?: Date; lastAt?: Date };
    lastRallyAt?: Date;
    stun?: { beat: GrinchBeat; until: Date };
    vote?: { beat: GrinchBeat; options: string[]; ballots: Record<Snowflake, string>; endsAt: Date; channelId: Snowflake; messageId: Snowflake; closed: boolean };
    modifiers: { act2?: "footprints" | "trap"; act3?: "wake" | "sneak" };
    heist?: GrinchHeist;
    nextHeistAt?: Date;
    /** The `at` of the planned heist (config) that already ran. */
    plannedHeistDone?: string;
    stolen: GrinchStolen[];
    riddles: GrinchRiddle[];
    nextRiddleAt?: Date;
    autoRiddlesPosted: number;
    usedRiddles: number[];
    lastThrowAt?: Date;
    lastRegenAt?: Date;
    idleAnnounced: boolean;
    startedAt?: Date;
    actStartedAt?: Date;
    finaleAt?: Date;
    defeatedAt?: Date;
    finalBlowBy?: Snowflake;
    stats: { throws: number; crits: number; blizzards: number; heistsFoiled: number; heistsFailed: number; riddlesSolved: number; cheers: number };
}
