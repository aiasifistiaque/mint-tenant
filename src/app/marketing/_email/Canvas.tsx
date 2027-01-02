'use client';

import { CSSProperties, DragEvent, FC, KeyboardEvent as ReactKeyboardEvent, MouseEvent, PointerEvent as ReactPointerEvent, ReactNode, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, Bookmark, Copy, Crop, GripVertical, Rows3, Trash2 } from 'lucide-react';
import { HIDDEN } from './blocks';
import { closingRow, cssOf, drawBlock, frameOf, lookOf, shadeOf, type Look } from './draw';
import { find, hasFooter, type Selection, type Target } from './store';
import { NARROWEST, sharesOf, type Block, type BlockType, type Brand, type EmailDoc, type Layout, type Row } from './types';
import { showChips, pasted, plainOf, wordsOf, type Detail } from './words';

/**
 * The email being designed (backend docs/marketing/EMAIL_SMS.md E9): each block is the HTML the server sends (draw.ts), in a
 * frame of its own so the panel's styles don't touch it and a phone's width is a real one. Words are typed right on it;
 * blocks are dragged by their handle, or from the list beside it.
 */

/* ------------------------------------------------------------ dragging */

export type Dragged = { kind: 'new'; type: BlockType } | { kind: 'columns'; layout: Layout } | { kind: 'block'; id: string } | { kind: 'row'; id: string } | { kind: 'section'; row: Row };
/** What's in the hand: a drag's own data can't be read until it's dropped. */
let hand: Dragged | null = null;
export const grab = (e: DragEvent, what: Dragged) => {
	hand = what;
	e.dataTransfer.effectAllowed = 'copyMove';
	e.dataTransfer.setData('text/plain', '');
};
export const held = () => hand;
export const letGo = () => {
	hand = null;
};

/** Pictures dragged in from the computer. */
type Carried = Dragged | 'files';
const filesIn = (e: DragEvent) => [...e.dataTransfer.types].includes('Files');

type Spot = { to: Target; /** The picture a dropped one takes the place of. */ over?: string; line: { left: number; top: number; width: number; height?: number } };
const EDGE = 7;

/** Where a drop would land, read off the page. */
const spotAt = (root: HTMLElement, doc: EmailDoc, what: Carried, x: number, y: number): Spot | null => {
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
	if (what === 'files')
		for (const b of el.querySelectorAll<HTMLElement>('[data-block]')) {
			const q = b.getBoundingClientRect();
			if (find(doc, b.dataset.block!)?.block.type === 'image' && x >= q.left && x <= q.right && y > q.top + q.height * 0.2 && y < q.bottom - q.height * 0.2) return { to: { at: r }, over: b.dataset.block, line: { left: q.left - base.left, top: q.top - base.top, width: q.width, height: q.height } };
		}
	const block = what === 'files' ? 'image' : what.kind === 'block' ? find(doc, what.id)?.block.type : what.kind === 'new' ? what.type : null;
	const bar = row.columns.some(c => c.blocks.some(b => b.type === 'header' || b.type === 'footer'));
	const edge = Math.min(EDGE, rect.height / 4);
	if (!block || block === 'header' || block === 'footer' || bar || y < rect.top + edge || y > rect.bottom - edge) return beside();
	// In their order in the design: on the page, a turned section has them the other way round.
	const columns = [...el.querySelectorAll<HTMLElement>('[data-column]')].sort((a, b) => Number(a.dataset.column) - Number(b.dataset.column));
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
.plus{position:absolute;left:50%;bottom:-11px;z-index:4;width:22px;height:22px;margin-left:-11px;border:0;border-radius:11px;background:#2563eb;color:#fff;font:16px/20px Helvetica,Arial,sans-serif;text-align:center;padding:0;cursor:pointer;opacity:0;pointer-events:none;box-shadow:0 0 0 2px #fff;}
[data-block]:hover>.plus,[data-block][data-on]>.plus,.plus:focus-visible{opacity:1;pointer-events:auto;}
.dragging .plus{display:none;}
.pull{position:absolute;z-index:5;padding:0;border:2px solid #fff;background:#2563eb;border-radius:8px;touch-action:none;box-shadow:0 0 3px rgba(0,0,0,.35);}
.pull:focus-visible{outline:2px solid #93c5fd;}
.pull.side{width:12px;height:30px;margin:-15px 0 0 -6px;cursor:ew-resize;}
.pull.down{width:34px;height:12px;left:50%;bottom:-6px;margin-left:-17px;cursor:ns-resize;}
.split{position:absolute;z-index:3;top:6px;bottom:6px;width:11px;margin-left:-6px;padding:0;border:0;background:none;cursor:col-resize;touch-action:none;}
.split:before{content:'';position:absolute;left:5px;top:0;bottom:0;border-left:1px dashed #2563eb;}
.split:after{content:'';position:absolute;left:1px;top:50%;width:6px;height:26px;margin-top:-13px;border-radius:5px;background:#2563eb;border:1px solid #fff;}
.split:focus-visible{outline:2px solid #93c5fd;}
.size{position:absolute;z-index:7;left:50%;top:50%;transform:translate(-50%,-50%);background:#1f2937;color:#fff;border-radius:5px;padding:4px 9px;font:12px/1.3 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;white-space:nowrap;pointer-events:none;direction:ltr;}
.badge{position:absolute;z-index:2;left:0;top:0;background:#fef3c7;color:#78350f;border-radius:0 0 5px 0;padding:3px 7px;font:11px/1.3 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;pointer-events:none;direction:ltr;}
@media (max-width:479px){.split.wide{display:none;}[data-hide=phone]>.body{opacity:.3;}}
@media (min-width:480px){[data-hide=computer]>.body{opacity:.3;}}
.tools{position:absolute;direction:ltr;right:-2px;bottom:100%;z-index:5;display:flex;background:#1f2937;border-radius:6px 6px 0 0;padding:2px;font:12px -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;}
.tools button{display:flex;align-items:center;justify-content:center;gap:4px;min-width:26px;height:26px;border:0;background:none;color:#fff;border-radius:4px;cursor:pointer;padding:0 5px;font:inherit;}
.tools button:hover{background:#374151;}
.tools button:focus-visible{outline:2px solid #93c5fd;}
.tools button:disabled{opacity:.35;cursor:default;}
.tools .grip{cursor:grab;}
.tools span{padding:0 6px;line-height:26px;color:#d1d5db;white-space:nowrap;}
.hole{display:block;width:calc(100% - 16px);background:none;cursor:pointer;box-sizing:border-box;padding:0;border:1px dashed #9ca3af;border-radius:4px;color:#6b7280;font:13px/64px Helvetica,Arial,sans-serif;text-align:center;margin:8px;}
.drop{position:absolute;z-index:6;height:3px;background:#2563eb;border-radius:2px;pointer-events:none;}
.drop.box{background:rgba(37,99,235,.14);outline:2px solid #2563eb;}
.start{max-width:420px;margin:60px auto;text-align:center;color:#4b5563;font:15px/1.6 Helvetica,Arial,sans-serif;}
@media (max-width:479px){.tools button{min-width:34px;height:34px;}.tools span{display:none;}}
`;

/** Where something in the email's frame is on the panel's page; the frame can be drawn smaller than it is. */
export const onPage = (el: HTMLElement) => {
	const r = el.getBoundingClientRect();
	const frame = el.ownerDocument.defaultView?.frameElement as HTMLElement | null;
	const f = frame?.getBoundingClientRect();
	const k = f && frame?.offsetWidth ? f.width / frame.offsetWidth : 1;
	return { left: (f?.left || 0) + r.left * k, top: (f?.top || 0) + r.top * k, bottom: (f?.top || 0) + r.bottom * k, width: r.width * k };
};

/** The room an email takes on a computer: with less, it's drawn smaller, as its phone layout would come up otherwise. */
const Frame: FC<{ width: number | string; fit?: number; children: ReactNode; onReady: (doc: Document) => void }> = ({ width, fit, children, onReady }) => {
	const box = useRef<HTMLDivElement>(null);
	const [scale, setScale] = useState(1);
	useLayoutEffect(() => {
		const el = box.current;
		if (!el) return;
		const measure = () => setScale(fit && window.matchMedia('(min-width: 64rem)').matches ? Math.min(1, el.clientWidth / fit) : 1);
		measure();
		const watch = new ResizeObserver(measure);
		watch.observe(el);
		return () => watch.disconnect();
	}, [fit]);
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
		<div ref={box} style={{ height: '100%', overflow: 'hidden' }}>
			<iframe
				ref={frame}
				title='The email you’re designing'
				srcDoc='<!doctype html><html><head><meta name="viewport" content="width=device-width"></head><body data-ready="1" style="margin:0"></body></html>'
				onLoad={load}
				style={{ border: 0, display: 'block', background: '#fff', ...(scale < 1 ? { width: fit, height: `${100 / scale}%`, transform: `scale(${scale})`, transformOrigin: '0 0' } : { width, maxWidth: '100%', height: '100%', margin: '0 auto' }) }}
			/>
			{body && createPortal(children, body)}
		</div>
	);
};

/* ---------------------------------------------------------- one block */

/** The words in a block that are typed on it: where they are in its HTML, and what they're called. */
const WORDS: Partial<Record<BlockType, { at: string; key: string; hint: string; rich?: boolean; lines?: boolean }>> = {
	heading: { at: 'h1,h2,h3', key: 'text', hint: 'Write a heading', lines: true },
	text: { at: 'td>div', key: 'html', hint: 'Write here, or type /', rich: true },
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
	onKeep: (row: string) => void;
	onEditPicture: (id: string) => void;
	/** Something is to go in there: under a block, or in an empty column. `at` is on the panel's page. */
	onInsert: (to: { after: string } | { row: string; column: number } | { at: number }, at: { left: number; top: number; bottom: number }) => void;
	/** Resized by hand: one pull is one step to undo. */
	onResize: (what: { block: string; patch: Record<string, number | undefined> } | { row: string; widths: number[] | undefined }) => void;
	onFiles: (files: File[], to: Target | { over: string } | null) => void;
	onPaste: (e: ClipboardEvent) => void;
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

/** A handle that's dragged, or moved with the arrow keys. */
const Pull: FC<{ className: string; name: string; now: number; min: number; max: number; style?: CSSProperties; upright?: boolean; /** px since it was taken. */ onPull: (by: number, first: boolean) => void; onKey: (by: -1 | 1) => void; onDone?: () => void; onReset?: () => void }> = ({ className, name, now, min, max, style, upright, onPull, onKey, onDone, onReset }) => {
	const from = useRef<number | null>(null);
	const first = useRef(true);
	const at = (e: ReactPointerEvent) => (upright ? e.clientY : e.clientX);
	return (
		<button
			type='button'
			className={className}
			role='slider'
			aria-label={name}
			aria-valuenow={now}
			aria-valuemin={min}
			aria-valuemax={max}
			title={name}
			style={style}
			onClick={e => e.stopPropagation()}
			onDoubleClick={e => {
				e.stopPropagation();
				onReset?.();
			}}
			onPointerDown={e => {
				e.preventDefault();
				e.stopPropagation();
				e.currentTarget.setPointerCapture(e.pointerId);
				from.current = at(e);
				first.current = true;
			}}
			onPointerMove={e => {
				if (from.current === null) return;
				const by = at(e) - from.current;
				if (first.current && Math.abs(by) < 2) return;
				onPull(by, first.current);
				first.current = false;
			}}
			onPointerUp={() => {
				from.current = null;
				onDone?.();
			}}
			onPointerCancel={() => {
				from.current = null;
				onDone?.();
			}}
			onKeyDown={(e: ReactKeyboardEvent) => {
				const by = upright ? { ArrowUp: -1, ArrowDown: 1 }[e.key] : { ArrowLeft: -1, ArrowRight: 1 }[e.key];
				if (!by || e.altKey) return;
				e.preventDefault();
				e.stopPropagation();
				onKey(by as -1 | 1);
			}}
		/>
	);
};

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
/** Near a half, a third, a quarter it stops there. */
const snapped = (v: number, at: number[]) => at.find(x => Math.abs(x - v) < 1.6) ?? Math.round(v);

/** At the side of a picture, for its width. */
const PicturePull: FC<{ block: Extract<Block, { type: 'image' }>; onResize: CanvasProps['onResize'] }> = ({ block, onResize }) => {
	const probe = useRef<HTMLSpanElement>(null);
	const [spot, setSpot] = useState<{ left: number; top: number } | null>(null);
	const [shown, setShown] = useState(false);
	const was = useRef({ width: 0, inside: 1 });
	const onLeft = block.align === 'right';
	const pictureOf = () => probe.current?.parentElement?.querySelector<HTMLImageElement>('.body img') || null;
	useLayoutEffect(() => {
		const img = pictureOf();
		const box = probe.current?.parentElement;
		if (!img || !box) return setSpot(null);
		const measure = () => {
			const [i, b] = [img.getBoundingClientRect(), box.getBoundingClientRect()];
			const next = { left: (onLeft ? i.left : i.right) - b.left, top: i.top - b.top + i.height / 2 };
			setSpot(was => (was && Math.abs(was.left - next.left) < 1 && Math.abs(was.top - next.top) < 1 ? was : next));
		};
		measure();
		img.addEventListener('load', measure);
		const View = box.ownerDocument.defaultView as any;
		const watch: ResizeObserver = new View.ResizeObserver(measure);
		watch.observe(img);
		watch.observe(box);
		return () => {
			img.removeEventListener('load', measure);
			watch.disconnect();
		};
	}, [block, onLeft]);
	const to = (width: number) => onResize({ block: block.id, patch: { width: width >= 100 ? undefined : width } });
	const now = block.width || 100;
	return (
		<>
			<span ref={probe} />
			{spot && (
				<Pull
					className='pull side'
					name='Drag to change the width'
					now={now}
					min={5}
					max={100}
					style={spot}
					onPull={(by, first) => {
						if (first) {
							const width = pictureOf()?.getBoundingClientRect().width || 1;
							was.current = { width, inside: width / (now / 100) };
							setShown(true);
						}
						// In the middle, both sides move.
						const pulled = by * (onLeft ? -1 : block.align === 'left' ? 1 : 2);
						to(snapped(clamp(((was.current.width + pulled) / was.current.inside) * 100, 5, 100), [25, 33, 50, 66, 75, 100]));
					}}
					onKey={by => to(clamp(now + by * 5, 5, 100))}
					onDone={() => setShown(false)}
					onReset={() => to(100)}
				/>
			)}
			{shown && <div className='size'>{now}%</div>}
		</>
	);
};

/** Whole numbers, 100 together. */
const wholeOf = (row: Row): number[] => {
	const all = sharesOf(row).map(s => Math.round(s * 100));
	all[all.length - 1] += 100 - all.reduce((a, n) => a + n, 0);
	return all;
};

const Canvas: FC<CanvasProps> = p => {
	const { doc, brand, selection, write } = p;
	const look = useMemo(() => lookOf(doc.settings, brand), [doc.settings, brand]);
	const css = useMemo(() => cssOf(doc, true) + CSS, [doc]);
	const root = useRef<HTMLDivElement>(null);
	const [spot, setSpot] = useState<Spot | null>(null);
	/** The section whose columns are being resized, and what they were. */
	const [splitting, setSplitting] = useState<string | null>(null);
	const widthsWere = useRef<number[]>([]);
	const heightWas = useRef(24);
	const keys = useRef(p.onKey);
	keys.current = p.onKey;
	const pastes = useRef(p.onPaste);
	pastes.current = p.onPaste;
	const { onReady } = p;
	const ready = useCallback(
		(frame: Document) => {
			// Before the browser's own undo, which knows nothing of the rest of the design.
			frame.addEventListener('keydown', e => keys.current(e), true);
			frame.addEventListener('paste', e => pastes.current(e), true);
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
		const what: Carried | null = hand || (filesIn(e) ? 'files' : null);
		if (!what || !write || !root.current) return;
		e.preventDefault();
		const next = spotAt(root.current, doc, what, e.clientX, e.clientY);
		setSpot(was => (JSON.stringify(was?.line) === JSON.stringify(next?.line) ? was : next));
	};
	const drop = (e: DragEvent) => {
		const what: Carried | null = hand || (filesIn(e) ? 'files' : null);
		if (!what || !write || !root.current) return;
		e.preventDefault();
		const at = spotAt(root.current, doc, what, e.clientX, e.clientY);
		if (what === 'files') {
			const pictures = [...e.dataTransfer.files].filter(f => f.type.startsWith('image/'));
			if (at) p.onFiles(pictures, at.over ? { over: at.over } : at.to);
		} else if (at) p.onDrop(what, at.to);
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

	const placeOf = (el: HTMLElement) => {
		const at = onPage(el);
		return { ...at, left: at.left + at.width / 2 };
	};

	const tools = (s: NonNullable<Selection>, name: string, row: Row, r: number, single: boolean, crop = false) => (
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
			{s.kind === 'block' && crop && (
				<button type='button' title='Crop, turn or flip the picture' aria-label='Edit the picture' onClick={() => p.onEditPicture(s.id)}>
					<Crop size={14} />
				</button>
			)}
			{s.kind === 'row' && (
				<button type='button' title='Save this section for later' aria-label='Save for later' onClick={() => p.onKeep(s.id)}>
					<Bookmark size={14} />
				</button>
			)}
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

	const blockOf = (row: Row, r: number, b: Block, c: ReturnType<typeof frameOf>['columns'][number], count: number, fixed: boolean) => {
		const chosen = !fixed && selection?.kind === 'block' && selection.id === b.id;
		return (
			<div key={b.id} {...(!fixed && { 'data-block': b.id })} {...(chosen && { 'data-on': '' })} {...(b.hide && { 'data-hide': b.hide })}>
				<div className='body'>
					<BlockHtml block={b} look={c.look} px={c.px} stacks={row.columns.length > 1} chosen={chosen} onType={p.onType} details={p.details} write={write && !fixed} />
				</div>
				{!fixed && <div className='edge' />}
				{b.hide && <div className='badge'>{HIDDEN[b.hide]}</div>}
				{chosen && write && tools({ kind: 'block', id: b.id }, p.names[b.type], row, r, count === 1, b.type === 'image' && !!b.src)}
				{chosen && write && b.type === 'image' && b.src && <PicturePull block={b} onResize={p.onResize} />}
				{chosen && write && b.type === 'space' && (
					<Pull className='pull down' name='Drag to change the height' upright now={b.height || 24} min={4} max={200} onPull={(by, first) => {
						if (first) heightWas.current = b.height || 24;
						p.onResize({ block: b.id, patch: { height: clamp(Math.round(heightWas.current + by), 4, 200) } });
					}} onKey={by => p.onResize({ block: b.id, patch: { height: clamp((b.height || 24) + by * 4, 4, 200) } })} />
				)}
				{!fixed && write && b.type !== 'footer' && (
					<button
						type='button'
						className='plus'
						title='Add something here'
						aria-label={`Add under ${p.names[b.type]}`}
						onMouseDown={e => e.preventDefault()}
						onClick={e => {
							e.stopPropagation();
							p.onInsert({ after: b.id }, placeOf(e.currentTarget));
						}}>
						+
					</button>
				)}
			</div>
		);
	};

	const rowOf = (row: Row, r: number, fixed = false) => {
		const f = frameOf(row, look);
		const on = !fixed && selection?.kind === 'row' && selection.id === row.id;
		const near = on || (!fixed && selection?.kind === 'block' && row.columns.some(c => c.blocks.some(b => b.id === selection.id)));
		const count = row.columns.reduce((n, c) => n + c.blocks.length, 0);
		const many = f.columns.length > 1;
		const shade = shadeOf(row, f.back);
		const behind: CSSProperties = {
			backgroundColor: f.back,
			...(row.picture && { backgroundImage: `${shade ? `linear-gradient(${shade},${shade}),` : ''}url("${row.picture.replace(/["\\]/g, encodeURIComponent)}")`, backgroundSize: 'cover', backgroundPosition: 'center' }),
		};
		// As it's sent: on a phone the last column comes first when it's written first (draw.ts).
		const turned = !!row.reverse && many && !row.keep;
		const box: CSSProperties = { maxWidth: look.width, margin: '0 auto', padding: f.pad, fontSize: 0, textAlign: 'center', boxSizing: 'border-box', direction: turned ? 'rtl' : 'ltr', position: 'relative' };
		const columns = f.columns.map((c, i) => {
			const blocks = row.columns[i].blocks.map(b => blockOf(row, r, b, c, count, fixed));
			const filled = blocks.length ? (
				blocks
			) : fixed || !write ? null : (
				<button
					type='button'
					className='hole'
					onClick={e => {
						e.stopPropagation();
						p.onInsert({ row: row.id, column: i }, placeOf(e.currentTarget));
					}}>
					Drop a block here, or click
				</button>
			);
			return (
				<div key={i} data-column={i} className={c.name || undefined} style={{ display: 'inline-block', width: row.keep && many ? `${c.share * 100}%` : '100%', verticalAlign: f.valign, textAlign: 'left', fontSize: 0, direction: 'ltr' }}>
					{c.card ? (
						<div style={{ padding: c.card.gutter }}>
							<div style={{ background: c.card.back, borderRadius: c.card.radius, padding: c.card.padding }}>{filled}</div>
						</div>
					) : (
						filled
					)}
				</div>
			);
		});
		// Written from the last to the first, and laid out from the right: the same places, until they go under each other.
		if (turned) columns.reverse();
		const whole = wholeOf(row);
		const splits =
			near && write && many
				? whole.slice(0, -1).map((_, i) => {
						const before = whole.slice(0, i + 1).reduce((a, n) => a + n, 0);
						const pair = (from: number[], first: number) => {
							const next = [...from];
							const both = from[i] + from[i + 1];
							next[i] = clamp(first, NARROWEST, both - NARROWEST);
							next[i + 1] = both - next[i];
							return next;
						};
						return (
							<Pull
								key={i}
								className={row.keep ? 'split' : 'split wide'}
								name='Drag to change the columns’ widths. Double-click puts them back.'
								now={whole[i]}
								min={NARROWEST}
								max={whole[i] + whole[i + 1] - NARROWEST}
								style={{ left: `calc(${f.sides[3]}px + (100% - ${f.sides[1] + f.sides[3]}px) * ${before / 100})` }}
								onPull={(by, first) => {
									const inside = Math.min(look.width, root.current?.clientWidth || look.width) - f.sides[1] - f.sides[3];
									if (first) {
										widthsWere.current = whole;
										setSplitting(row.id);
									}
									const from = widthsWere.current;
									p.onResize({ row: row.id, widths: pair(from, snapped(from[i] + (by / inside) * 100, [25, 33, 50, 67, 75])) });
								}}
								onKey={by => p.onResize({ row: row.id, widths: pair(whole, whole[i] + by) })}
								onDone={() => setSplitting(null)}
								onReset={() => p.onResize({ row: row.id, widths: undefined })}
							/>
						);
					})
				: null;
		const marks = { ...(!fixed && { 'data-row': row.id }), ...(on && { 'data-on': '' }), ...(row.hide && { 'data-hide': row.hide }) };
		const extras = (
			<>
				{!fixed && <div className='edge' />}
				{row.hide && <div className='badge'>{HIDDEN[row.hide]}</div>}
				{on && write && tools({ kind: 'row', id: row.id }, 'Section', row, r, true)}
			</>
		);
		const inner = (
			<>
				{splits}
				{splitting === row.id && <div className='size'>{whole.join('% | ')}%</div>}
			</>
		);
		return row.full ? (
			<div key={row.id} {...marks} style={behind}>
				{extras}
				<div className='body' style={box}>
					{columns}
					{inner}
				</div>
			</div>
		) : (
			<div key={row.id} {...marks} style={{ ...behind, maxWidth: look.width, margin: '0 auto', borderRadius: row.radius || undefined }}>
				{extras}
				<div className='body' style={box}>
					{columns}
					{inner}
				</div>
			</div>
		);
	};

	return (
		<Frame width={p.width} fit={p.width === '100%' ? look.width + 20 : undefined} onReady={ready}>
			<style>{css}</style>
			<div
				ref={root}
				className={spot ? 'root dragging' : 'root'}
				style={{ background: look.page }}
				onClick={click}
				onAuxClick={e => (e.target as HTMLElement).closest('a') && e.preventDefault()}
				onDragOver={over}
				onDrop={drop}
				onDragLeave={e => !root.current?.contains(e.relatedTarget as Node | null) && setSpot(null)}>
				{doc.rows.map((row, r) => rowOf(row, r))}
				{!doc.rows.length && <div className='start'>Add a block or a ready section from the list. A heading and some text is all an email needs.</div>}
				{/* The footer the email gets when it has none of its own. */}
				{!hasFooter(doc) && rowOf(closingRow(look), -1, true)}
				{spot && <div className={spot.line.height ? 'drop box' : 'drop'} style={spot.line} />}
			</div>
		</Frame>
	);
};

export default Canvas;
