import { LAYOUTS, blocksOf, type Block, type BlockType, type Brand, type Column, type EmailDoc, type Layout, type Row } from './types';

/** What the designer changes, and every change it can make (backend docs/marketing/EMAIL_SMS.md E9, ES-12): plain functions from one design to the next, with undo. */

export type Mail = { name: string; subject: string; preview: string; design: EmailDoc };
export type Selection = { kind: 'block' | 'row'; id: string } | null;
export type State = {
	mail: Mail;
	past: Mail[];
	future: Mail[];
	selection: Selection;
	/** Goes up with every change: what saving compares. */
	revision: number;
	/** Typing in one place within a second is one step to undo. */
	merge?: string;
	at: number;
};
export type Action =
	| { type: 'change'; change: (m: Mail) => Mail; merge?: string; select?: Selection; at: number }
	| { type: 'select'; selection: Selection }
	| { type: 'load'; mail: Mail }
	| { type: 'undo' }
	| { type: 'redo' };

const STEPS = 60;
const TOGETHER_MS = 1000;

export const start = (mail: Mail): State => ({ mail, past: [], future: [], selection: null, revision: 0, at: 0 });

const still = (s: Selection, doc: EmailDoc): Selection => (s && (s.kind === 'row' ? doc.rows.some(r => r.id === s.id) : !!find(doc, s.id)) ? s : null);

export const reducer = (s: State, a: Action): State => {
	switch (a.type) {
		case 'select':
			return s.selection?.id === a.selection?.id && s.selection?.kind === a.selection?.kind ? s : { ...s, selection: a.selection, merge: undefined };
		case 'load':
			return { ...start(a.mail), selection: still(s.selection, a.mail.design) };
		case 'undo': {
			const mail = s.past[s.past.length - 1];
			return mail ? { ...s, mail, past: s.past.slice(0, -1), future: [s.mail, ...s.future], selection: still(s.selection, mail.design), revision: s.revision + 1, merge: undefined } : s;
		}
		case 'redo': {
			const [mail, ...future] = s.future;
			return mail ? { ...s, mail, past: [...s.past, s.mail], future, selection: still(s.selection, mail.design), revision: s.revision + 1, merge: undefined } : s;
		}
		case 'change': {
			const mail = a.change(s.mail);
			if (mail === s.mail) return a.select === undefined ? s : { ...s, selection: a.select };
			const same = !!a.merge && a.merge === s.merge && a.at - s.at < TOGETHER_MS;
			return {
				mail,
				past: same ? s.past : [...s.past, s.mail].slice(-STEPS),
				future: [],
				selection: a.select === undefined ? still(s.selection, mail.design) : a.select,
				revision: s.revision + 1,
				merge: a.merge,
				at: a.at,
			};
		}
	}
};

/* -------------------------------------------------------------- blocks */

export const newId = () => Math.random().toString(36).slice(2, 10);

/** A block as it's added; what it shows until it's filled in is draw.ts's sketch. */
export const newBlock = (type: BlockType, brand?: Brand): Block => {
	const id = newId();
	switch (type) {
		case 'text':
			return { id, type, html: '' };
		case 'image':
			return { id, type, alt: '' };
		case 'button':
			return { id, type, label: '', ...(brand?.website && { href: brand.website }) };
		case 'heading':
			return { id, type, text: '', level: 2 };
		case 'space':
			return { id, type, height: 24 };
		case 'gallery':
			return { id, type, images: [], columns: 3 };
		case 'quote':
			return { id, type, text: '' };
		case 'social':
			return { id, type, links: brand?.social || [] };
		case 'products':
			return { id, type, items: [], columns: 2 };
		case 'coupon':
			return { id, type, code: '' };
		case 'points':
			return { id, type, items: [{ icon: '✅', title: '' }, { icon: '✅', title: '' }, { icon: '✅', title: '' }] };
		case 'table':
			return { id, type, head: true, ends: true, rows: [['', ''], ['', ''], ['', '']] };
		case 'menu':
			return { id, type, links: ['', '', ''].map(label => ({ label, ...(brand?.website && { href: brand.website }) })) };
		case 'countdown': {
			// A week on, at six in the evening where they are.
			const until = new Date(Date.now() + 7 * 86_400_000);
			until.setHours(18, 0, 0, 0);
			return { id, type, until: until.toISOString() };
		}
		default:
			return { id, type } as Block;
	}
};

export const newRow = (blocks: Block[] = [], layout: Layout = '1'): Row => ({ id: newId(), layout, columns: LAYOUTS[layout].map((_, i) => ({ blocks: i ? [] : blocks })) });

/** Inside a column at a place, or in a row of its own. */
export type Target = { row: string; column: number; index: number } | { at: number };

export const find = (doc: EmailDoc, id: string) => {
	for (const [r, row] of doc.rows.entries())
		for (const [column, c] of row.columns.entries()) {
			const index = c.blocks.findIndex(b => b.id === id);
			if (index >= 0) return { row, r, column, index, block: c.blocks[index] };
		}
	return null;
};

const withRows = (doc: EmailDoc, rows: Row[]): EmailDoc => ({ ...doc, rows });
const inColumn = (doc: EmailDoc, row: string, column: number, change: (blocks: Block[]) => Block[]) =>
	withRows(doc, doc.rows.map(r => (r.id === row ? { ...r, columns: r.columns.map((c, i) => (i === column ? { ...c, blocks: change(c.blocks) } : c)) } : r)));

export const patchBlock = (doc: EmailDoc, id: string, patch: Record<string, any>): EmailDoc => {
	const hit = find(doc, id);
	return hit ? inColumn(doc, hit.row.id, hit.column, blocks => blocks.map(b => (b.id === id ? ({ ...b, ...patch } as Block) : b))) : doc;
};
export const patchColumn = (doc: EmailDoc, id: string, column: number, patch: Partial<Column>) =>
	withRows(doc, doc.rows.map(r => (r.id === id ? { ...r, columns: r.columns.map((c, i) => (i === column ? { ...c, ...patch } : c)) } : r)));
export const patchRow = (doc: EmailDoc, id: string, patch: Partial<Row>) => withRows(doc, doc.rows.map(r => (r.id === id ? { ...r, ...patch } : r)));

export const insert = (doc: EmailDoc, block: Block, to: Target): EmailDoc =>
	'at' in to ? withRows(doc, [...doc.rows.slice(0, to.at), newRow([block]), ...doc.rows.slice(to.at)]) : inColumn(doc, to.row, to.column, b => [...b.slice(0, to.index), block, ...b.slice(to.index)]);

const empty = (r: Row) => r.columns.every(c => !c.blocks.length);

/** Without a block; a row it leaves with nothing goes too. */
export const remove = (doc: EmailDoc, id: string): EmailDoc => {
	const hit = find(doc, id);
	if (!hit) return doc;
	const next = inColumn(doc, hit.row.id, hit.column, blocks => blocks.filter(b => b.id !== id));
	return withRows(next, next.rows.filter(r => r.id !== hit.row.id || !empty(r)));
};
export const removeRow = (doc: EmailDoc, id: string) => withRows(doc, doc.rows.filter(r => r.id !== id));

/** Moved to a place read off the design as it is now. */
export const move = (doc: EmailDoc, id: string, to: Target): EmailDoc => {
	const hit = find(doc, id);
	if (!hit) return doc;
	const alone = hit.row.columns.flatMap(c => c.blocks).length === 1;
	if ('at' in to) {
		if (alone && (to.at === hit.r || to.at === hit.r + 1)) return doc;
		return insert(remove(doc, id), hit.block, { at: alone && to.at > hit.r ? to.at - 1 : to.at });
	}
	const same = to.row === hit.row.id && to.column === hit.column;
	if (same && (to.index === hit.index || to.index === hit.index + 1)) return doc;
	const without = inColumn(doc, hit.row.id, hit.column, blocks => blocks.filter(b => b.id !== id));
	const placed = insert(without, hit.block, { ...to, index: same && to.index > hit.index ? to.index - 1 : to.index });
	return withRows(placed, placed.rows.filter(r => r.id !== hit.row.id || !empty(r)));
};
export const moveRow = (doc: EmailDoc, id: string, at: number): EmailDoc => {
	const from = doc.rows.findIndex(r => r.id === id);
	if (from < 0 || at === from || at === from + 1) return doc;
	const rest = doc.rows.filter(r => r.id !== id);
	const to = at > from ? at - 1 : at;
	return withRows(doc, [...rest.slice(0, to), doc.rows[from], ...rest.slice(to)]);
};

/** One place up (-1) or down (1): past its neighbour, else out of its section, else its whole section. */
export const nudge = (doc: EmailDoc, id: string, by: -1 | 1): EmailDoc => {
	const hit = find(doc, id);
	if (!hit) return doc;
	const { row, r, column, index } = hit;
	if (row.columns[column].blocks[index + by]) return move(doc, id, { row: row.id, column, index: by < 0 ? index - 1 : index + 2 });
	const alone = row.columns.flatMap(c => c.blocks).length === 1;
	if (alone) return r + by < 0 || r + by >= doc.rows.length ? doc : moveRow(doc, row.id, by < 0 ? r - 1 : r + 2);
	return move(doc, id, { at: by < 0 ? r : r + 1 });
};

/** A row with ids of its own: from another email, a ready section, the clipboard. */
export const freshRow = (row: Row): Row => ({ ...structuredClone(row), id: newId(), columns: row.columns.map(c => ({ ...structuredClone(c), blocks: c.blocks.map(copyOf) })) });
export const insertRows = (doc: EmailDoc, rows: Row[], at: number) => withRows(doc, [...doc.rows.slice(0, at), ...rows, ...doc.rows.slice(at)]);
export const copyOf = (b: Block): Block => ({ ...structuredClone(b), id: newId() });
export const copyBlock = (doc: EmailDoc, id: string): { doc: EmailDoc; id: string } => {
	const hit = find(doc, id);
	if (!hit || hit.block.type === 'footer') return { doc, id };
	const copy = copyOf(hit.block);
	return { doc: insert(doc, copy, { row: hit.row.id, column: hit.column, index: hit.index + 1 }), id: copy.id };
};
export const copyRow = (doc: EmailDoc, id: string): { doc: EmailDoc; id: string } => {
	const at = doc.rows.findIndex(r => r.id === id);
	const row = doc.rows[at];
	if (!row || row.columns.some(c => c.blocks.some(b => b.type === 'footer'))) return { doc, id };
	const copy = freshRow(row);
	return { doc: withRows(doc, [...doc.rows.slice(0, at + 1), copy, ...doc.rows.slice(at + 1)]), id: copy.id };
};

/** Other columns; what was in a column that's gone moves to the last one left. */
export const relayout = (doc: EmailDoc, id: string, layout: Layout) => {
	const n = LAYOUTS[layout].length;
	return withRows(doc, doc.rows.map(r => (r.id === id ? { ...r, layout, widths: undefined, columns: Array.from({ length: n }, (_, i) => ({ ...r.columns[i], blocks: i < n - 1 ? r.columns[i]?.blocks || [] : r.columns.slice(i).flatMap(c => c.blocks) })) } : r)));
};

/** Where a block goes when it's clicked, not dragged: behind what's selected; the logo on top, the footer last. */
export const placeFor = (doc: EmailDoc, type: BlockType | 'columns', s: Selection): Target => {
	const last = doc.rows.length;
	const footer = doc.rows.findIndex(r => r.columns.some(c => c.blocks.some(b => b.type === 'footer')));
	const end = footer >= 0 ? footer : last;
	if (type === 'header') return { at: 0 };
	if (type === 'footer') return { at: last };
	const hit = s?.kind === 'block' ? find(doc, s.id) : null;
	const r = s?.kind === 'row' ? doc.rows.findIndex(x => x.id === s.id) : hit ? hit.r : -1;
	if (r < 0) return { at: end };
	if (hit && type !== 'columns' && hit.block.type !== 'header' && hit.block.type !== 'footer') return { row: hit.row.id, column: hit.column, index: hit.index + 1 };
	const open = s?.kind === 'row' && type !== 'columns' ? doc.rows[r].columns.findIndex(c => !c.blocks.length) : -1;
	if (open >= 0) return { row: doc.rows[r].id, column: open, index: 0 };
	return { at: Math.min(r + 1, Math.max(end, 0)) };
};

export const hasFooter = (doc: EmailDoc) => blocksOf(doc).some(b => b.type === 'footer');

/** A design to start from, with ids of its own. */
export const freshCopy = (doc: EmailDoc): EmailDoc => ({ ...structuredClone(doc), rows: doc.rows.map(freshRow) });
export const blankDoc = (): EmailDoc => ({ version: 1, settings: {}, rows: [newRow([newBlock('header')]), newRow([newBlock('heading'), newBlock('text')]), newRow([newBlock('footer')])] });

/** Quick email (E8): the words, dressed by the brand. */
export type Quick = { heading: string; words: string; picture: string; alt: string; button: string; link: string };
export const quickDoc = (q: Quick): EmailDoc => {
	const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
	const html = q.words
		.trim()
		.split(/\n\s*\n/)
		.filter(Boolean)
		.map(p => `<p>${esc(p.trim()).replace(/\n/g, '<br>')}</p>`)
		.join('');
	const blocks: (Block | false)[] = [
		!!q.picture && { id: 'picture', type: 'image', src: q.picture, alt: q.alt },
		!!q.heading.trim() && { id: 'heading', type: 'heading', text: q.heading.trim(), level: 1 },
		{ id: 'words', type: 'text', html, size: 16 },
		!!q.button.trim() && { id: 'button', type: 'button', label: q.button.trim(), ...(q.link && { href: q.link }), align: 'left' },
	];
	const row = (id: string, b: Block[]): Row => ({ id, layout: '1', columns: [{ blocks: b }] });
	return { version: 1, settings: {}, rows: [row('top', [{ id: 'logo', type: 'header' }]), row('body', blocks.filter(Boolean) as Block[]), row('end', [{ id: 'footer', type: 'footer' }])] };
};
