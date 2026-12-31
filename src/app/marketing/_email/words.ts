/**
 * Words typed on the design (canvas.tsx) and what's kept of them: only the tags the backend keeps (marketing/email/clean.ts,
 * which cleans them again), with a person's details shown as chips instead of {{firstName|there}}.
 */

export type Detail = { key: string; label: string };
export const DETAILS: Detail[] = [
	{ key: 'firstName', label: 'First name' },
	{ key: 'name', label: 'Full name' },
	{ key: 'email', label: 'Email' },
	{ key: 'phone', label: 'Phone' },
];
const TAG = /\{\{([^{}|<>]{1,80})(?:\|([^{}<>]{0,200}))?\}\}/;

const KEEP: Record<string, string> = { b: 'strong', strong: 'strong', i: 'em', em: 'em', u: 'u', s: 's', strike: 's', del: 's', a: 'a', ul: 'ul', ol: 'ol', li: 'li', p: 'p', div: 'p', h1: 'p', h2: 'p', h3: 'p', h4: 'p', blockquote: 'p', br: 'br', span: 'span', font: 'span' };
const SKIP = new Set(['script', 'style', 'head', 'title', 'meta', 'link', 'svg', 'img', 'iframe', 'object', 'button', 'input', 'select', 'textarea']);

const escText = (v: string) => v.replace(/\u200b/g, '').replace(/\u00a0/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A web address as it's kept, or undefined: the backend's cleanLink. */
export const tidyLink = (raw: string): string | undefined => {
	let s = (raw || '').trim();
	if (!s || s.length > 2000 || /[\s<>"]/.test(s) || s.includes('{{')) return undefined;
	if (/^[^@/\s:]+@[^@/\s:]+\.[a-z]{2,}$/i.test(s)) s = `mailto:${s}`;
	if (/^[\w-]+(\.[\w-]+)+([/?#:]|$)/.test(s) && !/^\w+:(?!\d)/.test(s)) s = `https://${s}`;
	try {
		const url = new URL(s);
		if (url.protocol === 'mailto:' || url.protocol === 'tel:') return url.pathname ? url.href : undefined;
		if ((url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.') && !url.username) return url.href;
	} catch {
		// not an address
	}
	return undefined;
};

const hex = (v: string): string => {
	const rgb = v.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
	if (rgb) return `#${rgb.slice(1, 4).map(n => Number(n).toString(16).padStart(2, '0')).join('')}`;
	return /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : '';
};

const isBlock = (n: Node) => ['p', 'ul', 'ol'].includes(KEEP[n.nodeName.toLowerCase()] || '');

/** `colors`: false for what's pasted, which takes the email's own look. */
const write = (nodes: Iterable<Node>, within: '' | 'words' | 'list', colors: boolean): string => {
	let out = '';
	for (const n of nodes) {
		if (n.nodeType === 3) out += within === 'list' ? '' : escText(n.nodeValue || '');
		if (n.nodeType !== 1) continue;
		const el = n as HTMLElement;
		const name = el.nodeName.toLowerCase();
		if (SKIP.has(name)) continue;
		if (el.dataset?.tag) {
			out += escText(el.dataset.tag);
			continue;
		}
		const tag = KEEP[name];
		const inner = (as = within) => write(el.childNodes, as, colors);
		if (tag === 'br') out += '<br>';
		else if (!tag) out += inner();
		else if (tag === 'p') out += within ? `${out ? '<br>' : ''}${inner()}` : [...el.childNodes].some(isBlock) ? loose(el.childNodes, colors) : `<p>${inner('words')}</p>`;
		else if (tag === 'ul' || tag === 'ol') out += `<${tag}>${inner('list')}</${tag}>`;
		else if (tag === 'li') out += within === 'list' ? `<li>${inner('words')}</li>` : inner();
		else if (tag === 'a') {
			const href = tidyLink(el.getAttribute('href') || '');
			// A colour picked for a whole link lands on the link itself.
			const color = colors ? hex(el.style.color) : '';
			const words = color ? `<span style="color:${color}">${inner()}</span>` : inner();
			out += href && words.trim() ? `<a href="${escAttr(href)}">${words}</a>` : words;
		} else if (tag === 'span') {
			const color = colors ? hex(el.style.color || el.getAttribute('color') || '') : '';
			out += color ? `<span style="color:${color}">${inner()}</span>` : inner();
		} else {
			const words = inner();
			out += words ? `<${tag}>${words}</${tag}>` : '';
		}
	}
	return out;
};

/** Words at the top level go in a paragraph. */
const loose = (nodes: Iterable<Node>, colors: boolean) => {
	let out = '';
	let line: Node[] = [];
	const flush = () => {
		const words = write(line, 'words', colors);
		if (words.replace(/<br>/g, '').trim()) out += `<p>${words}</p>`;
		line = [];
	};
	for (const n of nodes) {
		if (isBlock(n)) {
			flush();
			out += write([n], '', colors);
		} else line.push(n);
	}
	flush();
	return out;
};

/** What's typed in a text block, as it's kept; '' when there's nothing. */
export const wordsOf = (el: HTMLElement): string => {
	const html = loose(el.childNodes, true)
		// An empty line is one, not a paragraph with a break and a gap.
		.replace(/<p>(?:\s|<br>)*<\/p>/g, '<p><br></p>')
		.replace(/<br><\/(p|li)>/g, (m, t, at, all) => (all.slice(0, at).endsWith(`<${t}>`) ? m : `</${t}>`));
	return /[^\s]/.test(html.replace(/<[^>]+>/g, '')) ? html.replace(/^(<p><br><\/p>)+|(<p><br><\/p>)+$/g, '') : '';
};

/** …and in one that's only words (a heading, a button). */
export const plainOf = (el: HTMLElement): string => {
	let out = '';
	const walk = (nodes: Iterable<Node>) => {
		for (const n of nodes) {
			if (n.nodeType === 3) out += (n.nodeValue || '').replace(/\u200b/g, '').replace(/\u00a0/g, ' ');
			if (n.nodeType !== 1) continue;
			const e = n as HTMLElement;
			if (e.dataset?.tag) out += e.dataset.tag;
			else if (e.nodeName === 'BR') out += '\n';
			else {
				if ((e.nodeName === 'DIV' || e.nodeName === 'P') && out && !out.endsWith('\n')) out += '\n';
				walk(e.childNodes);
			}
		}
	};
	walk(el.childNodes);
	return out.replace(/\n$/, '');
};

const escHtml = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** What's pasted, cleaned, in the email's own look. */
export const pasted = (html: string, text: string): string => {
	const clean = html ? loose(new DOMParser().parseFromString(html, 'text/html').body.childNodes, false).replace(/<p>(?:\s|<br>)*<\/p>/g, '') : '';
	const words =
		clean ||
		text
			.trim()
			.split(/\n\s*\n/)
			.map(p => `<p>${escHtml(p).replace(/\n/g, '<br>')}</p>`)
			.join('');
	// One paragraph goes into the line it's pasted in.
	return (words.match(/<p>/g) || []).length === 1 && /^<p>.*<\/p>$/s.test(words) ? words.slice(3, -4) : words;
};

/* --------------------------------------------------------------- chips */

export const chipOf = (doc: Document, key: string, otherwise: string, label: string) => {
	const chip = doc.createElement('span');
	chip.dataset.tag = `{{${key}${otherwise ? `|${otherwise}` : ''}}}`;
	chip.contentEditable = 'false';
	chip.textContent = label;
	return chip;
};

/** Every {{…}} in an element becomes a chip. */
export const showChips = (el: HTMLElement, details: Detail[]) => {
	const walker = el.ownerDocument.createTreeWalker(el, 4);
	const found: Text[] = [];
	while (walker.nextNode()) if (TAG.test(walker.currentNode.nodeValue || '')) found.push(walker.currentNode as Text);
	for (let node of found)
		for (let m = node.data.match(TAG); m; m = node.data.match(TAG)) {
			const rest = node.splitText(m.index!);
			node = rest.splitText(m[0].length);
			const key = m[1].trim();
			rest.replaceWith(chipOf(el.ownerDocument, key, m[2] || '', details.find(d => d.key === key)?.label || key));
		}
};

export const chipParts = (tag: string) => {
	const m = tag.match(TAG);
	return { key: m?.[1].trim() || '', otherwise: m?.[2] || '' };
};
