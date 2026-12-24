import { Client, Events, Message } from "discord.js";
import { Services } from "../../Services";
import BotEvent from "../BotEvent";
import { GRINCH } from "../../Services/GrinchHunt";

/** "/snowball" sent as an ordinary message, which Discord doesn't turn into a command. */
const TEXT_THROW = /^\/\s?snowballs?\b/i;
/** Someone who just threw, or was just told to wait, is still cooling down for at least this long: no need to ask the game again. */
const STILL_COOLING_MS = 5 * 1000;

// Grinch Hunt: lets people throw by typing "/snowball", and counts chat under
// the live board so it can be re-posted. Temporary — remove after the event.
export default class GrinchMessagesEvent extends BotEvent {
    public eventName = Events.MessageCreate;
    private coolingAt = new Map<string, number>();

    async execute(client: Client, services: Services, message: Message) {
        if (message.channelId !== GRINCH.eventChannelId) return;
        services.grinch.noteEventChannelMessage(message.id);

        if (message.author.bot || message.webhookId || !TEXT_THROW.test(message.content)) return;
        const id = message.author.id;
        const wait = () => message.react("⏰").catch(() => null);
        if (Date.now() - (this.coolingAt.get(id) ?? 0) < STILL_COOLING_MS) return void await wait();

        const name = message.member?.displayName ?? message.author.globalName ?? message.author.username;
        const r = await services.grinch.throwSnowball(id, name, message.member);
        if (r.cooling || r.hit) this.coolingAt.set(id, Date.now());
        // A plain message can't get a private reply, so refusals are reactions.
        if (r.cooling) await wait();
        else if (r.ephemeral) await message.react("⏸️").catch(() => null);
        else await message.reply({ content: r.content, allowedMentions: { parse: [], repliedUser: false }, failIfNotExists: false }).catch(() => null);
    }
}
