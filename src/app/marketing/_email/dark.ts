/**
 * What a phone's dark mode does to an email (backend docs/marketing/EMAIL_SMS.md §23): each app does it its own way, and the
 * strongest turn every light colour dark and every dark one light. This is that, for a look before sending; nothing of it is sent.
 */

const turned = (r: number, g: number, b: number): [number, number, number] => {
	const [x, y, z] = [r, g, b].map(v => v / 255);
	const max = Math.max(x, y, z);
	const min = Math.min(x, y, z);
	const l = (max + min) / 2;
	const d = max - min;
	const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
	const h = !d ? 0 : max === x ? ((y - z) / d + 6) % 6 : max === y ? (z - x) / d + 2 : (x - y) / d + 4;
	// Not quite black, as the apps do.
	const to = 0.09 + (1 - l) * 0.87;
	const c = (1 - Math.abs(2 * to - 1)) * Math.min(1, s);
	const q = c * (1 - Math.abs((h % 2) - 1));
	const m = to - c / 2;
	const [i, j, k] = h < 1 ? [c, q, 0] : h < 2 ? [q, c, 0] : h < 3 ? [0, c, q] : h < 4 ? [0, q, c] : h < 5 ? [q, 0, c] : [c, 0, q];
	return [i, j, k].map(v => Math.round((v + m) * 255)) as [number, number, number];
};

const colors = (css: string) =>
	css
		// A picture's address can have a # in it.
		.split(/(url\([^)]*\))/)
		.map((part, i) =>
			i % 2
				? part
				: part
						.replace(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi, (_, h: string) => {
							const six = h.length === 3 ? [...h].map(c => c + c).join('') : h;
							const [r, g, b] = [0, 2, 4].map(n => parseInt(six.slice(n, n + 2), 16));
							return `#${turned(r, g, b).map(v => v.toString(16).padStart(2, '0')).join('')}`;
						})
						.replace(/rgba\((\d+),(\d+),(\d+),/g, (_, r, g, b) => `rgba(${turned(+r, +g, +b).join(',')},`)
		)
		.join('');

export const darkened = (html: string) => html.replace(/\b(style|bgcolor)="([^"]*)"/g, (_, name, value) => `${name}="${colors(value)}"`);
