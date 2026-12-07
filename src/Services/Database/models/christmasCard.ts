import { Snowflake } from "discord.js";

/**
 * A card submitted for the Christmas 2026 card exchange.
 *
 * The image itself is not stored here: it lives as an attachment on the
 * card's review message, which is re-fetched for a fresh URL whenever the
 * image is needed (Discord attachment URLs expire after about a day).
 */
export default interface ChristmasCard {
    authorId: Snowflake;
    status: "pending" | "approved" | "rejected";
    reviewMessageId: Snowflake;
    submittedAt: Date;
    reviewedBy?: Snowflake;
    recipientId?: Snowflake;
    deliveredAt?: Date;
    deliveryFailed?: boolean;
}
