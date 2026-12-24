import { CacheType, ChatInputCommandInteraction, GuildMember, MessageFlags, SlashCommandBuilder } from "discord.js";
import { Services } from "../../Services";
import SlashCommand from "../SlashCommand";
import { GRINCH } from "../../Services/GrinchHunt";

// Grinch Hunt (Christmas 2026). Temporary — remove after the event.
export default class SnowballCommand extends SlashCommand {
    public data = new SlashCommandBuilder()
        .setName("snowball")
        .setDescription("Throw a snowball at the Grinch! ❄️");

    async execute(interaction: ChatInputCommandInteraction<CacheType>, services: Services) {
        if (interaction.channelId !== GRINCH.eventChannelId) {
            await interaction.reply({ content: `Snowballs are thrown in <#${GRINCH.eventChannelId}>! ❄️`, flags: MessageFlags.Ephemeral });
            return;
        }
        const member = interaction.member instanceof GuildMember ? interaction.member : null;
        const name = member?.displayName ?? interaction.user.globalName ?? interaction.user.username;
        const reply = await services.grinch.throwSnowball(interaction.user.id, name, member);
        await interaction.reply({ content: reply.content, flags: reply.ephemeral ? MessageFlags.Ephemeral : undefined, allowedMentions: { parse: [] } });
    }
}
