import { Message } from "discord.js";
import { Services } from "../../Services";
import TextCommand, { TextCommandBuilder } from "../TextCommand";
import { devIds } from "../../constants";

// Christmas 2026 card exchange. Temporary — remove after the event.
export default class XmasDeliverNowCommand extends TextCommand {
    public data = new TextCommandBuilder()
        .setName("xmas_deliver_now")
        .setDescription("DEV ONLY: match and deliver Christmas cards immediately, ignoring the date. For testing in the dev server.")
        .addAllowedUsers(...devIds)
        .denyAllRoles();

    async execute(message: Message, args: { [key: string]: string }, services: Services) {
        const reply = await message.reply("Delivering Christmas cards… 🎄");
        const { matched, delivered, failed } = await services.christmas.deliver();
        await reply.edit(`Done. Matched ${matched} participants, delivered ${delivered}, DM failed ${failed}.`);
    }
}
