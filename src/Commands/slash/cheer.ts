import { CacheType, ChatInputCommandInteraction, GuildMember, MessageFlags, SlashCommandBuilder } from "discord.js";
import { Services } from "../../Services";
import SlashCommand from "../SlashCommand";
import { GRINCH } from "../../Services/GrinchHunt";

// Grinch Hunt (Christmas 2026). Temporary — remove after the event.
export default class CheerCommand extends SlashCommand {
    public data = new SlashCommandBuilder()
        .setName("cheer")
        .setDescription("Give someone hot cocoa: their next snowball is a guaranteed critical hit! ☕")
        .addUserOption(option => option.setName("member").setDescription("Who gets the cocoa?").setRequired(true)) as SlashCommandBuilder;

    async execute(interaction: ChatInputCommandInteraction<CacheType>, services: Services) {
        if (interaction.channelId !== GRINCH.eventChannelId) {
            await interaction.reply({ content: `Cocoa is served in <#${GRINCH.eventChannelId}>! ☕`, flags: MessageFlags.Ephemeral });
            return;
        }
        const target = interaction.options.getMember("member");
        if (!(target instanceof GuildMember)) {
            await interaction.reply({ content: "I can't find that member in the server.", flags: MessageFlags.Ephemeral });
            return;
        }
        const member = interaction.member instanceof GuildMember ? interaction.member : null;
        const name = member?.displayName ?? interaction.user.username;
        const reply = await services.grinch.cheer(interaction.user.id, name, member, target);
        // Mentions show who's involved but never ping.
        await interaction.reply({ content: reply.content, flags: reply.ephemeral ? MessageFlags.Ephemeral : undefined, allowedMentions: { parse: [] } });
    }
}
