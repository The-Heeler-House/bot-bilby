import { Snowflake } from "discord.js";
import { ObjectId } from "mongodb";

/**
 * A card submitted for the Christmas 2026 card exchange.
 *
 * The image itself is not stored here: it lives as an attachment on the
 * card's review message, which is re-fetched for a fresh URL whenever the
 * image is needed (Discord attachment URLs expire after about a day).
 */
export default interface ChristmasCard {
    authorId: Snowflake;
    /** "replaced": superseded by an edit the author submitted later. */
    status: "pending" | "approved" | "rejected" | "replaced";
    reviewMessageId: Snowflake;
    submittedAt: Date;
    /** For an edit: the approved card this one replaces once it is approved itself. */
    replaces?: ObjectId;
    reviewedBy?: Snowflake;
    recipientId?: Snowflake;
    deliveredAt?: Date;
    deliveryFailed?: boolean;
}
