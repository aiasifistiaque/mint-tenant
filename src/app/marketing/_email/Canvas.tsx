'use client';

import { DragEvent, FC, MouseEvent, ReactNode, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, Copy, GripVertical, Rows3, Trash2 } from 'lucide-react';
import { closingRow, cssOf, drawBlock, frameOf, lookOf, type Look } from './draw';
import { find, hasFooter, type Selection, type Target } from './store';
import { LAYOUTS, type Block, type BlockType, type Brand, type EmailDoc, type Layout, type Row } from './types';
import { showChips, pasted, plainOf, wordsOf, type Detail } from './words';

/**
 * The email being designed (backend docs/marketing/EMAIL_SMS.md E9): each block is the HTML the server sends (draw.ts), in a
 * frame of its own so the panel's styles don't touch it and a phone's width is a real one. Words are typed right on it;
 * blocks are dragged by their handle, or from the list beside it.
 */

/* ------------------------------------------------------------ dragging */

export type Dragged = { kind: 'new'; type: BlockType } | { kind: 'columns'; layout: Layout } | { kind: 'block'; id: string } | { kind: 'row'; id: string };
/** What's in the hand: a drag's own data can't be read until it's dropped. */
let hand: Dragged | null = null;
export const grab = (e: DragEvent, what: Dragged) => {
	hand = what;
	e.dataTransfer.effectAllowed = 'copyMove';
	e.dataTransfer.setData('text/plain', '');
};
export const letGo = () => {
	hand = null;
};

type Spot = { to: Target; line: { left: number; top: number; width: number; height?: number } };
const EDGE = 7;

/** Where a drop would land, read off the page. */
const spotAt = (root: HTMLElement, doc: EmailDoc, what: Dragged, x: number, y: number): Spot | null => {
	const base = root.getBoundingClientRect();
	const line = (r: DOMRect, top: number) => ({ left: r.left - base.left, top: top - base.top - 1, width: r.width });
	const rows = [...root.querySelectorAll<HTMLElement>('[data-row]')];
	if (!rows.length) return { to: { at: 0 }, line: { left: base.width / 2 - 150, top: 60, width: 300 } };
	let r = rows.findIndex(el => y < el.getBoundingClientRect().bottom);
	if (r < 0) r = rows.length - 1;
	const row = doc.rows[r];
	const el = rows[r];
	if (!row) return null;
	const rect = el.getBoundingClientRect();
	const beside = (): Spot => {
		const after = y > rect.top + rect.height / 2;
		return { to: { at: r + (after ? 1 : 0) }, line: line(rect, after ? rect.bottom : rect.top) };
	};
	const block = what.kind === 'block' ? find(doc, what.id)?.block.type : what.kind === 'new' ? what.type : null;
	const bar = row.columns.some(c => c.blocks.some(b => b.type === 'header' || b.type === 'footer'));
	const edge = Math.min(EDGE, rect.height / 4);
	if (!block || block === 'header' || block === 'footer' || bar || y < rect.top + edge || y > rect.bottom - edge) return beside();
	const columns = [...el.querySelectorAll<HTMLElement>('[data-column]')];
	const inside = (c: HTMLElement) => {
		const q = c.getBoundingClientRect();
		return x >= q.left && x <= q.right && y >= q.top && y <= q.bottom;
	};
	let column = columns.findIndex(inside);
	// Beside a short column, or under it.
	if (column < 0) column = columns.findIndex(c => x >= c.getBoundingClientRect().left && x <= c.getBoundingClientRect().right);
	if (column < 0) column = x < rect.left + rect.width / 2 ? 0 : columns.length - 1;
	const box = columns[column].getBoundingClientRect();
	const blocks = [...columns[column].querySelectorAll<HTMLElement>('[data-block]')].map(b => b.getBoundingClientRect());
	if (!blocks.length) return { to: { row: row.id, column, index: 0 }, line: { left: box.left - base.left, top: box.top - base.top, width: box.width, height: box.height } };
	const before = blocks.findIndex(b => y < b.top + b.height / 2);
	const index = before < 0 ? blocks.length : before;
	return { to: { row: row.id, column, index }, line: line(box, before < 0 ? blocks[blocks.length - 1].bottom : blocks[before].top) };
};

/* --------------------------------------------------------- the frame */

const CSS = `
html,body{height:100%;}
.root{position:relative;min-height:100%;box-sizing:border-box;padding:44px 0 80px;}
[data-row]{position:relative;}
[data-row]:hover>.edge{outline:1px dashed #93b4e8;}
[data-row][data-on]>.edge{outline:2px solid #2563eb;}
.edge{position:absolute;inset:0;pointer-events:none;outline-offset:-1px;z-index:1;}
[data-block]{position:relative;cursor:default;}
[data-block]:hover>.edge{outline:1px solid #93b4e8;}
[data-block][data-on]>.edge{outline:2px solid #2563eb;}
[data-edit]{outline:none;cursor:text;}
[data-edit][data-empty]{position:relative;min-height:1.3em;min-width:90px;}
em[data-edit][data-empty]{display:inline-block;min-width:200px;}
[data-edit][data-empty]:before{content:attr(data-ph);position:absolute;left:0;right:0;top:0;opacity:.6;font-style:normal;pointer-events:none;white-space:nowrap;}
a[data-edit][data-empty]:before{top:auto;}
[data-edit] a{color:var(--link);}
[data-tag]{background:#dbeafe;color:#1e40af;border-radius:4px;padding:0 5px;cursor:pointer;white-space:nowrap;text-decoration:none;}
.tools{position:absolute;right:-2px;bottom:100%;z-index:5;display:flex;background:#1f2937;border-radius:6px 6px 0 0;padding:2px;font:12px -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;}
.tools button{display:flex;align-items:center;justify-content:center;gap:4px;min-width:26px;height:26px;border:0;background:none;color:#fff;border-radius:4px;cursor:pointer;padding:0 5px;font:inherit;}
.tools button:hover{background:#374151;}
.tools button:focus-visible{outline:2px solid #93c5fd;}
.tools button:disabled{opacity:.35;cursor:default;}
.tools .grip{cursor:grab;}
.tools span{padding:0 6px;line-height:26px;color:#d1d5db;white-space:nowrap;}
.hole{border:1px dashed #9ca3af;border-radius:4px;color:#6b7280;font:13px/64px Helvetica,Arial,sans-serif;text-align:center;margin:8px;}
.drop{position:absolute;z-index:6;height:3px;background:#2563eb;border-radius:2px;pointer-events:none;}
.drop.box{background:rgba(37,99,235,.14);outline:2px solid #2563eb;}
.start{max-width:420px;margin:60px auto;text-align:center;color:#4b5563;font:15px/1.6 Helvetica,Arial,sans-serif;}
@media (max-width:479px){.tools button{min-width:34px;height:34px;}.tools span{display:none;}}
`;

const Frame: FC<{ width: number | string; children: ReactNode; onReady: (doc: Document) => void }> = ({ width, children, onReady }) => {
	const [body, setBody] = useState<HTMLElement | null>(null);
	const frame = useRef<HTMLIFrameElement>(null);
	const load = useCallback(() => {
		const doc = frame.current?.contentDocument;
		if (!doc?.body?.dataset.ready) return;
		doc.execCommand('defaultParagraphSeparator', false, 'p');
		setBody(doc.body);
		onReady(doc);
	}, [onReady]);
	// It can be there before React listens for it.
	useEffect(load, [load]);
	return (
		<>
			<iframe
				ref={frame}
				title='The email you’re designing'
				srcDoc='<!doctype html><html><head><meta name="viewport" content="width=device-width"></head><body data-ready="1" style="margin:0"></body></html>'
				onLoad={load}
				style={{ width, maxWidth: '100%', height: '100%', border: 0, display: 'block', margin: '0 auto', background: '#fff' }}
			/>
			{body && createPortal(children, body)}
		</>
	);
};

/* ---------------------------------------------------------- one block */

/** The words in a block that are typed on it: where they are in its HTML, and what they're called. */
const WORDS: Partial<Record<BlockType, { at: string; key: string; hint: string; rich?: boolean; lines?: boolean }>> = {
	heading: { at: 'h1,h2,h3', key: 'text', hint: 'Write a heading', lines: true },
	text: { at: 'td>div', key: 'html', hint: 'Write here', rich: true },
	button: { at: 'a', key: 'label', hint: 'Button words' },
	quote: { at: 'em', key: 'text', hint: 'What someone said', lines: true },
};
export const isRich = (type?: BlockType) => !!type && !!WORDS[type]?.rich;
export const isTyped = (type?: BlockType) => !!type && !!WORDS[type];

type Typing = { onType: (id: string, key: string, value: string) => void; details: Detail[]; write: boolean };

const BlockHtml: FC<{ block: Block; look: Look; px: number; stacks: boolean; chosen: boolean } & Typing> = memo(function BlockHtml({ block, look, px, stacks, chosen, onType, details, write }) {
	const body = useRef<HTMLTableSectionElement>(null);
	/** What was typed last, and the rest of the block when it was: only a change from elsewhere draws it again under the cursor. */
	const mine = useRef<{ value: string; rest: string } | null>(null);
	const spec = WORDS[block.type];
	const html = useMemo(() => drawBlock(block, { look, px, stacks, sketch: true }), [block, look, px, stacks]);
	const value = spec ? String((block as any)[spec.key] || '') : '';
	const rest = spec ? JSON.stringify({ ...block, [spec.key]: 0 }) + JSON.stringify(look) + px : '';
	const latest = useRef({ onType, details, html, link: look.link });
	latest.current = { onType, details, html, link: look.link };

	const draw = useCallback(() => {
		const el = body.current;
		if (!el) return;
		const frame = el.ownerDocument;
		const typing = el.contains(frame.activeElement);
		el.innerHTML = latest.current.html;
		mine.current = null;
		const target = spec && (el.querySelector(spec.at) as HTMLElement | null);
		showChips(el, latest.current.details);
		if (!target || !spec || !write) return;
		target.dataset.edit = '';
		target.dataset.ph = spec.hint;
		if (spec.rich) {
			// Their usual colour comes from the page here, so one on the link itself is one that was picked.
			target.style.setProperty('--link', latest.current.link);
			for (const a of target.querySelectorAll('a')) a.style.color = '';
		}
		target.setAttribute('role', 'textbox');
		target.setAttribute('aria-label', spec.hint);
		target.contentEditable = 'true';
		const read = () => (spec.rich ? wordsOf(target) : plainOf(target));
		const mark = () => (read().trim() ? delete target.dataset.empty : (target.dataset.empty = ''));
		if (spec.rich && !target.childNodes.length) target.innerHTML = '<p style="margin:0"><br></p>';
		mark();
		target.oninput = () => {
			mark();
			const typed = read();
			mine.current = { value: typed, rest: '' };
			latest.current.onType(block.id, spec.key, typed);
		};
		target.onkeydown = e => {
			if (e.key !== 'Enter' || spec.rich) return;
			e.preventDefault();
			if (spec.lines) frame.execCommand('insertLineBreak');
		};
		target.onpaste = e => {
			e.preventDefault();
			const text = e.clipboardData?.getData('text/plain') || '';
			if (spec.rich) frame.execCommand('insertHTML', false, pasted(e.clipboardData?.getData('text/html') || '', text));
			else frame.execCommand('insertText', false, spec.lines ? text : text.replace(/\s+/g, ' '));
			showChips(target, latest.current.details);
		};
		target.ondrop = e => e.preventDefault();
		// Left for another place in the email: drawn as it's sent. Left for the panel, it stays as it is, because the panel's
		// buttons work on what's selected in it; then it's drawn when another block is picked.
		target.onblur = () => setTimeout(() => mine.current && frame.hasFocus() && frame.activeElement !== target && draw(), 0);
		if (typing) {
			target.focus();
			const range = frame.createRange();
			range.selectNodeContents(target);
			range.collapse(false);
			frame.getSelection()?.removeAllRanges();
			frame.getSelection()?.addRange(range);
		}
	}, [block.id, spec, write]);

	const restBefore = useRef(rest);
	useLayoutEffect(() => {
		const same = restBefore.current === rest;
		restBefore.current = rest;
		if (mine.current && same && mine.current.value === value) return;
		draw();
	}, [draw, html, rest, value]);
	useEffect(() => {
		if (!chosen && mine.current) draw();
	}, [chosen, draw]);

	return (
		<table role='presentation' cellPadding={0} cellSpacing={0} style={{ width: '100%', borderSpacing: 0 }}>
			<tbody ref={body} />
		</table>
	);
});

/* --------------------------------------------------------- the canvas */

export type CanvasProps = Typing & {
	doc: EmailDoc;
	brand: Brand;
	/** The frame's width: a phone's, or all there is. */
	width: number | string;
	selection: Selection;
	onSelect: (s: Selection) => void;
	onDrop: (what: Dragged, to: Target) => void;
	onNudge: (id: string, by: -1 | 1) => void;
	onCopy: (s: NonNullable<Selection>) => void;
	onRemove: (s: NonNullable<Selection>) => void;
	onPicture: (id: string) => void;
	onChip: (chip: HTMLElement | null) => void;
	onReady: (doc: Document) => void;
	onKey: (e: KeyboardEvent) => void;
	names: Record<BlockType, string>;
};

const Tools: FC<{ children: ReactNode }> = ({ children }) => (
	// Pressing a tool keeps the words' selection.
	<div className='tools' onMouseDown={e => !(e.target as HTMLElement).closest('.grip') && e.preventDefault()} onClick={e => e.stopPropagation()}>
		{children}
	</div>
);

const Canvas: FC<CanvasProps> = p => {
	const { doc, brand, selection, write } = p;
	const look = useMemo(() => lookOf(doc.settings, brand), [doc.settings, brand]);
	const css = useMemo(() => cssOf(doc) + CSS, [doc]);
	const root = useRef<HTMLDivElement>(null);
	const [spot, setSpot] = useState<Spot | null>(null);
	const keys = useRef(p.onKey);
	keys.current = p.onKey;
	const { onReady } = p;
	const ready = useCallback(
		(frame: Document) => {
			// Before the browser's own undo, which knows nothing of the rest of the design.
			frame.addEventListener('keydown', e => keys.current(e), true);
			onReady(frame);
		},
		[onReady]
	);

	// What's picked from the panel or just added comes into view.
	useEffect(() => {
		const el = selection && root.current?.querySelector(`[data-${selection.kind}="${selection.id}"]`);
		const frame = root.current?.ownerDocument.defaultView;
		if (!el || !frame) return;
		const r = el.getBoundingClientRect();
		if (r.bottom < 40 || r.top > frame.innerHeight - 40) el.scrollIntoView({ block: 'center' });
	}, [selection]);

	const over = (e: DragEvent) => {
		if (!hand || !write || !root.current) return;
		e.preventDefault();
		const next = spotAt(root.current, doc, hand, e.clientX, e.clientY);
		setSpot(was => (JSON.stringify(was?.line) === JSON.stringify(next?.line) ? was : next));
	};
	const drop = (e: DragEvent) => {
		if (!hand || !root.current) return;
		e.preventDefault();
		const to = spotAt(root.current, doc, hand, e.clientX, e.clientY)?.to;
		if (to) p.onDrop(hand, to);
		letGo();
		setSpot(null);
	};
	const ended = () => {
		letGo();
		setSpot(null);
	};

	const click = (e: MouseEvent) => {
		const at = e.target as HTMLElement;
		// Links are for the reader.
		if (at.closest('a')) e.preventDefault();
		p.onChip(at.closest<HTMLElement>('[data-tag]'));
		const block = at.closest<HTMLElement>('[data-block]')?.dataset.block;
		const row = at.closest<HTMLElement>('[data-row]')?.dataset.row;
		p.onSelect(block ? { kind: 'block', id: block } : row ? { kind: 'row', id: row } : null);
		const hit = block && find(doc, block)?.block;
		if (write && hit && hit.type === 'image' && !hit.src) p.onPicture(hit.id);
	};

	const tools = (s: NonNullable<Selection>, name: string, row: Row, r: number, single: boolean) => (
		<Tools>
			<span>{name}</span>
			<button type='button' className='grip' draggable title='Drag to move' aria-label='Drag to move' onDragStart={e => grab(e, { kind: s.kind, id: s.id })} onDragEnd={ended}>
				<GripVertical size={14} />
			</button>
			<button type='button' title='Move up' aria-label='Move up' disabled={r === 0 && single} onClick={() => p.onNudge(s.id, -1)}>
				<ArrowUp size={14} />
			</button>
			<button type='button' title='Move down' aria-label='Move down' disabled={r === doc.rows.length - 1 && single} onClick={() => p.onNudge(s.id, 1)}>
				<ArrowDown size={14} />
			</button>
			{s.kind === 'block' && (
				<button type='button' title='Its section: background, columns, space' aria-label='Select its section' onClick={() => p.onSelect({ kind: 'row', id: row.id })}>
					<Rows3 size={14} />
				</button>
			)}
			<button type='button' title='Copy' aria-label='Copy' onClick={() => p.onCopy(s)}>
				<Copy size={14} />
			</button>
			<button type='button' title='Delete' aria-label='Delete' onClick={() => p.onRemove(s)}>
				<Trash2 size={14} />
			</button>
		</Tools>
	);

	const rowOf = (row: Row, r: number, fixed = false) => {
		const f = frameOf(row, look);
		const on = !fixed && selection?.kind === 'row' && selection.id === row.id;
		const count = row.columns.reduce((n, c) => n + c.blocks.length, 0);
		return (
			<div
				key={row.id}
				{...(!fixed && { 'data-row': row.id })}
				{...(on && { 'data-on': '' })}
				style={{ background: f.back, maxWidth: look.width, margin: '0 auto', padding: `${f.down}px ${f.side}px`, fontSize: 0, textAlign: 'center', boxSizing: 'border-box' }}>
				{!fixed && <div className='edge' />}
				{on && write && tools({ kind: 'row', id: row.id }, 'Section', row, r, true)}
				{f.columns.map((c, i) => (
					<div key={i} data-column={i} className={c.name || undefined} style={{ display: 'inline-block', width: '100%', verticalAlign: f.valign, textAlign: 'left', fontSize: 0 }}>
						{row.columns[i].blocks.map(b => {
							const chosen = !fixed && selection?.kind === 'block' && selection.id === b.id;
							return (
								<div key={b.id} {...(!fixed && { 'data-block': b.id })} {...(chosen && { 'data-on': '' })}>
									<BlockHtml block={b} look={f.look} px={c.px} stacks={LAYOUTS[row.layout].length > 1} chosen={chosen} onType={p.onType} details={p.details} write={write && !fixed} />
									{!fixed && <div className='edge' />}
									{chosen && write && tools({ kind: 'block', id: b.id }, p.names[b.type], row, r, count === 1)}
								</div>
							);
						})}
						{!row.columns[i].blocks.length && <div className='hole'>Drop a block here</div>}
					</div>
				))}
			</div>
		);
	};

	return (
		<Frame width={p.width} onReady={ready}>
			<style>{css}</style>
			<div
				ref={root}
				className='root'
				style={{ background: look.page }}
				onClick={click}
				onAuxClick={e => (e.target as HTMLElement).closest('a') && e.preventDefault()}
				onDragOver={over}
				onDrop={drop}
				onDragLeave={e => !root.current?.contains(e.relatedTarget as Node | null) && setSpot(null)}>
				{doc.rows.map((row, r) => rowOf(row, r))}
				{!doc.rows.length && <div className='start'>Add your first block from the list. A heading and some text is all an email needs.</div>}
				{/* The footer the email gets when it has none of its own. */}
				{!hasFooter(doc) && rowOf(closingRow(look), -1, true)}
				{spot && <div className={spot.line.height ? 'drop box' : 'drop'} style={spot.line} />}
			</div>
		</Frame>
	);
};

export default Canvas;
