import {
    ActionRowBuilder, ButtonBuilder, ButtonStyle, Client, Events, GuildMember, Interaction, MessageFlags,
    ModalBuilder, TextInputBuilder, TextInputStyle,
} from "discord.js";
import { Services } from "../../Services";
import BotEvent from "../BotEvent";
import { THH_SERVER_ID } from "../../constants";
import { GRINCH } from "../../Services/GrinchHunt";

// Grinch Hunt (Christmas 2026) buttons and modals. Temporary — remove after the event.
export default class GrinchInteractionsEvent extends BotEvent {
    public eventName = Events.InteractionCreate;

    async execute(client: Client, services: Services, interaction: Interaction) {
        if (!(interaction.isButton() || interaction.isModalSubmit()) || !interaction.customId.startsWith("grinch:")) return;
        if (interaction.guildId !== THH_SERVER_ID) return;
        const grinch = services.grinch;
        const member = interaction.member instanceof GuildMember ? interaction.member : null;
        const name = member?.displayName ?? interaction.user.globalName ?? interaction.user.username;
        const [, kind, arg] = interaction.customId.split(":");
        const send = (r: { content: string; ephemeral?: boolean }) =>
            interaction.reply({ content: r.content, flags: r.ephemeral ? MessageFlags.Ephemeral : undefined, allowedMentions: { parse: [] } });

        if (interaction.isModalSubmit()) {
            if (kind !== "riddle-answer") return;
            const answer = interaction.fields.getTextInputValue("answer");
            const r = await grinch.answerRiddle(interaction.user.id, name, member, Number(arg), answer);
            // The first solvers show under the riddle in small updates. Later ones could be hundreds,
            // so they go to the event channel instead.
            if (r.ephemeral || r.early || interaction.channelId === GRINCH.eventChannelId) return void await send(r);
            await grinch.postToEventChannel(r.content);
            await send({ content: `👣 You got it! See <#${GRINCH.eventChannelId}>.`, ephemeral: true });
            return;
        }

        switch (kind) {
            case "throw": {
                const r = await grinch.throwSnowball(interaction.user.id, name, member);
                // From the read-only board channel: the hit goes public in the event channel.
                if (r.ephemeral || interaction.channelId === GRINCH.eventChannelId) return void await send(r);
                await grinch.postToEventChannel(r.content);
                return void await send({ content: `❄️ Splat! Your snowball landed. See <#${GRINCH.eventChannelId}>.`, ephemeral: true });
            }
            case "me":
                return void await send({ content: await grinch.myStats(interaction.user.id), ephemeral: true });
            case "lb":
                return void await send({ content: await grinch.leaderboard(), ephemeral: true });
            case "help":
                return void await send({ content: grinch.help(), ephemeral: true });
            case "vote":
                return void await send(await grinch.castVote(interaction.user.id, member, arg));
            case "heist": {
                const r = await grinch.pressHeist(interaction.user.id, member, interaction.message.id);
                if (!r.update) return void await send(r);
                await interaction.update({
                    content: r.content,
                    components: r.done ? [] : [new ActionRowBuilder<ButtonBuilder>().addComponents(
                        new ButtonBuilder().setCustomId("grinch:heist").setLabel("Stop him!").setEmoji("🛑").setStyle(ButtonStyle.Danger),
                    )],
                    allowedMentions: { parse: [] },
                });
                return;
            }
            case "riddle": {
                const n = Number(arg);
                const refusal = await grinch.riddleRefusal(interaction.user.id, member, n);
                if (refusal) return void await send({ content: refusal, ephemeral: true });
                await interaction.showModal(new ModalBuilder()
                    .setCustomId(`grinch:riddle-answer:${n}`)
                    .setTitle(`Note #${n}: follow the footprints`)
                    .addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(
                        new TextInputBuilder().setCustomId("answer").setLabel("Your answer").setStyle(TextInputStyle.Short).setMaxLength(100).setRequired(true),
                    )));
                return;
            }
        }
    }
}
