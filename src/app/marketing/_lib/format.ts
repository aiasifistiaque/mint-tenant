/** Numbers, money and the business's clock, as the Marketing pages show them. */

export const num = (n: number) => (n || 0).toLocaleString('en-US');
export const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
export const people = (n: number) => plural(n, 'person', 'people');

const SIGNS: Record<string, string> = { BDT: '৳', USD: '$', INR: '₹', GBP: '£', EUR: '€' };
export const sign = (currency = '') => SIGNS[currency] || currency;
export const money = (n: number, currency = '') => `${SIGNS[currency] || (currency ? `${currency} ` : '')}${(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 })}`;

/** '৳120 and $3.40': sums in two currencies don't add up. */
export const moneys = (list: { currency: string; amount: number }[] = []) => listOf(list.map(m => money(m.amount, m.currency))) || money(0);

/** 'India, Nepal and Sri Lanka'. */
export const listOf = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] || '');

export const share = (part: number, of: number) => (of ? `${Math.round((part / of) * 1000) / 10}%` : '0%');

export const errorText = (e: any) => e?.data?.message || 'Something went wrong. Try again.';

/* ------------------------------------------------- the business's clock */

const fields = (at: number, tz: string) => {
	const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(at);
	return Object.fromEntries(parts.map(p => [p.type, p.value]));
};

/** An instant as the business's wall clock, '2026-12-30T18:30' — what a date and time input takes. */
export const toLocal = (at: string | number | Date, tz: string) => {
	const f = fields(new Date(at).getTime(), tz);
	return `${f.year}-${f.month}-${f.day}T${f.hour}:${f.minute}`;
};

/** …and back. */
export const fromLocal = (local: string, tz: string) => {
	const wall = Date.parse(`${local}:00Z`);
	const offset = (t: number) => Date.parse(`${toLocal(t, tz)}:00Z`) - Math.floor(t / 60000) * 60000;
	const guess = wall - offset(wall);
	return new Date(wall - offset(guess)).toISOString();
};

export const dayOf = (at: string | number | Date, tz: string) => toLocal(at, tz).slice(0, 10);
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** 'Wed 30 Dec, 6:30 pm', where the business is; the year only when it isn't this one. */
export const when = (at: string | number | Date | null | undefined, tz: string) => {
	if (!at) return '';
	const year = dayOf(at, tz).slice(0, 4) !== dayOf(Date.now(), tz).slice(0, 4);
	return `${new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', ...(year && { year: 'numeric' }) }).format(new Date(at)).replace(',', '')}, ${time(at, tz)}`;
};

export const time = (at: string | number | Date, tz: string) => new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(new Date(at)).replace(/\s/g, ' ').toLowerCase();

export const day = (at: string | number | Date | null | undefined, tz: string) => (at ? new Intl.DateTimeFormat('en-GB', { timeZone: tz, day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(at)) : '');

/** 9 → '9 am'. */
export const hour = (h: number) => `${h % 12 || 12} ${h < 12 || h === 24 ? 'am' : 'pm'}`;

/** When it'd really go out: that time, or when the sending hours next open. */
export const nextOpen = (local: string, rules: { from: number; to: number }) => {
	const h = Number(local.slice(11, 13));
	if (h >= rules.from && h < rules.to) return local;
	return `${h < rules.from ? local.slice(0, 10) : addDays(local.slice(0, 10), 1)}T${String(rules.from).padStart(2, '0')}:00`;
};

export const zones = (current?: string) => {
	const all: string[] = typeof (Intl as any).supportedValuesOf === 'function' ? (Intl as any).supportedValuesOf('timeZone') : ['Asia/Dhaka', 'Asia/Kolkata', 'Asia/Dubai', 'Europe/London', 'America/New_York'];
	return [...new Set([...(current ? [current] : []), ...all, 'UTC'])].sort().map(z => ({ value: z, label: z.replace(/_/g, ' ') }));
};
