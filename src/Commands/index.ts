import SlashCommand from "./SlashCommand";
import TextCommand, {
    TextCommandArgType,
    TextCommandArgument,
} from "./TextCommand";
import {
    BaseInteraction,
    ChannelType,
    Client,
    Message,
    REST,
    Routes,
} from "discord.js";
import { readdir } from "fs/promises";
import * as logger from "../logger";
import { Services } from "../Services";
import { isTHHorDevServer } from "../Helper/EventsHelper";
import { canExecuteCommand } from "../Helper/PermissionHelper";
import { stripCommandPrefix } from "../Helper/PrefixHelper";

function parseTextArgs(data: TextCommandArgument[], rawArgs: string) {
    const processStringRegex =
        /"([^"\\]*(?:\\.[^"\\]*)*)"|'([^'\\]*(?:\\.[^'\\]*)*)'|(\S+)/g;
    let match: RegExpExecArray;
    let output: { [key: string]: any } = {};
    let dataArgCounter = 0;

    //? check if optional args are placed at the end of the list
    const requiredList = data.map((v) => v.required);
    let curRequired = true;
    for (const i of requiredList) {
        if (!curRequired && i) {
            throw new Error(
                "(developer error) optional arguments are not at the end of the argument list",
            );
        }
        curRequired = i;
    }

    //? check if implicit string argument is at the absolute final of the list (if there's any)
    for (let i = 0; i < data.length - 1; i++) {
        if (data[i].type == TextCommandArgType.implicit_string) {
            throw new Error(
                "(developer error) implicit string argument is not at the end of the argument list",
            );
        }
    }

    const invalidTypeMsg = (expected: TextCommandArgType, at: string) =>
        `Invalid type at argument \`${at}\`, expected type \`${TextCommandArgType[expected]}\``;
    const parseOutputArgs = () =>
        `The arguments has been parsed as follows:\n${Object.keys(output)
            .map((v) => ` \\- \`${v}\`: \`${output[v]}\``)
            .join("\n")}`;
    const overflowArgs = (arg: string) =>
        `I don't know what do to next with \`${arg}\` :c\n(did you forget to close string with double quotes?)`;
    const underflowArgs = () =>
        `I'm missing the following argument(s): ${data
            .slice(dataArgCounter)
            .map((v) => `\`${v.name}\` <type ${TextCommandArgType[v.type]}>`)
            .join(", ")} :3`;

    while ((match = processStringRegex.exec(rawArgs)) !== null) {
        let argContent = "";

        if (match[1]) {
            //? handle double-quotes
            argContent = match[1];
        } else if (match[2]) {
            //? handle single-quotes
            argContent = match[2];
        } else if (match[3]) {
            //? handle normal input with no quotes
            argContent = match[3];
        }

        if (dataArgCounter >= data.length) {
            throw new Error(
                `Too many arguments! expected ${data.length} argument(s), found ${dataArgCounter + 1} argument(s) instead.\n${parseOutputArgs()}\n${overflowArgs(argContent)}`,
            );
        }

        if (data[dataArgCounter].type == TextCommandArgType.implicit_string) {
            argContent = rawArgs.slice(match.index);
            output[data[dataArgCounter].name] = argContent;
            dataArgCounter++;
            break;
        }

        switch (data[dataArgCounter].type) {
            case TextCommandArgType.number:
                const num = Number(argContent);
                if (isNaN(num)) {
                    throw new Error(
                        invalidTypeMsg(
                            TextCommandArgType.number,
                            data[dataArgCounter].name,
                        ),
                    );
                }
                output[data[dataArgCounter].name] = num;
                break;
            case TextCommandArgType.boolean:
                const bool = argContent.toLowerCase().normalize();
                if (!["true", "false"].includes(bool)) {
                    throw new Error(
                        invalidTypeMsg(
                            TextCommandArgType.boolean,
                            data[dataArgCounter].name,
                        ),
                    );
                }
                output[data[dataArgCounter].name] =
                    bool == "true" ? true : false;
                break;
            case TextCommandArgType.channel_mention:
                let channel = argContent.trim().toLowerCase().normalize();
                const channelMentionRegex = /^<#(\d+)>$/;
                const channelLinkRegex =
                    /^https:\/\/discord(app)?\.com\/channels\/\d+\/(\d+)$/;
                if (channel.match(channelMentionRegex)) {
                    channel = channel.replace(channelMentionRegex, "$1");
                } else if (channel.match(channelLinkRegex)) {
                    channel = channel.replace(channelLinkRegex, "$2");
                }
                if (isNaN(Number(channel))) {
                    throw new Error(
                        invalidTypeMsg(
                            TextCommandArgType.channel_mention,
                            data[dataArgCounter].name,
                        ),
                    );
                }
                output[data[dataArgCounter].name] = channel;
                break;
            case TextCommandArgType.user_mention:
                let user = argContent.trim().toLowerCase().normalize();
                const userMentionRegex = /^<@!?(\d+)>$/;
                const userLinkRegex =
                    /^https:\/\/discord(app)?\.com\/users\/(\d+)$/;
                if (user.match(userLinkRegex)) {
                    user = user.replace(userLinkRegex, "$2");
                } else if (user.match(userMentionRegex)) {
                    user = user.replace(userMentionRegex, "$1");
                }
                if (isNaN(Number(user))) {
                    throw new Error(
                        invalidTypeMsg(
                            TextCommandArgType.user_mention,
                            data[dataArgCounter].name,
                        ),
                    );
                }
                output[data[dataArgCounter].name] = user;
                break;
            case TextCommandArgType.string:
                let str = argContent;
                output[data[dataArgCounter].name] = str;
                break;
        }
        dataArgCounter++;
    }

    if (dataArgCounter < data.length) {
        if (data[dataArgCounter].required) {
            throw new Error(
                `Arguments missing! expected ${data.length} argument(s), found ${dataArgCounter} argument(s) instead.\n${parseOutputArgs()}\n${underflowArgs()}`,
            );
        }
    }

    return output;
}

/**
 * The Command Preprocessor is in charge of registering commands and executing them if they meet the right conditions.
 */
export default class CommandPreprocessor {
    public slashCommands = new Map<string, SlashCommand>();
    public textCommands = new Map<string, TextCommand>();

    constructor() {}

    /**
     * Fetches the slash commands from their respective folder.
     */
    getSlashCommands(services: Services): Promise<void> {
        return new Promise<void>((resolve, reject) => {
            readdir(`${__dirname}/slash`)
                .then((files) => files.filter((file) => file.endsWith(".js")))
                .then(async (commandsDir) => {
                    for (const commandFile of commandsDir) {
                        const command: SlashCommand = new (
                            await import(`${__dirname}/slash/${commandFile}`)
                        ).default();
                        if ("data" in command && "execute" in command) {
                            this.slashCommands.set(command.data.name, command);
                        } else {
                            logger.warning(
                                "Attempted to add slash command",
                                command,
                                "but it is missing either the data property or the execute function. Skipping command...",
                            );
                        }
                    }
                    resolve();
                })
                .catch(async (error) => {
                    logger.error(
                        "Encountered an error when trying to get slash commands directory. See error below.\n",
                        error,
                        "\n",
                        error.stack,
                    );
                    await services.pager.sendCrash(
                        error,
                        "Get slash commands",
                        services.state.state.pagedUsers,
                    );
                    process.exit(1);
                });
        });
    }

    /**
     * Fetches the text command from their respective folder.
     */
    getTextCommands(services: Services) {
        readdir(`${__dirname}/text`)
            .then((files) => files.filter((file) => file.endsWith(".js")))
            .then(async (commandsDir) => {
                for (const commandFile of commandsDir) {
                    const command: TextCommand = new (
                        await import(`${__dirname}/text/${commandFile}`)
                    ).default();

                    if ("data" in command && "execute" in command) {
                        this.textCommands.set(command.data.name, command);
                    } else {
                        logger.warning(
                            "Attempted to add text command",
                            commandFile,
                            "but it is missing either the data property or the execute function. Skipping command...",
                        );
                    }
                }
            })
            .catch(async (error) => {
                logger.error(
                    "Encountered an error when trying to get text commands directory.\n",
                    error,
                    "\n",
                    error.stack,
                );
                await services.pager.sendCrash(
                    error,
                    "Get text commands",
                    services.state.state.pagedUsers,
                );
                process.exit(1);
            });
    }

    /**
     * Registers the slash commands globally with Discord.
     * If the DEVELOPMENT_GUILD environment variable is defined, commands will be registered as guild commands instead.
     * @param client The Discord client to register the commands on.
     */
    async registerSlashCommands(client: Client, services: Services) {
        const commands = [];

        this.slashCommands.forEach((command) => {
            commands.push(command.data.toJSON());
        });

        const rest = new REST().setToken(client.token);

        if (process.env.DEVELOPMENT_GUILD != undefined) {
            try {
                try {
                    await rest.put(Routes.applicationCommands(client.user.id), {
                        body: [],
                    });
                } catch (error) {
                    logger.warning(
                        "Encountered an error while trying to unregister all global commands.\n",
                        error,
                        "\n",
                        error.stack,
                    );
                }

                const data = await rest.put(
                    Routes.applicationGuildCommands(
                        client.user.id,
                        process.env.DEVELOPMENT_GUILD as string,
                    ),
                    { body: commands },
                );

                logger.command(
                    "Registered",
                    commands.length.toString(),
                    "slash commands in guild id",
                    process.env.DEVELOPMENT_GUILD as string,
                );
            } catch (error) {
                logger.error(
                    "Encountered an error while trying to register all slash commands as guild commands.\n",
                    error,
                    "\n",
                    error.stack,
                );
                await services.pager.sendError(
                    error,
                    "Trying to register all slash commands as guild commands.",
                    services.state.state.pagedUsers,
                );
            }
        } else {
            try {
                const data = await rest.put(
                    Routes.applicationCommands(client.user.id),
                    { body: commands },
                );

                logger.command(
                    "Registered",
                    commands.length.toString(),
                    "slash commands globally",
                );
            } catch (error) {
                logger.error(
                    "Encountered an error while trying to register all slash commands as global commands.\n",
                    error,
                    "\n",
                    error.stack,
                );
                await services.pager.sendError(
                    error,
                    "Trying to register all slash commands as global commands.",
                    services.state.state.pagedUsers,
                );
            }
        }
    }

    /**
     * Handles processing of text commands, including prefix detection, command detection, and permission and environment checks.
     * This code is written to allow text commands to be more than 1 word, as well as the prefix.
     * This way, a command such as "okay bilby, ban user" is a valid command and prefix combination.
     * @param message The message received from Discord.
     */
    async onTextCommandPreprocess(message: Message, services: Services) {
        if (!isTHHorDevServer(message.guildId ?? "")) return;

        let content = stripCommandPrefix(
            message.content,
            message.client.user.id,
        );
        if (content === null) return;
        let commandName = [...this.textCommands.keys()].find((key) => {
            let regex = new RegExp(`^${key}(\\s+|$)`, "i");
            return regex.test(content);
        });

        if (commandName === undefined) return; // The above find function didn't find a command.
        let command = this.textCommands.get(commandName);

        let rawArgs = content.replace(commandName, "").trim(); // Args splitting while respecting both prefix and command length.
        let args = {};

        try {
            if (!command)
                throw new ReferenceError(
                    `Text command ${commandName} does not exist.`,
                );

            // Permission and environment checks
            // Environment checks
            if (
                !command.data.allowedInDMs &&
                [ChannelType.DM, ChannelType.GroupDM].includes(
                    message.channel.type,
                )
            )
                return;

            // Explicitly check for member null (e.g., in DMs)
            if (!message.member) {
                await message.reply(
                    "This command cannot be used in DMs or without a valid member context.",
                );
                return;
            }

            try {
                args = parseTextArgs(command.data.arguments, rawArgs);
            } catch (e) {
                await message.reply(`${e}`);
                return;
            }

            if (canExecuteCommand(command, message.member))
                await command.execute(message, args, services);
        } catch (error) {
            logger.error(
                "Encountered an error while trying to execute the",
                commandName,
                "text command.\n",
                error,
                "\n",
                error.stack,
            );
            await services.pager.sendError(
                error,
                "Trying to execute the " +
                    commandName +
                    " text command. See message " +
                    message.url,
                services.state.state.pagedUsers,
                { message, args },
            );
            await message.reply(
                "Whoops! Seems like something went wrong while processing your request. Please try again.",
            );
        }
    }

    /**
     * Handles processing of slash commands.
     * @param interaction The BaseInteraction received from Discord.
     */
    async onSlashCommandPreprocess(
        interaction: BaseInteraction,
        services: Services,
    ) {
        if (!interaction.isChatInputCommand()) return;
        if (!isTHHorDevServer(interaction.guildId)) {
            await interaction.reply({
                content:
                    "Hello. If you are seeing this message, then you probably have invited this bot to your private server to try and use it. While we don't have any rules about this, we also do not recommend this, as the bot was designed to work for The Heeler House Discord Server. Because of that, all functionality of the bot will not work outside of THH.\n\nThis is **not an error**. **Do not** contact the bot developers or THH staff about this.",
                ephemeral: false,
            });
            return;
        }

        const blacklist =
            await services.database.collections.commandBlacklist.findOne({
                user: interaction.user.id,
            });

        if (
            blacklist &&
            Array.isArray(blacklist["command"]) &&
            blacklist["command"].includes(interaction.commandName)
        ) {
            await interaction.reply({
                content:
                    "Sorry, but you have been blocked from running this command.",
                ephemeral: true,
            });
            return;
        }

        const command = this.slashCommands.get(interaction.commandName);

        try {
            if (!command)
                throw new ReferenceError(
                    `Slash command ${interaction.commandName} does not exist.`,
                );

            await command.execute(interaction, services);
        } catch (error) {
            logger.error(
                "Encountered an error while trying to execute the",
                interaction.commandName,
                "slash command.\n",
                error.stack,
            );
            await services.pager.sendError(
                error,
                "Trying to execute the " +
                    interaction.commandName +
                    " slash command.",
                services.state.state.pagedUsers,
                { interaction },
            );

            try {
                if (interaction.replied || interaction.deferred) {
                    await interaction.followUp({
                        content:
                            "Whoops! Seems like something went wrong while processing your request. Please try again.",
                        ephemeral: true,
                    });
                } else {
                    await interaction.reply({
                        content:
                            "Whoops! Seems like something went wrong while processing your request. Please try again.",
                        ephemeral: true,
                    });
                }
            } catch (innerError) {
                logger.error(
                    'Failure in sending "something gone wrong" message.',
                    innerError,
                );
            }
        }
    }

    /**
     * Handles processing of slash command autocomplete.
     * @param interaction The BaseInteraction received from Discord.
     */
    async onSlashAutocompletePreprocess(
        interaction: BaseInteraction,
        services: Services,
    ) {
        if (!interaction.isAutocomplete()) return;

        const command = this.slashCommands.get(interaction.commandName);

        try {
            if (!command)
                throw new ReferenceError(
                    `Slash command ${interaction.commandName} does not exist.`,
                );

            await command.autocomplete(interaction, services);
        } catch (error) {
            logger.error(
                "Encountered an error while trying to autocomplete the",
                interaction.commandName,
                "slash command.\n",
                error,
                "\n",
                error.stack,
            );
            // Log the error for developer visibility, but avoid spamming users.
            logger.error(
                "Autocomplete error for command:",
                interaction.commandName,
                error,
                error.stack,
            );
            // Optionally, you could implement a deduplication mechanism here.
            await interaction.respond(
                [].map((choice) => ({ name: choice, value: choice })),
            );
        }
    }
}
