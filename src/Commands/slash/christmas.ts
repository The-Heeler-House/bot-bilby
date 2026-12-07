import {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    CacheType,
    ChatInputCommandInteraction,
    MessageFlags,
    SlashCommandBuilder,
    TextChannel,
} from "discord.js";
import { Services } from "../../Services";
import SlashCommand from "../SlashCommand";
import { CHRISTMAS_DELIVERY_AT, channelIds, devIds, roleIds } from "../../constants";
import { isTHHorDevServer } from "../../Helper/EventsHelper";

// Christmas 2026 card exchange. Temporary — remove after the event.
export default class ChristmasCommand extends SlashCommand {
    public data = (new SlashCommandBuilder()
        .setName("christmas")
        .setDescription("The Heeler House Christmas card exchange 🎄")
        .addSubcommand(sub => sub
            .setName("card")
            .setDescription("Send an anonymous Christmas card — you'll get one back on Christmas Day!")
            .addAttachmentOption(option => option
                .setName("image")
                .setDescription("Your card. No names or signatures, so it stays anonymous!")
                .setRequired(true)))
        .addSubcommand(sub => sub
            .setName("edit")
            .setDescription("Swap the card you sent for a new one (staff will check it again)")
            .addAttachmentOption(option => option
                .setName("image")
                .setDescription("Your new card. No names or signatures!")
                .setRequired(true)))
        .addSubcommand(sub => sub
            .setName("open")
            .setDescription("See the Christmas card you received"))) as SlashCommandBuilder;

    async execute(interaction: ChatInputCommandInteraction<CacheType>, services: Services) {
        if (!interaction.inGuild() || !isTHHorDevServer(interaction.guildId)) {
            await interaction.reply({ content: "The card exchange only runs inside The Heeler House!", flags: MessageFlags.Ephemeral });
            return;
        }

        const isStaff = devIds.includes(interaction.user.id)
            || (interaction.inCachedGuild() && interaction.member.roles.cache.has(roleIds.staff));
        if (!services.state.state.christmasOpen && !isStaff) {
            await interaction.reply({ content: "The Christmas card exchange hasn't started yet — keep an eye on announcements! 🎄", flags: MessageFlags.Ephemeral });
            return;
        }

        switch (interaction.options.getSubcommand()) {
            case "card": return this.submit(interaction, services, false);
            case "edit": return this.submit(interaction, services, true);
            default: return this.open(interaction, services);
        }
    }

    /**
     * Sends a new card, or (isEdit) a replacement for the author's current one.
     *
     * Either way the image goes to staff for review. For an edit, the author's
     * approved card stays in until the new version is approved, so a rejected
     * edit never leaves them without a card. An edit of a card still awaiting
     * review simply takes its place in the queue.
     */
    private async submit(interaction: ChatInputCommandInteraction<CacheType>, services: Services, isEdit: boolean) {
        const cards = services.database.collections.christmasCards;
        const image = interaction.options.getAttachment("image", true);

        if (Date.now() >= CHRISTMAS_DELIVERY_AT) {
            await interaction.reply({ content: "Cards are closed — Christmas is here! 🎄", flags: MessageFlags.Ephemeral });
            return;
        }
        if (!image.contentType?.startsWith("image/")) {
            await interaction.reply({ content: "Your card needs to be an image (PNG, JPG, GIF…).", flags: MessageFlags.Ephemeral });
            return;
        }

        const active = await cards.find({ authorId: interaction.user.id, status: { $in: ["pending", "approved"] } }).toArray();
        const approved = active.find(card => card.status === "approved");
        const pending = active.find(card => card.status === "pending");

        if (!isEdit && active.length) {
            await interaction.reply({ content: "You've already sent a card this year — one each so everyone gets one! 💌 Want to change it? Use `/christmas edit`.", flags: MessageFlags.Ephemeral });
            return;
        }
        if (isEdit && !active.length) {
            await interaction.reply({ content: "You haven't sent a card yet — use `/christmas card` to send one! 🎄", flags: MessageFlags.Ephemeral });
            return;
        }

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const heading = !isEdit
            ? `🎄 New card from <@${interaction.user.id}> (${interaction.user.username})`
            : approved
                ? `✏️ Edited card from <@${interaction.user.id}> (${interaction.user.username}) — replaces their approved card if accepted`
                : `✏️ Edited card from <@${interaction.user.id}> (${interaction.user.username})`;

        // Re-upload the image into the review channel. That message is where
        // the card lives from now on: the user's own attachment URL expires
        // in about a day, long before Christmas.
        const reviewChannel = await interaction.client.channels.fetch(channelIds.christmasReview) as TextChannel;
        let reviewMessage;
        try {
            reviewMessage = await reviewChannel.send({
                content: heading,
                files: [{ attachment: image.url, name: image.name }],
                components: [new ActionRowBuilder<ButtonBuilder>().addComponents(
                    new ButtonBuilder().setCustomId("xmas:approve").setLabel("Approve").setEmoji("✅").setStyle(ButtonStyle.Success),
                    new ButtonBuilder().setCustomId("xmas:reject").setLabel("Reject").setEmoji("❌").setStyle(ButtonStyle.Danger),
                )],
                allowedMentions: { parse: [] },
            });
        } catch (error) {
            await interaction.editReply("Sorry, I couldn't upload that image — it might be too big. Try a smaller one!");
            return;
        }

        // A version still waiting for review is simply superseded.
        if (pending) await services.christmas.markReplaced(pending);

        await cards.insertOne({
            authorId: interaction.user.id,
            status: "pending",
            reviewMessageId: reviewMessage.id,
            submittedAt: new Date(),
            ...(approved ? { replaces: approved._id } : {}),
        });

        await interaction.editReply(!isEdit
            ? "Your card is in! 🎄 The elves will check it over, and you'll get a card from someone else on Christmas Day. Make sure your DMs are open — or use `/christmas open` on the day."
            : approved
                ? "Your new card is with the elves for checking! ✏️ Your current card stays in until they approve the new one."
                : "Your card has been updated! ✏️ The elves will check over the new one.");
    }

    private async open(interaction: ChatInputCommandInteraction<CacheType>, services: Services) {
        if (Date.now() < CHRISTMAS_DELIVERY_AT) {
            await interaction.reply({ content: "No peeking! Cards arrive on Christmas Day 🎁", flags: MessageFlags.Ephemeral });
            return;
        }

        const card = await services.database.collections.christmasCards.findOne({ recipientId: interaction.user.id });
        if (!card) {
            await interaction.reply({ content: "There's no card for you this year — only people who sent a card get one back. 🎄", flags: MessageFlags.Ephemeral });
            return;
        }

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        await interaction.editReply({
            content: "🎄 **Someone in The Heeler House sent you a Christmas card!**",
            files: [await services.christmas.getCardImage(card)],
        });
    }
}
