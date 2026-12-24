/*
 * Christmas 2026 card exchange: matching and Christmas Day delivery.
 * Temporary — delete this service (and the /christmas command, the review
 * event and xmas_deliver_now) after the event.
 */

import { AttachmentPayload, Client, Events, TextChannel } from "discord.js";
import { WithId } from "mongodb";
import DatabaseService from "../Database";
import StateService from "../State";
import ChristmasCard from "../Database/models/christmasCard";
import { CHRISTMAS_DELIVERY_AT, THH_SERVER_ID, channelIds } from "../../constants";
import * as logger from "../../logger";
import { cardsHeldByGrinch } from "../GrinchHunt";

const CHECK_INTERVAL_MS = 60 * 1000;
// Stay well under Discord's DM rate limits.
const DM_SPACING_MS = 1000;

export const CARD_DM_TEXT = "🎄 **Someone in The Heeler House sent you a Christmas card!**\nMerry Christmas from Bilby and the staff team 🦘";

export default class ChristmasService {
    private client: Client;
    private database: DatabaseService;
    private state: StateService;
    private delivering = false;
    private warnedTooFew = false;

    constructor(client: Client, database: DatabaseService, state: StateService) {
        this.client = client;
        this.database = database;
        this.state = state;

        client.once(Events.ClientReady, () => {
            // Runs every minute rather than on a one-off timer so that a
            // restart at any point — including mid-delivery — just picks up
            // where it left off.
            setInterval(() => this.tick(), CHECK_INTERVAL_MS).unref();
            this.tick();
        });
    }

    private async tick() {
        if (Date.now() < CHRISTMAS_DELIVERY_AT) return;
        // Never opened with /begin: only staff test cards exist, don't send them.
        if (!this.state.state.christmasOpen) return;
        // The Grinch stole these too: they go out once he's defeated.
        if (await cardsHeldByGrinch(this.database).catch(() => true)) return;
        try {
            await this.deliver();
        } catch (error) {
            logger.error("Christmas card delivery failed; will retry next minute.\n", error);
        }
    }

    /**
     * Matches approved cards to recipients (once) and DMs every card not yet
     * delivered. Safe to call repeatedly; each card is only ever sent once.
     */
    public async deliver(): Promise<{ matched: number; delivered: number; failed: number }> {
        if (this.delivering) return { matched: 0, delivered: 0, failed: 0 };
        this.delivering = true;
        try {
            const matched = await this.matchIfNeeded();
            const { delivered, failed } = await this.sendUndelivered();
            return { matched, delivered, failed };
        } finally {
            this.delivering = false;
        }
    }

    /**
     * Gives every approved card a recipient, so that each participant gets
     * exactly one card and never their own. Only participants still in the
     * server take part. Runs once: after matching, later calls do nothing.
     */
    private async matchIfNeeded(): Promise<number> {
        const cards = this.database.collections.christmasCards;
        if (await cards.findOne({ recipientId: { $exists: true } })) return 0;

        const approved = await cards.find({ status: "approved" }).toArray();
        const guild = await this.client.guilds.fetch(process.env.DEVELOPMENT_GUILD ?? THH_SERVER_ID);
        const present = approved.length
            ? await guild.members.fetch({ user: approved.map(card => card.authorId) })
            : new Map();
        const participants = approved.filter(card => present.has(card.authorId));

        if (participants.length < 2) {
            if (!this.warnedTooFew) {
                logger.warning(`Christmas cards: only ${participants.length} eligible card(s), nothing to exchange.`);
                this.warnedTooFew = true;
            }
            return 0;
        }

        // Shuffle, then hand each card to the author of the next one. Every
        // card goes to someone else, and every participant gets exactly one.
        for (let i = participants.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [participants[i], participants[j]] = [participants[j], participants[i]];
        }
        await cards.bulkWrite(participants.map((card, i) => ({
            updateOne: {
                filter: { _id: card._id },
                update: { $set: { recipientId: participants[(i + 1) % participants.length].authorId } },
            },
        })));

        logger.command(`Christmas cards: matched ${participants.length} participants.`);
        return participants.length;
    }

    private async sendUndelivered(): Promise<{ delivered: number; failed: number }> {
        const cards = this.database.collections.christmasCards;
        const pending = await cards.find({
            recipientId: { $exists: true },
            deliveredAt: { $exists: false },
            deliveryFailed: { $ne: true },
        }).toArray();

        let delivered = 0;
        let failed = 0;
        for (const card of pending) {
            try {
                const recipient = await this.client.users.fetch(card.recipientId);
                await recipient.send({ content: CARD_DM_TEXT, files: [await this.getCardImage(card)] });
                await cards.updateOne({ _id: card._id }, { $set: { deliveredAt: new Date() } });
                delivered++;
            } catch (error) {
                // Usually closed DMs. They can still read it with /christmas open.
                logger.warning(`Christmas card for ${card.recipientId} could not be DMed.\n`, error);
                await cards.updateOne({ _id: card._id }, { $set: { deliveryFailed: true } });
                failed++;
            }
            await new Promise(resolve => setTimeout(resolve, DM_SPACING_MS));
        }

        if (pending.length) logger.command(`Christmas cards: delivered ${delivered}, DM failed ${failed}.`);
        return { delivered, failed };
    }

    /**
     * Deletes every card and its review post, e.g. to clear out staff test
     * cards before opening the event. Returns how many cards were removed.
     */
    public async reset(): Promise<number> {
        const cards = this.database.collections.christmasCards;
        const all = await cards.find({}).toArray();
        const channel = await this.client.channels.fetch(channelIds.christmasReview) as TextChannel;
        for (const card of all) {
            await channel.messages.delete(card.reviewMessageId).catch(() => {});
        }
        await cards.deleteMany({});
        this.warnedTooFew = false;
        return all.length;
    }

    /**
     * Retires a card that a newer version supersedes, and marks its review
     * post so staff can see it no longer needs a decision.
     */
    public async markReplaced(card: WithId<ChristmasCard>) {
        await this.database.collections.christmasCards.updateOne({ _id: card._id }, { $set: { status: "replaced" } });
        const channel = await this.client.channels.fetch(channelIds.christmasReview) as TextChannel;
        const message = await channel.messages.fetch(card.reviewMessageId).catch(() => null);
        await message?.edit({
            content: `${message.content}\n🔁 Replaced by a newer version from the author`,
            components: [],
            allowedMentions: { parse: [] },
        });
    }

    /**
     * The card's image, re-fetched from its review message. Fetching the
     * message gives a freshly signed attachment URL; the one stored at
     * submission time would have expired long before Christmas.
     */
    public async getCardImage(card: WithId<ChristmasCard>): Promise<AttachmentPayload> {
        const channel = await this.client.channels.fetch(channelIds.christmasReview) as TextChannel;
        const message = await channel.messages.fetch(card.reviewMessageId);
        const image = message.attachments.first();
        return { attachment: image.url, name: image.name };
    }
}
