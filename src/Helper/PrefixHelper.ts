/**
 * Text command prefix handling.
 *
 * Commands are invoked by mentioning the bot ("@Bot Bilby help"). Discord
 * delivers the content of messages that mention the bot even without the
 * privileged Message Content intent, so commands keep working regardless of
 * what intents the app holds. The legacy text prefix (PREFIX in .env) is
 * still accepted while staff move over, but it only works while the app has
 * the Message Content intent.
 */

let display = process.env.PREFIX ?? "";

/** Called once the bot is logged in, so help text shows the mention form. */
export function setPrefixDisplay(botName: string) {
    display = `@${botName} `;
}

/** The prefix to show users in help and error messages. */
export function prefixDisplay(): string {
    return display;
}

/**
 * If the message invokes a text command, returns its content with the prefix
 * removed; otherwise returns null.
 */
export function stripCommandPrefix(content: string, botId: string): string | null {
    const mention = content.match(new RegExp(`^<@!?${botId}>[\\s,]*`));
    if (mention) return content.slice(mention[0].length);

    const legacy = process.env.PREFIX;
    if (legacy && content.startsWith(legacy)) return content.slice(legacy.length);

    return null;
}
