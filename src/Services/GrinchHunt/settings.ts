import { DEFAULT_CHANNELS, DEFAULTS, GRINCH, TUNING } from ".";

/** What staff can change while the hunt runs, with /grinchstaff settings. Saved in the event document. */
export type SettingValue = number | [number, number] | string[];

export interface Setting {
    key: string;
    label: string;
    unit: string;
    min: number;
    max: number;
    /** A "low to high" pair, picked from at random. */
    range?: boolean;
    /** Shown as a percentage, used as a fraction. */
    percent?: boolean;
    decimals?: boolean;
}

export const SETTINGS: Setting[] = [
    { key: "cooldownMin", label: "Snowball cooldown", unit: "min", min: 1, max: 60 },
    { key: "damage", label: "Snowball damage", unit: "", min: 10, max: 500, range: true },
    { key: "critChance", label: "Critical hit chance", unit: "%", min: 1, max: 50, percent: true },
    { key: "heistEveryMin", label: "Time between heists (acts 1 and 2)", unit: "min", min: 10, max: 360, range: true },
    { key: "heistEveryAct3Min", label: "Time between heists (act 3)", unit: "min", min: 10, max: 360, range: true },
    { key: "heistWindowMin", label: "Heist length", unit: "min", min: 1, max: 15, range: true },
    { key: "bigHeistWindowMin", label: "Big heist length", unit: "min", min: 3, max: 30, range: true },
    { key: "bigHeistChance", label: "Chance a heist is big", unit: "%", min: 0, max: 100, percent: true },
    { key: "heistNeeded", label: "Elves per heist, acts 1 and 2 (big: ×3)", unit: "elves", min: 2, max: 30 },
    { key: "heistNeededAct3", label: "Elves per heist, act 3 (big: ×3)", unit: "elves", min: 2, max: 30 },
    { key: "blizzardThrowers", label: "Throwers to start a blizzard", unit: "elves", min: 3, max: 30 },
    { key: "blizzardMin", label: "Blizzard length", unit: "min", min: 1, max: 20 },
    { key: "blizzardGapMin", label: "Gap between blizzards", unit: "min", min: 5, max: 240 },
    { key: "voteMin", label: "Vote length", unit: "min", min: 2, max: 60 },
    { key: "stunMaxMin", label: "Stun length (never ends before the vote)", unit: "min", min: 5, max: 120 },
    { key: "idleMin", label: "Quiet time before he heals", unit: "min", min: 5, max: 240 },
    { key: "regen", label: "Healing every 10 quiet minutes", unit: "%", min: 0, max: 2, percent: true, decimals: true },
];

type Tuning = typeof TUNING;

function read(s: Setting, from: Tuning): number | [number, number] {
    if (s.key === "damage") return [from.dmgMin, from.dmgMax];
    const v = from[s.key as keyof Tuning] as number | number[];
    if (Array.isArray(v)) return [v[0], v[1]];
    return s.percent ? Math.round(v * 10000) / 100 : v;
}

export const current = (s: Setting) => read(s, TUNING);
export const isChanged = (s: Setting) => String(read(s, TUNING)) !== String(read(s, DEFAULTS));

export function show(s: Setting, v: number | [number, number]) {
    const n = Array.isArray(v) ? (v[0] === v[1] ? `${v[0]}` : `${v[0]} to ${v[1]}`) : `${v}`;
    return `${n}${s.unit === "%" ? "%" : s.unit ? ` ${s.unit}` : ""}`;
}
export const showDefault = (s: Setting) => show(s, read(s, DEFAULTS));

/** Reads what staff typed. Returns the value, or a sentence saying what's wrong. "default" gives the default back. */
export function parse(s: Setting, input: string): number | [number, number] | string {
    const text = input.trim().toLowerCase();
    if (text === "default") return read(s, DEFAULTS);
    const limits = `between ${s.min} and ${s.max}${s.unit === "%" ? "%" : ""}`;
    const pair = text.match(/^(\d+(?:\.\d+)?)\s*(?:(?:-|–|to)\s*(\d+(?:\.\d+)?))?\s*(?:%|min|mins|minutes|elves)?$/);
    if (!pair || (pair[2] && !s.range)) return `**${s.label}** needs ${s.range ? "two numbers, like `5 to 10`" : "one number"}, ${limits}.`;
    const values = [Number(pair[1]), Number(pair[2] ?? pair[1])];
    if (!s.decimals && values.some(v => !Number.isInteger(v))) return `**${s.label}** needs whole numbers.`;
    if (values.some(v => v < s.min || v > s.max)) return `**${s.label}** has to be ${limits}.`;
    if (values[0] > values[1]) return `**${s.label}**: put the smaller number first.`;
    return s.range ? [values[0], values[1]] : values[0];
}

function write(s: Setting, v: number | [number, number]) {
    if (s.key === "damage") [TUNING.dmgMin, TUNING.dmgMax] = v as [number, number];
    else (TUNING as Record<string, unknown>)[s.key] = Array.isArray(v) ? [...v] : s.percent ? v / 100 : v;
}

/** Puts every setting to its saved value, or its default. Bad saved values are ignored. */
export function applySettings(saved: Record<string, SettingValue> = {}) {
    for (const s of SETTINGS) {
        const v = saved[s.key];
        const text = v === undefined ? "default" : Array.isArray(v) ? v.join(" to ") : String(v);
        const value = parse(s, text);
        write(s, typeof value === "string" ? read(s, DEFAULTS) : value);
    }
    const channels = saved.heistChannels as string[] | undefined;
    GRINCH.heistChannelIds = channels?.length ? [...channels] : [...DEFAULT_CHANNELS];
}
