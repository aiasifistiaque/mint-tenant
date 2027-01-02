import type { OwnSms, OwnSmsPart, OwnSmsRole } from '@/components/library/store/services/marketingApi';

/**
 * Reads the example on an SMS company's API page (a web address, or a curl command) into the fields of set-up's form
 * (backend docs/marketing/EMAIL_SMS.md §22, ES-16). What goes in each is guessed from its name; the person checks it.
 */

export type OwnDraft = Omit<OwnSms, 'yes' | 'parts'> & { parts: OwnSmsPart[] };

let n = 0;
/** Tells rows apart on the screen; the server gives a saved field its own id. */
export const newPart = (p: Partial<OwnSmsPart> = {}): OwnSmsPart => ({ id: `new${++n}`, in: 'body', name: '', role: 'fixed', value: '', ...p });

export const blank = (): OwnDraft => ({ name: '', method: 'POST', url: '', body: 'form', numbers: 'plain', parts: [newPart({ role: 'key' }), newPart({ role: 'to' }), newPart({ role: 'text' }), newPart({ role: 'sender' })] });

const last = (name: string) =>
	name
		.replace(/\[\d*\]/g, '')
		.split('.')
		.pop() || name;

const ROLES: [OwnSmsRole, RegExp][] = [
	['id', /^(csms_?id|client_?(ref|reference|id)|reference_?id|request_?id|uuid|unique_?id|ref|reference|transaction_?id)$/i],
	['key', /(api_?key|auth|token|secret|pass(word|wd)?$|signature|^key$|^apikey$)/i],
	['to', /^(to|numbers?|mobiles?|mobile_?(no|number)|msisdn|phones?|phone_?(no|number)|recipients?|contacts?|dest(ination)?s?|receivers?|gsm|cell)$/i],
	['text', /^(message|msg|text|sms|body|content|sms_?text|message_?(text|body)|sms_?body|messages?)$/i],
	['sender', /^(from|sender(_?id|_?name)?|sid|mask(ing)?|source|src|originator|cli|brand)$/i],
];
const roleOf = (name: string): OwnSmsRole => ROLES.find(([, re]) => re.test(last(name)))?.[0] || 'fixed';

/** YOUR_API_KEY, {token}, <key>, xxxx, ****: a place to fill in, not a value. */
const isPlace = (v: string) => !v.trim() || /[<>{}[\]]|\*{3}|x{4,}|\.{3}|your|api[_ -]?key|token$|secret$|password$|sender ?id|example|demo/i.test(v.replace(/^(Bearer|Basic|Token|Key)\s+/i, ''));

/** One guess a role: a second "number" is something else. */
const settle = (parts: OwnSmsPart[]) => {
	const seen = new Set<string>();
	return parts.map(p => {
		if (!['to', 'text', 'sender'].includes(p.role)) return p;
		if (seen.has(p.role)) return { ...p, role: 'fixed' as const };
		seen.add(p.role);
		return p;
	});
};

const words = (s: string): string[] => {
	const out: string[] = [];
	let cur = '';
	let has = false;
	let quote = '';
	for (let i = 0; i < s.length; i++) {
		const c = s[i];
		if (quote) {
			if (c === quote) quote = '';
			else if (c === '\\' && quote === '"' && /["\\$`]/.test(s[i + 1] || '')) cur += s[++i];
			else cur += c;
		} else if (c === '"' || c === "'") {
			quote = c;
			has = true;
		} else if (c === '\\' && /\s/.test(s[i + 1] || '')) i++;
		else if (/\s/.test(c)) {
			if (cur || has) out.push(cur);
			cur = '';
			has = false;
		} else cur += c;
	}
	if (cur || has) out.push(cur);
	return out;
};

const decoded = (s: string) => {
	try {
		return decodeURIComponent(s.replace(/\+(?=\D)/g, ' '));
	} catch {
		return s;
	}
};
const pairsOf = (s: string): [string, string][] =>
	s
		.split('&')
		.filter(Boolean)
		.map(x => {
			const i = x.indexOf('=');
			return i < 0 ? [decoded(x), ''] : [decoded(x.slice(0, i)), decoded(x.slice(i + 1))];
		});
const leavesOf = (v: any, name = ''): [string, string, boolean][] =>
	Array.isArray(v)
		? v.slice(0, 1).flatMap(x => leavesOf(x, `${name}[0]`))
		: v && typeof v === 'object'
			? Object.entries(v).flatMap(([k, x]) => leavesOf(x, name ? `${name}.${k}` : k))
			: [[name, v === null ? '' : String(v), typeof v === 'number' || typeof v === 'boolean']];
const jsonIn = (s: string): any => {
	const [from, to] = [s.search(/[[{]/), Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'))];
	if (from < 0 || to <= from) return undefined;
	try {
		const v = JSON.parse(s.slice(from, to + 1));
		return v && typeof v === 'object' ? v : undefined;
	} catch {
		return undefined;
	}
};

/** null when there's no web address in it. */
export const readExample = (example: string): Pick<OwnDraft, 'method' | 'url' | 'body' | 'numbers' | 'parts'> | null => {
	const text = example.trim().replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
	const found = text.match(/https?:\/\/[^\s'"`\\]+/i)?.[0];
	if (!found) return null;
	const q = found.indexOf('?');
	const url = (q < 0 ? found : found.slice(0, q)).replace(/^http:/i, 'https:').replace(/[),;]+$/, '');
	const parts: OwnSmsPart[] = [];
	const add = (where: OwnSmsPart['in'], name: string, value: string, raw = false) => name && parts.push(newPart({ in: where, name, role: roleOf(name), value, ...(raw && { raw: true }) }));
	if (q >= 0) for (const [k, v] of pairsOf(found.slice(q + 1).split('#')[0])) add('query', k, v);

	let method: OwnDraft['method'] | '' = '';
	let json: any;
	const form: [string, string][] = [];
	if (/^\s*(\$\s*)?curl\b/i.test(text)) {
		const w = words(text);
		for (let i = 1; i < w.length; i++) {
			const at = w[i].match(/^(--[\w-]+)=(.*)$/s);
			const flag = at ? at[1] : w[i];
			const value = () => (at ? at[2] : w[++i] || '');
			if (flag === '-X' || flag === '--request') method = /get/i.test(value()) ? 'GET' : 'POST';
			else if (flag === '-G' || flag === '--get') method = 'GET';
			else if (flag === '-H' || flag === '--header') {
				const [, k, v] = value().match(/^([^:]+):\s*(.*)$/s) || [];
				if (k && !/^(content-type|accept|content-length|host|user-agent|cache-control|cookie)$/i.test(k)) add('header', k.trim(), v.trim());
			} else if (flag === '-u' || flag === '--user') {
				const v = value();
				add('header', 'Authorization', isPlace(v) ? '' : `Basic ${btoa(unescape(encodeURIComponent(v)))}`);
			} else if (/^(-d|--data(-raw|-binary|-urlencode)?|--json)$/.test(flag)) {
				const v = value();
				// Written as it is, so an & in it is part of the value.
				const one = flag === '--data-urlencode' && v.match(/^([^=]+)=(.*)$/s);
				if (one) {
					form.push([one[1], one[2]]);
					continue;
				}
				const j = /^\s*[[{]/.test(v) ? jsonIn(v) : undefined;
				if (j !== undefined) json = j;
				else if (!/^\s*[[{]/.test(v)) form.push(...pairsOf(v));
			} else if (/^(-F|--form(-string)?)$/.test(flag)) {
				const [, k, v] = value().match(/^([^=]+)=(.*)$/s) || [];
				if (k) form.push([k, v]);
			}
		}
	} else {
		if (/\bPOST\b/.test(text)) method = 'POST';
		json = jsonIn(text.replace(found, ''));
	}
	const where = method === 'GET' ? 'query' : 'body';
	if (json !== undefined) for (const [k, v, raw] of leavesOf(json)) add('body', k, v, raw);
	for (const [k, v] of form) add(where, k, v);
	const number = parts.find(p => p.role === 'to')?.value.trim() || '';
	return {
		method: method || (json !== undefined || form.length ? 'POST' : 'GET'),
		url,
		body: json !== undefined ? 'json' : 'form',
		numbers: number.startsWith('+') ? 'plus' : number.startsWith('0') ? 'local' : 'plain',
		// Only what they'd have to type anyway is kept: a key from the page's own example isn't theirs.
		parts: settle(parts).map(p => ({ ...p, value: p.role === 'fixed' ? p.value : p.role === 'key' || p.role === 'sender' ? (isPlace(p.value) ? '' : p.value) : '' })),
	};
};

/** How numbers can be written, as they look for someone in that country. */
export const numberWays = (dialCode: string) => {
	const dial = dialCode || '+880';
	const rest = dial === '+880' ? '1712345678' : '712345678';
	return [
		{ value: 'plain', label: `${dial.slice(1)}${rest}` },
		{ value: 'plus', label: `${dial}${rest}` },
		{ value: 'local', label: `0${rest}` },
		{ value: 'bare', label: rest },
	];
};
