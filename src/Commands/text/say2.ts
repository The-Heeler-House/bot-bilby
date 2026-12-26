import {
    AttachmentBuilder,
    Message,
    PermissionFlagsBits,
    TextChannel,
} from "discord.js";
import { Services } from "../../Services";
import TextCommand, { TextCommandBuilder } from "../TextCommand";
import { roleIds, channelIds } from "../../constants";

export default class SayCommand extends TextCommand {
    public data = new TextCommandBuilder()
        .setName("say2")
        .setDescription(
            "Sends a message into any channel as Bot Bilby. This command will check your permissions in the channel you are trying to send a message to, and will only send the message if you have permission to send messages in that channel.",
        )
        .addAllowedRoles(roleIds.mod)
        .addChannelMentionArgument(
            "channel",
            "The channel to send the message into",
        )
        .addImplicitStringArgument("message", "The message to send!", false)
        .allowInDMs(false);

    async execute(
        message: Message,
        args: { [key: string]: string },
        _services: Services,
    ) {
        try {
            const guild = message.guild;
            if (!guild) {
                await message.reply(
                    "Error! This command can only be used in a server!",
                );
                return;
            }
            const channel = guild.channels.cache.get(args["channel"]);
            if (!channel || !(channel instanceof TextChannel)) {
                await message.reply("Error! Invalid channel!");
                return;
            }

            const member = await guild.members.fetch(message.author.id);
            if (!(
                channel
                    .permissionsFor(member)
                    ?.has([
                        PermissionFlagsBits.SendMessages,
                        PermissionFlagsBits.ViewChannel,
                    ]) ?? false
            )) {
                await message.reply(
                    "Error! You do not have permission to send messages in that channel!",
                );
                return;
            }
            return;
            const files = message.attachments.map((v) => v);
            const stickers = message.stickers.map((v) => v);
            const content = args["message"]?.trim() ?? "";
            if (
                content.length == 0 &&
                files.length == 0 &&
                stickers.length == 0
            ) {
                await message.reply("Error! Cannot send an empty message!");
                return;
            }
            await channel.send({
                content,
                files,
                stickers,
            });
            await message.react("✅");
        } catch (error) {
            console.error(error);
            await message.reply(
                "Error! Bot doesn't have access to the specified message or is outside of the current server.",
            );
        }
    }
}
