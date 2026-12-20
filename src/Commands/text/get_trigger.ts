import { Message } from "discord.js";
import { prefixDisplay } from "../../Helper/PrefixHelper";
import { Services } from "../../Services";
import TextCommand, { TextCommandBuilder } from "../TextCommand";
import { devIds, roleIds } from "../../constants";
import Triggers from "../../Services/Database/models/trigger";

export default class GetTriggerCommand extends TextCommand {
    public data = new TextCommandBuilder()
        .setName("get trigger")
        .setDescription("Gets information about a trigger.")
        .addImplicitStringArgument(
            "trigger_id",
            "The trigger ID to get information for.",
        )
        .addAllowedRoles(roleIds.mod)
        .addAllowedUsers(...devIds)
        .allowInDMs(false);

    async execute(
        message: Message,
        args: { [key: string]: string },
        services: Services,
    ) {
        const trigger = (await services.database.collections.triggers.findOne({
            tid: args["trigger_id"],
        })) as unknown as Triggers;
        if (!trigger) {
            await message.reply(
                `Error! No trigger with that name found. Please use \`${prefixDisplay()}list triggers\` to see the trigger list.`,
            );
            return;
        }

        await message.reply(
            `Trigger \`${trigger.trigger}\`:\n\nCooldown: ${trigger.cooldown} seconds\nUses: ${trigger.meta.uses}\n\nTo view the response for this trigger, run \`${prefixDisplay()}view trigger ${args["trigger_id"]}\``,
        );
    }
}
