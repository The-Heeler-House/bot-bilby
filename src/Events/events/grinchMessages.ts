import { Client, Events, Message } from "discord.js";
import { Services } from "../../Services";
import BotEvent from "../BotEvent";
import { GRINCH } from "../../Services/GrinchHunt";

// Grinch Hunt: counts chat under the live board (never reads it) so the board
// can be re-posted at the bottom. Temporary — remove after the event.
export default class GrinchMessagesEvent extends BotEvent {
    public eventName = Events.MessageCreate;

    async execute(client: Client, services: Services, message: Message) {
        if (message.channelId !== GRINCH.eventChannelId) return;
        services.grinch.noteEventChannelMessage(message.id);
    }
}
