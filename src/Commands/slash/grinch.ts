import { CacheType, ChatInputCommandInteraction, MessageFlags, SlashCommandBuilder } from "discord.js";
import { Services } from "../../Services";
import SlashCommand from "../SlashCommand";

// Grinch Hunt (Christmas 2026). Temporary — remove after the event.
export default class GrinchCommand extends SlashCommand {
    public data = new SlashCommandBuilder()
        .setName("grinch")
        .setDescription("The Grinch Hunt 🎄")
        .addSubcommand(sub => sub.setName("leaderboard").setDescription("The top elves"))
        .addSubcommand(sub => sub.setName("help").setDescription("How to save Christmas")) as SlashCommandBuilder;

    async execute(interaction: ChatInputCommandInteraction<CacheType>, services: Services) {
        if (interaction.options.getSubcommand() === "help") {
            await interaction.reply({ content: services.grinch.help(), flags: MessageFlags.Ephemeral });
            return;
        }
        await interaction.reply({ content: await services.grinch.leaderboard(), allowedMentions: { parse: [] } });
    }
}
