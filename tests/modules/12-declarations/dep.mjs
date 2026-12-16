export class Klass { hi() { return "klass"; } }
export async function af() { return 7; }
export function* gen() { yield 1; yield 2; }
export const { p, q: r } = { p: 1, q: 2 };
export var vv = 3;
export let live = 0;
export function bumpLive() { live++; }
const secret = "s";
export { secret as "strange name" };
export default class { who() { return "anon-class"; } }
