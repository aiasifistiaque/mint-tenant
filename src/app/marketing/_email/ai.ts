import { newId } from './store';
import { FONTS, type Brand } from './types';

/**
 * "Make it with your AI" (backend docs/marketing/EMAIL_SMS.md §23): words to paste into ChatGPT, Claude or Gemini that tell it
 * what an email here is made of (types.ts), and its answer read back. Mint itself asks no AI.
 */

export const promptFor = (brand: Brand, wish: string, words: string) => `You write marketing emails. Make one for ${brand.name || 'my business'}${brand.website ? ` (${brand.website})` : ''}.

What it's about: ${wish.trim() || '[say what the email is about, who gets it and what they should do]'}
${words ? `\nThe email as it is now, to make better. Keep what's true in it:\n${words}\n` : ''}
Answer with one JSON object and nothing else, in this form:
{"subject": "...", "preview": "the line an inbox shows after the subject", "design": {"version": 1, "settings": {}, "rows": [ROW, ROW]}}

ROW is {"layout": "1", "columns": [{"blocks": [BLOCK, BLOCK]}]}
- layout: "1", "1-1", "1-2", "2-1", "1-1-1", "1-3", "3-1" or "1-1-1-1", with one entry in columns for each part.
- a row may also have: "background" (a colour), "padding": [top and bottom, left and right] in pixels, "middle": true, "reverse": true (on a phone the last column comes first).
- a column may also have "background", "radius" and "padding": it's then a card.

BLOCK is one of:
{"type":"header"}  the logo bar: first
{"type":"heading","text":"...","level":1}  level 1, 2 or 3; may have "size", "color", "align"
{"type":"text","html":"<p>...</p>"}  only p, br, strong, em, u, a href, ul, ol and li; may have "size", "color", "align"
{"type":"button","label":"...","href":"https://..."}  may have "wide":true, "outline":true, "size":"s", "m" or "l"
{"type":"image","alt":"what the picture should show"}  leave "src" out: I'll choose the picture
{"type":"points","items":[{"icon":"one emoji","title":"...","text":"..."}]}  "numbers":true for steps
{"type":"table","head":true,"ends":true,"rows":[["What","Price"],["...","..."]]}
{"type":"coupon","code":"...","text":"...","note":"..."}
{"type":"quote","text":"...","by":"..."}
{"type":"countdown","until":"2027-01-31T18:00:00+06:00","text":"..."}
{"type":"menu","links":[{"label":"...","href":"https://..."}]}
{"type":"products","items":[],"columns":2}  leave items empty: I'll choose the products
{"type":"divider"}   {"type":"space","height":24}
{"type":"footer"}  last

Rules:
- Colours are "brand" (ours), "soft" (a light tint of it), "onBrand" (readable on it) or like "#1f2937". Use "brand" and "soft" first.
- Fonts come from our brand. To change them: "settings": {"font": one of ${Object.keys(FONTS).join(', ')}, "headingFont": the same}.
- Greet people with {{firstName|there}}: the word after | is for those whose name we don't know.
- Short words, short paragraphs, one thing to do. The subject under 50 letters.
- Don't make up prices, codes, dates, addresses or what customers said. Put what you don't know in [square brackets].`;

/** The JSON in an AI's answer, whatever it wrote around it, with ids for its parts; null when there's none. */
export const answerIn = (text: string): { design: any; subject: string; preview: string } | null => {
	const from = text.indexOf('{');
	const to = text.lastIndexOf('}');
	if (from < 0 || to < from) return null;
	let got: any;
	try {
		got = JSON.parse(text.slice(from, to + 1));
	} catch {
		try {
			// Chats like to turn straight quotes into curly ones, and to leave a comma behind.
			got = JSON.parse(text.slice(from, to + 1).replace(/[“”]/g, '"').replace(/,\s*([\]}])/g, '$1'));
		} catch {
			return null;
		}
	}
	const design = Array.isArray(got?.rows) ? got : got?.design;
	if (!Array.isArray(design?.rows)) return null;
	const named = (list: any, change: (x: any) => any = x => x) => (Array.isArray(list) ? list.map(x => (x && typeof x === 'object' ? { ...change(x), id: newId() } : x)) : list);
	const rows = named(design.rows, r => ({ ...r, columns: Array.isArray(r.columns) ? r.columns.map((c: any) => (c && typeof c === 'object' ? { ...c, blocks: named(c.blocks) } : c)) : r.columns }));
	return { design: { version: 1, settings: design.settings || {}, rows }, subject: typeof got.subject === 'string' ? got.subject : '', preview: typeof got.preview === 'string' ? got.preview : '' };
};
