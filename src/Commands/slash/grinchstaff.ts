import {
    AttachmentBuilder,
    CacheType,
    ChannelType,
    ChatInputCommandInteraction,
    GuildMember,
    MessageFlags,
    PermissionFlagsBits,
    SlashCommandBuilder,
    TextChannel,
} from "discord.js";
import { Services } from "../../Services";
import SlashCommand from "../SlashCommand";
import { GRINCH, isStaffMember } from "../../Services/GrinchHunt";
import { LINES, LineTrigger, line } from "../../Services/GrinchHunt/lines";

const EST_OFFSET_H = 5; // December: EST is UTC−5.

/**
 * "HH:MM" (EST, next time it comes round), "YYYY-MM-DD HH:MM" (EST),
 * a Discord timestamp <t:…>, or Unix seconds.
 */
export function parseTime(input: string, now = Date.now()): Date | null {
    const s = input.trim();
    const discord = s.match(/^<t:(\d+)(:\w)?>$/);
    if (discord) return new Date(Number(discord[1]) * 1000);
    if (/^\d{9,11}$/.test(s)) return new Date(Number(s) * 1000);
    const full = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})$/);
    if (full) return new Date(Date.UTC(+full[1], +full[2] - 1, +full[3], +full[4] + EST_OFFSET_H, +full[5]));
    const hm = s.match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
    if (hm) {
        let h = +hm[1];
        if (hm[3]) h = (h % 12) + (hm[3].toLowerCase() === "pm" ? 12 : 0);
        const today = new Date(now - EST_OFFSET_H * 3600 * 1000); // EST wall clock, as UTC fields
        let t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate(), h + EST_OFFSET_H, +hm[2]);
        if (t <= now) t += 24 * 3600 * 1000;
        return new Date(t);
    }
    return null;
}

function parseMessageLink(link: string) {
    const m = link.match(/channels\/(\d+)\/(\d+)\/(\d+)/);
    return m ? { channelId: m[2], messageId: m[3] } : null;
}

// Grinch Hunt (Christmas 2026) staff controls. Temporary — remove after the event.
export default class GrinchStaffCommand extends SlashCommand {
    public data = (new SlashCommandBuilder()
        .setName("grinchstaff")
        .setDescription("STAFF: run the Grinch Hunt")
        .addSubcommand(s => s.setName("start").setDescription("Post the board and start the hunt")
            .addBooleanOption(o => o.setName("rehearsal").setDescription("Staff-only rehearsal (wipe it after with reset)")))
        .addSubcommand(s => s.setName("check").setDescription("Check Bilby has every permission the hunt needs (changes nothing)"))
        .addSubcommand(s => s.setName("status").setDescription("Where the hunt is at (staff only)"))
        .addSubcommand(s => s.setName("settings").setDescription("See and change the game settings live (staff only)"))
        .addSubcommand(s => s.setName("pause").setDescription("Freeze everything"))
        .addSubcommand(s => s.setName("resume").setDescription("Unfreeze"))
        .addSubcommand(s => s.setName("continue").setDescription("End the stun after posting the prize follow-up"))
        .addSubcommand(s => s.setName("say").setDescription("Make Grinch Bilby say something")
            .addStringOption(o => o.setName("message").setDescription("What he says").setRequired(true))
            .addChannelOption(o => o.setName("channel").setDescription("Where (default: the event channel)").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
            .addStringOption(o => o.setName("reply_to").setDescription("Message link to reply to"))
            .addAttachmentOption(o => o.setName("image").setDescription("An image to attach")))
        .addSubcommand(s => s.setName("react").setDescription("Make Grinch Bilby react to a message")
            .addStringOption(o => o.setName("message_link").setDescription("Message link").setRequired(true))
            .addStringOption(o => o.setName("emoji").setDescription("Emoji").setRequired(true)))
        .addSubcommand(s => s.setName("line").setDescription("Post one of his automatic lines")
            .addStringOption(o => o.setName("trigger").setDescription("Which line").setRequired(true)
                .addChoices(...(Object.keys(LINES) as LineTrigger[]).filter(k => !k.startsWith("refuse")).slice(0, 25).map(k => ({ name: k, value: k }))))
            .addChannelOption(o => o.setName("channel").setDescription("Where (default: the event channel)").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)))
        .addSubcommand(s => s.setName("rally").setDescription("Elf rally: start a blizzard now"))
        .addSubcommand(s => s.setName("heist").setDescription("Start a heist now")
            .addChannelOption(o => o.setName("channel").setDescription("Where (default: a busy raid channel)").addChannelTypes(ChannelType.GuildText))
            .addBooleanOption(o => o.setName("big").setDescription("Big heist: 5 to 10 minutes, needs 3× the elves (default: random)")))
        .addSubcommand(s => s.setName("riddle").setDescription("Post a riddle")
            .addStringOption(o => o.setName("question").setDescription("The riddle").setRequired(true))
            .addStringOption(o => o.setName("answers").setDescription("Accepted answers, separated by |").setRequired(true)))
        .addSubcommand(s => s.setName("waypoints").setDescription("When he should reach 66%, 33% and 1% (EST, e.g. 21:30, or 2026-12-25 09:00)")
            .addStringOption(o => o.setName("t66").setDescription("Icon contest beat"))
            .addStringOption(o => o.setName("t33").setDescription("Poem contest beat"))
            .addStringOption(o => o.setName("t1").setDescription("Cornered, just before the day 12 announcement")))
        .addSubcommand(s => s.setName("hp").setDescription("Change his health by hand")
            .addStringOption(o => o.setName("action").setDescription("What to do").setRequired(true)
                .addChoices({ name: "set", value: "set" }, { name: "damage", value: "damage" }, { name: "heal", value: "heal" }))
            .addIntegerOption(o => o.setName("amount").setDescription("Health points").setRequired(true).setMinValue(0)))
        .addSubcommand(s => s.setName("finale").setDescription("He's cornered: open the last stand"))
        .addSubcommand(s => s.setName("defeat").setDescription("End the fight now (emergency)"))
        .addSubcommand(s => s.setName("results").setDescription("Award winners, or the public summary")
            .addBooleanOption(o => o.setName("public").setDescription("Post the public summary in the event channel")))
        .addSubcommand(s => s.setName("participants").setDescription("Everyone who took part, as a file. Optionally give them the Christmas 2026 role")
            .addBooleanOption(o => o.setName("give_role").setDescription("Give every participant the Christmas 2026 role now")))
        .addSubcommand(s => s.setName("reset").setDescription("Wipe a rehearsal (or a finished hunt)"))
        // Hidden from regular members; the staff check below is the real gate.
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)) as SlashCommandBuilder;

    async execute(interaction: ChatInputCommandInteraction<CacheType>, services: Services) {
        const member = interaction.member instanceof GuildMember ? interaction.member : null;
        if (!isStaffMember(interaction.user.id, member)) {
            await interaction.reply({ content: "Only the elves can do that! 🧝", flags: MessageFlags.Ephemeral });
            return;
        }
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const grinch = services.grinch;
        const o = interaction.options;
        const done = (content: string) => interaction.editReply({ content, allowedMentions: { parse: [] } });

        switch (o.getSubcommand()) {
            case "start": return void await done(await grinch.start(!!o.getBoolean("rehearsal")));
            case "status": return void await done(grinch.status());
            case "settings": return void await interaction.editReply({ ...grinch.settingsPanel(), allowedMentions: { parse: [] } });
            case "pause": return void await done(await grinch.pause());
            case "resume": return void await done(await grinch.resume());
            case "continue": return void await done(await grinch.continueStun());
            case "rally": return void await done(await grinch.rally(member?.displayName ?? interaction.user.username));
            case "finale": return void await done(await grinch.finale());
            case "defeat": return void await done(await grinch.forceDefeat());
            case "reset": return void await done(await grinch.reset());

            case "say": {
                const channel = (o.getChannel("channel") ?? await interaction.client.channels.fetch(GRINCH.eventChannelId)) as TextChannel;
                const reply = o.getString("reply_to") ? parseMessageLink(o.getString("reply_to")) : null;
                const image = o.getAttachment("image");
                const sent = await channel.send({
                    content: o.getString("message", true),
                    files: image ? [{ attachment: image.url, name: image.name }] : [],
                    reply: reply ? { messageReference: reply.messageId, failIfNotExists: false } : undefined,
                    allowedMentions: { parse: ["users"] },
                }).catch(error => ({ error }));
                return void await done("error" in sent ? `Couldn't post: ${sent.error.message}` : `🦹 Posted: ${sent.url}`);
            }
            case "react": {
                const ref = parseMessageLink(o.getString("message_link", true));
                if (!ref) return void await done("That isn't a message link.");
                const channel = await interaction.client.channels.fetch(ref.channelId) as TextChannel;
                const ok = await channel.messages.fetch(ref.messageId).then(m => m.react(o.getString("emoji", true))).then(() => true).catch(() => false);
                return void await done(ok ? "🦹 Reacted." : "Couldn't react (bad link or emoji?).");
            }
            case "line": {
                const channel = (o.getChannel("channel") ?? await interaction.client.channels.fetch(GRINCH.eventChannelId)) as TextChannel;
                const text = line(o.getString("trigger", true) as LineTrigger, { channel: `<#${channel.id}>`, elf: "the elves", user: "someone", target: "someone", n: "all the" });
                const sent = await channel.send({ content: `**Grinch Bilby:** ${text}`, allowedMentions: { parse: [] } }).catch(() => null);
                return void await done(sent ? `🦹 Posted: ${sent.url}` : "Couldn't post.");
            }
            case "heist": return void await done(await grinch.forceHeist(o.getChannel("channel")?.id, o.getBoolean("big") ?? undefined));
            case "riddle": {
                const answers = o.getString("answers", true).split("|").map(a => a.trim()).filter(Boolean);
                if (!answers.length) return void await done("Give at least one answer.");
                return void await done(await grinch.staffRiddle(o.getString("question", true), answers));
            }
            case "waypoints": {
                const raw = [o.getString("t66"), o.getString("t33"), o.getString("t1")];
                const times = raw.map(r => r ? parseTime(r) : null);
                const bad = raw.find((r, i) => r && !times[i]);
                if (bad) return void await done(`I couldn't read "${bad}". Use 21:30, 9:00pm, 2026-12-25 09:00 (EST), or a Discord timestamp.`);
                return void await done(await grinch.setWaypoints(times));
            }
            case "hp": return void await done(await grinch.adjustHp(o.getString("action", true) as "set" | "damage" | "heal", o.getInteger("amount", true)));
            case "check": return void await done(await grinch.checkPermissions());
            case "participants": {
                const list = await grinch.participants();
                const file = new AttachmentBuilder(Buffer.from(
                    ["user_id,name,points", ...list.map(p => `${p.userId},"${String(p.name).replace(/"/g, "'")}",${p.points}`)].join("\n")), { name: "grinch-participants.csv" });
                const summary = `🧝 **${list.length}** people took part (threw, stopped a heist, voted, answered a riddle or gave cocoa).`;
                if (!o.getBoolean("give_role")) {
                    return void await interaction.editReply({ content: summary + "\nRun again with `give_role:true` to hand out the Christmas 2026 role.", files: [file] });
                }
                const patience = "With lots of people this can outlast this message (15 minutes). It keeps going: run it again to see how far it is.";
                await interaction.editReply({ content: `${summary}\n⏳ Giving out the role… ${patience}`, files: [file] });
                const r = await grinch.giveParticipantRole((n, total) => {
                    interaction.editReply({ content: `${summary}\n⏳ Giving out the role… ${n} of ${total} checked. ${patience}` }).catch(() => null);
                }).catch(error => ({ error: String(error?.message ?? error) }));
                // After 15 minutes Discord refuses the edit; the totals are in the bot log either way.
                const report = (content: string) => done(content).catch(() => null);
                if ("error" in r) return void await report(`${summary}\n❌ ${r.error}`);
                return void await report([
                    summary,
                    `✅ Role given to **${r.given}** · already had it **${r.already}** · left the server **${r.left}**`,
                    r.unchecked ? `⚠️ Discord didn't answer for **${r.unchecked}**. Run it again to catch them.` : null,
                    r.failed.length ? `❌ Couldn't give it to ${r.failed.length} (does Bilby have Manage Roles, and is his role above it?): ${r.failed.slice(0, 30).map(id => `\`${id}\``).join(" ")}` : null,
                ].filter(Boolean).join("\n"));
            }
            case "results": {
                const results = await grinch.results();
                if (o.getBoolean("public")) {
                    const channel = await interaction.client.channels.fetch(GRINCH.eventChannelId) as TextChannel;
                    await channel.send({ content: results.public, allowedMentions: { parse: [] } });
                    return void await done("📣 Posted the results.\n\n" + results.staff);
                }
                return void await done(results.public + "\n\n" + results.staff);
            }
        }
    }
}
