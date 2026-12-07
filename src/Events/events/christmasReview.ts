import { Client, Events, Interaction, MessageFlags } from "discord.js";
import BotEvent from "../BotEvent";
import { Services } from "../../Services";

const REJECT_DM = "Your Christmas card couldn't be accepted 😔 Please make sure it has no names or signatures and follows the server rules, then send another with `/christmas card`.";
const REJECT_EDIT_DM = "Your edited Christmas card couldn't be accepted 😔 Don't worry — your previous card is still in! If you'd like to try again, make sure it has no names or signatures and follows the server rules, then use `/christmas edit`.";

/**
 * Approve/Reject buttons on Christmas card review posts.
 *
 * Handled here rather than with a message collector so the buttons keep
 * working after Bilby restarts — every push to main restarts it, and review
 * posts stay open for weeks. Temporary — remove after the event.
 */
export default class ChristmasReviewEvent extends BotEvent {
    public eventName = Events.InteractionCreate;

    async execute(client: Client, services: Services, interaction: Interaction) {
        if (!interaction.isButton() || !interaction.customId.startsWith("xmas:")) return;

        const cards = services.database.collections.christmasCards;
        const card = await cards.findOne({ reviewMessageId: interaction.message.id });
        if (!card) {
            await interaction.reply({ content: "I can't find this card anymore.", flags: MessageFlags.Ephemeral });
            return;
        }
        if (card.status !== "pending") {
            await interaction.reply({ content: `This card was already ${card.status}.`, flags: MessageFlags.Ephemeral });
            return;
        }

        // Acknowledge the click right away: Discord drops it after 3 seconds,
        // and DMing the author or retiring an old card can take longer.
        await interaction.deferUpdate();

        const approved = interaction.customId === "xmas:approve";
        await cards.updateOne(
            { _id: card._id },
            { $set: { status: approved ? "approved" : "rejected", reviewedBy: interaction.user.id } },
        );

        // An approved edit takes over from the card it was replacing.
        if (approved && card.replaces) {
            const previous = await cards.findOne({ _id: card.replaces, status: "approved" });
            if (previous) await services.christmas.markReplaced(previous);
        }

        let note = approved ? `✅ Approved by <@${interaction.user.id}>` : `❌ Rejected by <@${interaction.user.id}>`;
        if (!approved) {
            const author = await client.users.fetch(card.authorId);
            await author.send(card.replaces ? REJECT_EDIT_DM : REJECT_DM).catch(() => { note += " — couldn't DM them (DMs closed)"; });
        }

        await interaction.editReply({
            content: `${interaction.message.content}\n${note}`,
            components: [],
            allowedMentions: { parse: [] },
        });
    }
}
