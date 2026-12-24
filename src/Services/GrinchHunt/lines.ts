/*
 * Everything Grinch Bilby says on his own, plus the fallback riddles.
 * Edit freely: one line per trigger is picked at random.
 * Placeholders: {channel} {user} {target} {elf} {n} {option}.
 */

export const LINES = {
    huntStart: [
        "Oh, you want them back? Come and get them. Bring a coat. 🎁",
        "Snowballs? SNOWBALLS? That's your plan? Go on then. Try it.",
    ],
    crit: [
        "OW. Right in the hat.",
        "My EAR. You got my EAR.",
        "That one had ICE in it!",
    ],
    idle: [
        "Awfully quiet in here. I could get used to this.",
        "Is that it? Is the snowball war over? Did I win?",
        "Shh. Hear that? That's the sound of nobody saving Christmas.",
    ],
    blizzard: [
        "Who turned on the WEATHER?!",
        "Too many snowballs! TOO MANY SNOWBALLS!",
    ],
    rally: [
        "{elf} rang the sleigh bells and now EVERYONE'S throwing. Rude.",
    ],
    heistStart: [
        "Ooh, what a festive little channel {channel} is. Nobody's using all this cheer, right?",
        "Don't mind me, just borrowing some tinsel from {channel}. Forever.",
        "{channel} looks far too happy. Let me fix that.",
    ],
    heistFoiled: [
        "ACK. Fine. Keep it. It was crooked anyway.",
        "{n} elves?! That's cheating!",
    ],
    heistFailed: [
        "Too slow! It's mine now. I'm going to put it in my cave and NOT decorate it.",
        "Hah! Snoozers are losers, {channel}.",
    ],
    topicStolen: [
        "Nice channel topic. Mine now.",
    ],
    cheer: [
        "{user} gave {target} a mug of hot cocoa. Disgusting. Wholesome. Disgusting.",
        "{user} handed {target} some hot cocoa. Ugh, the FRIENDSHIP in here.",
    ],
    stun66: [
        "ARGHHH! You knocked it right out of my sack! I DROPPED THE PRIZE WINNER!",
    ],
    stun33: [
        "NOT AGAIN! Stop hitting the SACK! There goes the POEM CONTEST WINNER!",
    ],
    "vote:footprints": [
        "Footprints? You'll never follow my footprints. I'm extremely light on my feet.",
    ],
    "vote:trap": [
        "A cookie trap? Please. I'm far too clever for a… are those choc chip?",
    ],
    "vote:wake": [
        "Everyone's AWAKE?! It's the middle of the night!",
    ],
    "vote:sneak": [
        "Why is it so quiet? I don't like it when it's quiet.",
    ],
    riddle: [
        "Oops, dropped a note in the snow. Definitely not a clue. Don't read it.",
    ],
    cornered: [
        "You'll never get me up here! …Why are there so many of you. Why are you all holding snowballs.",
    ],
    finale: [
        "FINE! COME AND GET ME! I'm not scared of a few hundred… oh no.",
    ],
    defeat: [
        "This server is TOO CHEERFUL. I give up! Take your prizes. Take your Christmas. Take your silly little bilby back!",
    ],
    refuseStun: [
        "He's digging through the snow for what he dropped. Hold fire!",
    ],
    refuseCornered: [
        "He's cornered on the roof! The elves are getting ready…",
    ],
} satisfies Record<string, string[]>;

export type LineTrigger = keyof typeof LINES;

export function line(trigger: LineTrigger, vars: Record<string, string | number> = {}): string {
    const options = LINES[trigger];
    const picked = options[Math.floor(Math.random() * options.length)];
    return picked.replace(/\{(\w+)\}/g, (match, key) => key in vars ? String(vars[key]) : match);
}

/** Fallback riddles for the footprints act when staff don't post their own. */
export const RIDDLES: { question: string; answers: string[] }[] = [
    { question: "The more of me you make, the more you leave behind in the snow.", answers: ["footprint", "footstep", "track"] },
    { question: "I'm hung up with care but I've only got one foot.", answers: ["stocking", "christmas stocking"] },
    { question: "I've got needles but I never sew, and lights but I'm never switched on at the wall.", answers: ["christmas tree", "tree"] },
    { question: "You pull me at dinner, I go bang, and there's a paper crown inside.", answers: ["cracker", "christmas cracker", "bon bon", "bonbon"] },
    { question: "I fall from the sky without getting hurt. Six points, and no two of us are the same.", answers: ["snowflake", "snow flake"] },
    { question: "Coal for eyes, a carrot for a nose, and I'm gone as soon as the sun comes out.", answers: ["snowman", "snow man"] },
    { question: "I've got a very long list and a very short deadline, and I only work one night a year.", answers: ["santa", "santa claus", "father christmas", "saint nick"] },
];

/** Lowercase, strip punctuation and a leading article, trim a plural "s". */
export function normaliseAnswer(answer: string): string {
    let a = answer.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
    a = a.replace(/^(a|an|the) /, "");
    if (a.length > 3 && a.endsWith("s")) a = a.slice(0, -1);
    return a;
}

export function isCorrect(answer: string, accepted: string[]): boolean {
    const given = normaliseAnswer(answer);
    return accepted.some(a => normaliseAnswer(a) === given);
}
