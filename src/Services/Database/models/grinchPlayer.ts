import { Snowflake } from "discord.js";

export default interface GrinchPlayer {
    userId: Snowflake;
    /** Display name at last action, for leaderboards. */
    name: string;
    points: number;
    throws: number;
    crits: number;
    heistsFoiled: number;
    riddlesSolved: number;
    lastThrowAt?: Date;
    /** Hot cocoa from /cheer: next snowball is a guaranteed critical. */
    cocoa: boolean;
    /** UTC day (YYYY-MM-DD) this player last sent cheer. */
    cheerDay?: string;
    cheered: Snowflake[];
    votes: string[];
    riddleRetryAt: Record<string, Date>;
    /** Did anything in the hunt (not just received cocoa). Gets the participant role. */
    participated?: boolean;
}
