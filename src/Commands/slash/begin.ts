import {
    CacheType,
    ChatInputCommandInteraction,
    MessageFlags,
    PermissionFlagsBits,
    SlashCommandBuilder,
} from "discord.js";
import { Services } from "../../Services";
import SlashCommand from "../SlashCommand";
import { devIds, roleIds } from "../../constants";

// Christmas 2026 card exchange. Temporary — remove after the event.
export default class BeginCommand extends SlashCommand {
    public data = (new SlashCommandBuilder()
        .setName("begin")
        .setDescription("STAFF: open the Christmas card exchange to the whole server")
        .addBooleanOption(option => option
            .setName("reset")
            .setDescription("Delete every existing card first (e.g. staff test cards)"))
        // Hidden from regular members; the staff role check below is the real gate.
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)) as SlashCommandBuilder;

    async execute(interaction: ChatInputCommandInteraction<CacheType>, services: Services) {
        const isStaff = devIds.includes(interaction.user.id)
            || (interaction.inCachedGuild() && interaction.member.roles.cache.has(roleIds.staff));
        if (!isStaff) {
            await interaction.reply({ content: "This one's for staff only!", flags: MessageFlags.Ephemeral });
            return;
        }

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        let resetNote = "";
        if (interaction.options.getBoolean("reset")) {
            const removed = await services.christmas.reset();
            resetNote = ` Cleared ${removed} existing card(s) and their review posts.`;
        }

        const wasOpen = services.state.state.christmasOpen;
        services.state.state.christmasOpen = true;
        services.state.save();

        await interaction.editReply(
            (wasOpen ? "The card exchange was already open." : "🎄 The Christmas card exchange is now open to everyone!")
            + resetNote,
        );
    }
}
