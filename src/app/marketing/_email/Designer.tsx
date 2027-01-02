'use client';

import { FC, MouseEvent, ReactNode, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { Box, Button, Flex, IconButton, Input, Menu, Portal, Spinner, Text } from '@chakra-ui/react';
import { ArrowLeft, Check, Code, Columns2, Download, Eye, History, Keyboard, Monitor, Moon, MoreHorizontal, Plus, Redo2, SlidersHorizontal, Smartphone, Sparkles, Undo2 } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogHeader } from '@/components/library';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import { usePreviewMarketingEmailMutation } from '@/components/library/store/services/marketingApi';
import type { MarketingView } from '@/components/library/store/services/marketingApi';
import { Note, failed, ok } from '../_components/ui';
import { NAMES, rowName } from './blocks';
import Canvas, { isRich, isTyped, onPage, type CanvasProps, type Dragged } from './Canvas';
import { keepClip, readClip } from './clip';
import { LookContext } from './controls';
import { frameOf, lookOf } from './draw';
import FormatBar, { NameMenu, otherwiseFor } from './FormatBar';
import Health, { useHealth } from './Health';
import InsertMenu, { type Where } from './InsertMenu';
import KeepSection from './KeepSection';
import Left, { type LeftTab } from './Left';
import LiveEmail from './LiveEmail';
import PictureEditor from './PictureEditor';
import { oddOnes, swapPictures, usePictures } from './pictures';
import Preview from './Preview';
import { BlockSettings, LookSettings, RemoveButton, RowSettings } from './Settings';
import Shortcuts from './Shortcuts';
import { copyBlock, copyOf, copyRow, find, freshRow, hasFooter, insert, insertRows, move, moveRow, newBlock, newRow, nudge, patchBlock, patchColumn, patchRow, placeFor, reducer, relayout, remove, removeRow, start, type Mail, type Selection, type Target } from './store';
import type { BlockType, Brand, EmailDoc, Layout, Row } from './types';
import { useSaver, type Store } from './useSaver';
import Versions from './Versions';
import WithAI from './WithAI';
import { DETAILS } from './words';

/**
 * The email designer (backend docs/marketing/EMAIL_SMS.md E9, ES-12, §23): what can be added on the left, the email in the middle, what's
 * picked on the right. It saves by itself; where to is the page's business (`store`), so campaigns use the same one.
 */

const Head: FC<{ title: string; children?: ReactNode }> = ({ title, children }) => (
	<Flex justify='space-between' align='center' mb={3} gap={2}>
		<Text fontSize='14px' fontWeight='600'>
			{title}
		</Text>
		{children}
	</Flex>
);

type DesignerProps = {
	initial: Mail;
	brand: Brand;
	view: MarketingView;
	store: Store;
	back: { href: string; label: string };
	/** The block it opens on. */
	block?: string | null;
	/** What the name is, while it's empty. */
	nameHint?: string;
	/** The saved email or the campaign: what its earlier versions are kept under. */
	of: string;
};

type See = 'computer' | 'phone' | 'both';
const SEE: [See, string, typeof Monitor][] = [
	['computer', 'On a computer', Monitor],
	['phone', 'On a phone', Smartphone],
	['both', 'Both, side by side', Columns2],
];

const Designer: FC<DesignerProps> = ({ initial, brand, view, store, back, block, nameHint = 'Name', of }) => {
	const router = useRouter();
	const [state, dispatch] = useReducer(reducer, initial, m => ({ ...start(m), selection: block && find(m.design, block) ? { kind: 'block' as const, id: block } : null }));
	const { mail, selection } = state;
	const doc = mail.design;
	const write = view.can.write;
	const saver = useSaver(state, store);
	const [see, setSee] = useState<See>('computer');
	const [dark, setDark] = useState(false);
	const [tab, setTab] = useState<LeftTab>('blocks');
	const [dialog, setDialog] = useState<'versions' | 'ai' | 'keys' | null>(null);
	const [keeping, setKeeping] = useState<Row | null>(null);
	/** The picture being cut, and the block it's in. */
	const [cutting, setCutting] = useState<{ id: string; src: string } | null>(null);
	const [adding, setAdding] = useState<{ to: Parameters<CanvasProps['onInsert']>[0]; at: Where; /** An empty block its "/" was typed in: what's picked takes its place. */ instead?: string } | null>(null);
	const pictures = usePictures();
	const health = useHealth(mail, write);
	const [askHtml] = usePreviewMarketingEmailMutation();
	const [frame, setFrame] = useState<Document | null>(null);
	const [chip, setChip] = useState<HTMLElement | null>(null);
	const [preview, setPreview] = useState(false);
	/** On a phone the two side panels are sheets. */
	const [sheet, setSheet] = useState<'add' | 'edit' | null>(null);
	const subject = useRef<HTMLInputElement>(null);
	const details = useMemo(() => [...DETAILS, ...view.details.filter(d => !DETAILS.some(x => x.key === d.key))], [view.details]);
	const look = useMemo(() => lookOf(doc.settings, brand), [doc.settings, brand]);

	const change = useCallback((next: (m: Mail) => Mail, merge?: string, select?: Selection) => dispatch({ type: 'change', change: next, merge, select, at: Date.now() }), []);
	const design = useCallback((next: (d: EmailDoc) => EmailDoc, merge?: string, select?: Selection) => change(m => {
		const to = next(m.design);
		return to === m.design ? m : { ...m, design: to };
	}, merge, select), [change]);
	const select = useCallback((s: Selection) => dispatch({ type: 'select', selection: s }), []);
	const type = useCallback((id: string, key: string, value: string) => design(d => patchBlock(d, id, { [key]: value }), `${id}.${key}`), [design]);

	const hit = selection?.kind === 'block' ? find(doc, selection.id) : null;
	const row = selection?.kind === 'row' ? doc.rows.find(r => r.id === selection.id) : null;
	useEffect(() => setChip(null), [selection]);

	const place = useCallback(
		(what: Dragged, to: Target) => {
			if (what.kind === 'new') {
				const block = newBlock(what.type, brand);
				design(d => (what.type === 'footer' && hasFooter(d) ? d : insert(d, block, to)), undefined, { kind: 'block', id: block.id });
			} else if (what.kind === 'columns') {
				const added = newRow([], what.layout);
				const at = 'at' in to ? to.at : 0;
				design(d => ({ ...d, rows: [...d.rows.slice(0, at), added, ...d.rows.slice(at)] }), undefined, { kind: 'row', id: added.id });
			} else if (what.kind === 'section') {
				const added = freshRow(what.row);
				const at = 'at' in to ? to.at : 0;
				design(d => insertRows(d, [added], at), undefined, { kind: 'row', id: added.id });
			} else if (what.kind === 'block') design(d => move(d, what.id, to));
			else if ('at' in to) design(d => moveRow(d, what.id, to.at));
		},
		[brand, design]
	);
	const add = (t: BlockType) => {
		place({ kind: 'new', type: t }, placeFor(doc, t, selection));
		setSheet(null);
	};
	const addColumns = (layout: Layout) => {
		place({ kind: 'columns', layout }, placeFor(doc, 'columns', selection));
		setSheet(null);
	};
	const addSection = (row: Row) => {
		place({ kind: 'section', row }, placeFor(doc, 'columns', selection));
		setSheet(null);
	};
	/** What was picked in the "+" menu, where it was opened. */
	const addHere = (what: Dragged) => {
		if (!adding) return;
		const { to, instead } = adding;
		setAdding(null);
		const hit = 'after' in to ? find(doc, to.after) : null;
		const alone = what.kind !== 'new' || what.type === 'header' || what.type === 'footer' || hit?.block.type === 'header';
		const at: Target = 'after' in to ? (!hit ? { at: doc.rows.length } : alone ? { at: what.kind === 'new' && what.type === 'header' ? 0 : hit.r + 1 } : { row: hit.row.id, column: hit.column, index: hit.index + 1 }) : 'row' in to ? (alone ? { at: doc.rows.findIndex(x => x.id === to.row) + 1 } : { ...to, index: 0 }) : to;
		place(what, at);
		if (instead) design(d => remove(d, instead));
		// On with the typing, in what was just added.
		if (what.kind === 'new' && isTyped(what.type)) setTimeout(() => {
			frame?.defaultView?.focus();
			frame?.querySelector<HTMLElement>('[data-block][data-on] [data-edit]')?.focus();
		}, 80);
	};
	/** Pictures from the computer, dropped or pasted: in the place of one, or as blocks of their own. */
	const addFiles: CanvasProps['onFiles'] = async (files, to) => {
		if (!files.length) return failed({ data: { message: 'Only pictures can be dropped here: JPG, PNG, WebP or GIF.' } });
		const chosen = selection?.kind === 'block' ? find(doc, selection.id)?.block : null;
		const over = to && 'over' in to ? to.over : !to && chosen?.type === 'image' && !chosen.src ? chosen.id : null;
		const at = to && !('over' in to) ? to : placeFor(doc, 'image', selection);
		const done = await Promise.allSettled(files.slice(0, over ? 1 : 6).map(pictures.fromFile));
		const urls = done.flatMap(x => (x.status === 'fulfilled' ? [x.value] : []));
		const bad = done.find(x => x.status === 'rejected');
		if (bad) failed((bad as PromiseRejectedResult).reason);
		if (!urls.length) return;
		if (over) return design(d => patchBlock(d, over, { src: urls[0] }), undefined, { kind: 'block', id: over });
		const blocks = urls.map(src => ({ ...newBlock('image'), src }) as any);
		design(d => blocks.reduceRight((n, b) => insert(n, b, 'row' in at && !n.rows.some((x: Row) => x.id === at.row) ? { at: n.rows.length } : at), d), undefined, { kind: 'block', id: blocks[0].id });
	};
	const fixPictures = async () => {
		const odd = oddOnes(doc);
		const made = await Promise.all(odd.map(async src => [src, await pictures.forEmail(src)] as const));
		const fine = made.filter(([a, b]) => a !== b);
		if (fine.length) design(d => swapPictures(d, new Map(fine)));
		if (fine.length < odd.length) failed({ data: { message: `${odd.length - fine.length === 1 ? 'One picture' : `${odd.length - fine.length} pictures`} couldn’t be copied. Choose ${odd.length - fine.length === 1 ? 'it' : 'them'} again from your computer.` } });
	};
	const copy = (s: NonNullable<Selection>) => {
		const { doc: next, id } = s.kind === 'block' ? copyBlock(doc, s.id) : copyRow(doc, s.id);
		if (id === s.id) return failed({ data: { message: 'An email has one footer.' } });
		design(() => next, undefined, { kind: s.kind, id });
	};
	const drop = (s: NonNullable<Selection>) => design(d => (s.kind === 'block' ? remove(d, s.id) : removeRow(d, s.id)), undefined, null);
	const step = (id: string, by: -1 | 1) =>
		design(d => {
			const at = d.rows.findIndex(r => r.id === id);
			if (at < 0) return nudge(d, id, by);
			return at + by < 0 || at + by >= d.rows.length ? d : moveRow(d, id, by < 0 ? at - 1 : at + 2);
		});

	const keepRow = (id: string) => setKeeping(doc.rows.find(x => x.id === id) || null);
	const toClip = (s: NonNullable<Selection>) => {
		const block = s.kind === 'block' ? find(doc, s.id)?.block : null;
		const row = s.kind === 'row' ? doc.rows.find(x => x.id === s.id) : null;
		if (block?.type === 'footer' || row?.columns.some(c => c.blocks.some(b => b.type === 'footer'))) return false;
		return block ? keepClip({ kind: 'block', block }, rowName({ id: '', layout: '1', columns: [{ blocks: [block] }] })) : row ? keepClip({ kind: 'row', row }, rowName(row)) : false;
	};
	const paste = () => {
		const clip = readClip();
		if (!clip) return false;
		if (clip.kind === 'row') {
			place({ kind: 'section', row: clip.row }, placeFor(doc, 'columns', selection));
			return true;
		}
		const block = copyOf(clip.block);
		design(d => insert(d, block, placeFor(d, block.type, selection)), undefined, { kind: 'block', id: block.id });
		return true;
	};
	const html = async (how: 'copy' | 'file') => {
		try {
			const got = await askHtml({ doc, subject: mail.subject, preview: mail.preview }).unwrap();
			if (how === 'copy') {
				await navigator.clipboard.writeText(got.html);
				return ok('Copied', 'The unsubscribe link only works in emails Mint sends.');
			}
			const url = URL.createObjectURL(new Blob([got.html], { type: 'text/html' }));
			const a = document.createElement('a');
			a.href = url;
			a.download = `${(mail.name || mail.subject || 'email').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'email'}.html`;
			a.click();
			setTimeout(() => URL.revokeObjectURL(url), 5000);
		} catch (e: any) {
			failed(e?.data ? e : { data: { message: 'Your browser didn’t let us copy. Download it instead.' } });
		}
	};
	const replaceAll = (m: Omit<Mail, 'name'>) => change(was => ({ ...was, ...m }), undefined, null);

	const pasting = useRef(0);
	/** Whatever was copied last: a picture, like a screenshot, or a part of an email. Words are pasted as words, where they're typed. */
	const pasted = (e: ClipboardEvent) => {
		clearTimeout(pasting.current);
		const el = e.target as HTMLElement;
		const typing = !!el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || '');
		const words = e.clipboardData?.getData('text/plain') || '';
		const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
		if (!write || (typing && el.ownerDocument === document)) return;
		if (files.length && !words) {
			e.preventDefault();
			e.stopPropagation();
			addFiles(files, null);
		} else if (!typing) {
			const clip = readClip();
			if (clip && (clip.said === undefined || clip.said === words.trim())) {
				e.preventDefault();
				paste();
			}
		}
	};
	const key = (e: KeyboardEvent) => {
		const el = e.target as HTMLElement;
		const typing = !!el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
		const inFrame = el.ownerDocument !== document;
		if (inFrame) setChip(null);
		if ((e.metaKey || e.ctrlKey) && !e.altKey && ['z', 'y'].includes(e.key.toLowerCase())) {
			// A field of the panel undoes its own typing.
			if (typing && !inFrame) return;
			e.preventDefault();
			dispatch({ type: e.shiftKey || e.key.toLowerCase() === 'y' ? 'redo' : 'undo' });
		} else if (e.key === 'Escape' && inFrame) {
			// Out of the words first, then out of the block.
			if (typing) (el as any).blur?.();
			else select(null);
		} else if (e.key === '/' && inFrame && write && el.dataset.empty !== undefined && hit && ['text', 'heading'].includes(hit.block.type)) {
			e.preventDefault();
			const at = onPage(el);
			setAdding({ to: { after: hit.block.id }, instead: hit.block.id, at: { ...at, left: at.left + 150 } });
		} else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && !typing && selection && write) {
			e.preventDefault();
			step(selection.id, e.key === 'ArrowUp' ? -1 : 1);
		} else if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && !typing && write && ['c', 'x', 'v', 'd'].includes(e.key.toLowerCase())) {
			const k = e.key.toLowerCase();
			// Words that are marked on the panel are copied as words.
			if (k !== 'v' && (!selection || (k !== 'd' && !inFrame && String(window.getSelection() || '')))) return;
			if (k === 'd') {
				e.preventDefault();
				copy(selection!);
			} else if (k === 'v') {
				// A picture in the clipboard comes as a paste of its own (Canvas).
				// What's pasted comes with the browser's own event (pasted, below); some don't send it where nothing is typed.
				clearTimeout(pasting.current);
				pasting.current = window.setTimeout(paste, 200);
			} else if (toClip(selection!)) {
				e.preventDefault();
				if (k === 'x') drop(selection!);
			}
		} else if ((e.key === 'Delete' || e.key === 'Backspace') && !typing && inFrame && selection && write) {
			e.preventDefault();
			drop(selection);
		}
	};
	const keys = useRef(key);
	const pastes = useRef<(e: ClipboardEvent) => void>(() => undefined);
	keys.current = key;
	pastes.current = pasted;
	// A picture let go beside the email mustn't open in the place of the whole panel.
	useEffect(() => {
		const stop = (e: globalThis.DragEvent) => e.dataTransfer?.types.includes('Files') && e.preventDefault();
		window.addEventListener('dragover', stop);
		window.addEventListener('drop', stop);
		return () => {
			window.removeEventListener('dragover', stop);
			window.removeEventListener('drop', stop);
		};
	}, []);
	useEffect(() => {
		const on = (e: KeyboardEvent) => !document.querySelector('[role="dialog"][data-state="open"]') && keys.current(e);
		const onPaste = (e: ClipboardEvent) => !document.querySelector('[role="dialog"][data-state="open"]') && pastes.current(e);
		window.addEventListener('keydown', on);
		window.addEventListener('paste', onPaste);
		return () => {
			window.removeEventListener('keydown', on);
			window.removeEventListener('paste', onPaste);
		};
	}, []);

	const pickPicture = (id: string) => setTimeout(() => document.querySelector<HTMLElement>(`[data-pick="${id}"]`)?.click(), 60);
	const nameInSubject = (d: { key: string }) => {
		const at = subject.current?.selectionStart ?? mail.subject.length;
		const other = otherwiseFor(d.key, mail.subject);
		change(m => ({ ...m, subject: `${m.subject.slice(0, at)}{{${d.key}${other ? `|${other}` : ''}}}${m.subject.slice(at)}`.slice(0, 200) }));
	};
	const loadTheirs = async () => {
		try {
			dispatch({ type: 'load', mail: await store.latest() });
			saver.loaded();
		} catch (e) {
			failed(e);
		}
	};

	/** The next page starts from what's saved, so what was just typed goes first. Not saved, it stays here and says why. */
	const leave = async (e: MouseEvent) => {
		if (!['waiting', 'saving'].includes(saver.status) || e.metaKey || e.ctrlKey) return;
		e.preventDefault();
		if (await saver.settle()) router.push(projectHref(back.href));
	};

	const lang = /[\u0980-\u09ff]/.test(JSON.stringify(doc.rows).replace(/৳/g, '')) ? 'bn' : 'en';
	const palette = (
		<Left
			tab={tab}
			onTab={setTab}
			doc={doc}
			brand={brand}
			lang={lang}
			footer={hasFooter(doc)}
			selection={selection}
			onAdd={add}
			onColumns={addColumns}
			onSection={addSection}
			onSelect={x => {
				select(x);
				setSheet(null);
			}}
			onPlace={place}
			onStep={step}
		/>
	);

	const settings = hit ? (
		<LookContext.Provider value={frameOf(hit.row, look).columns[hit.column].look}>
			<Head title={NAMES[hit.block.type]}>
				<Button size='xs' variant='ghost' color='fg.muted' onClick={() => select({ kind: 'row', id: hit.row.id })}>
					Its section
				</Button>
			</Head>
			<BlockSettings key={hit.block.id} block={hit.block} brand={brand} set={(patch, k) => design(d => patchBlock(d, hit.block.id, patch), k && `${hit.block.id}.${k}`)} onEditPicture={hit.block.type === 'image' && hit.block.src ? () => setCutting({ id: hit.block.id, src: (hit.block as any).src }) : undefined} />
			<RemoveButton onClick={() => drop({ kind: 'block', id: hit.block.id })}>Delete</RemoveButton>
		</LookContext.Provider>
	) : row ? (
		<LookContext.Provider value={look}>
			<Head title='Section' />
			<RowSettings key={row.id} row={row} set={(patch, k) => design(d => patchRow(d, row.id, patch), k && `${row.id}.${k}`)} onLayout={l => design(d => relayout(d, row.id, l))} onColumn={(i, patch, k) => design(d => patchColumn(d, row.id, i, patch), k && `${row.id}.${k}`)} onKeep={() => setKeeping(row)} />
			<RemoveButton onClick={() => drop({ kind: 'row', id: row.id })}>Delete section</RemoveButton>
		</LookContext.Provider>
	) : (
		<LookContext.Provider value={null}>
			<Head title='Look of this email' />
			<LookSettings settings={doc.settings} brand={brand} set={(patch, k) => design(d => ({ ...d, settings: { ...d.settings, ...patch } }), k && `look.${k}`)} />
		</LookContext.Provider>
	);

	const SAID = { saved: 'Saved', waiting: 'Saving…', saving: 'Saving…', error: 'Not saved', changed: 'Not saved' }[saver.status];
	return (
		<Flex direction='column' h='calc(100dvh - var(--chakra-spacing-14))' minH='480px'>
			<Flex align='center' gap={1.5} px={{ base: 2, md: 3 }} py={2} borderBottomWidth='1px' borderColor='border' bg='bg.panel' flexShrink={0}>
				<IconButton asChild size='xs' variant='ghost' aria-label={back.label} title={back.label}>
					<NextLink href={projectHref(back.href)} onClick={leave}>
						<ArrowLeft size={16} />
					</NextLink>
				</IconButton>
				<Input size='xs' variant='outline' borderColor='transparent' _hover={{ borderColor: 'border' }} fontSize='14px' fontWeight='600' maxW='240px' minW='80px' aria-label='Name of this email' placeholder={nameHint} value={mail.name} maxLength={80} readOnly={!write} onChange={e => change(m => ({ ...m, name: e.target.value }), 'name')} />
				{write && (
					<Flex align='center' gap={1} fontSize='12px' color={saver.status === 'error' || saver.status === 'changed' ? 'red.fg' : 'fg.muted'} title={saver.message || undefined} aria-live='polite' data-testid='saved' whiteSpace='nowrap'>
						{saver.status === 'saved' && <Check size={13} />}
						<Box as='span' display={{ base: saver.status === 'saved' ? 'none' : 'inline', md: 'inline' }} color='inherit' fontSize='inherit'>
							{SAID}
						</Box>
					</Flex>
				)}
				<Box flex={1} />
				{write && (
					<>
						<IconButton size='xs' variant='ghost' aria-label='Undo' title='Undo' disabled={!state.past.length} onClick={() => dispatch({ type: 'undo' })}>
							<Undo2 size={16} />
						</IconButton>
						<IconButton size='xs' variant='ghost' aria-label='Redo' title='Redo' disabled={!state.future.length} onClick={() => dispatch({ type: 'redo' })}>
							<Redo2 size={16} />
						</IconButton>
					</>
				)}
				<Flex display={{ base: 'none', lg: 'flex' }} bg='bg.muted' borderRadius='md' p='2px' mx={1} role='group' aria-label='How it’s shown'>
					{SEE.map(([v, name, Icon]) => (
						<IconButton key={v} size='xs' h='26px' variant='ghost' aria-label={name} title={name} aria-pressed={see === v} bg={see === v ? 'bg' : 'transparent'} onClick={() => setSee(v)}>
							<Icon size={15} />
						</IconButton>
					))}
				</Flex>
				{write && <Health health={health} onBlock={id => select({ kind: 'block', id })} onFixPictures={fixPictures} fixing={pictures.busy} />}
				{write && (
					<Menu.Root>
						<Menu.Trigger asChild>
							<IconButton size='xs' variant='ghost' aria-label='More' title='More'>
								<MoreHorizontal size={16} />
							</IconButton>
						</Menu.Trigger>
						<Portal>
							<Menu.Positioner zIndex='popover'>
								<Menu.Content minW='210px'>
									<Menu.Item value='preview' display={{ base: 'flex', md: 'none' }} onClick={() => setPreview(true)}>
										<Eye size={14} />
										Preview and test
									</Menu.Item>
									<Menu.Item value='ai' onClick={() => setDialog('ai')}>
										<Sparkles size={14} />
										Write it with your AI
									</Menu.Item>
									<Menu.Item value='versions' onClick={() => setDialog('versions')}>
										<History size={14} />
										Earlier versions
									</Menu.Item>
									<Menu.Item value='html' onClick={() => html('copy')}>
										<Code size={14} />
										Copy its HTML
									</Menu.Item>
									<Menu.Item value='file' onClick={() => html('file')}>
										<Download size={14} />
										Download as a web page
									</Menu.Item>
									<Menu.Item value='keys' onClick={() => setDialog('keys')}>
										<Keyboard size={14} />
										Keyboard shortcuts
									</Menu.Item>
								</Menu.Content>
							</Menu.Positioner>
						</Portal>
					</Menu.Root>
				)}
				{write && (
					<Button size='xs' px={3} variant='outline' display={{ base: 'none', md: 'inline-flex' }} onClick={() => setPreview(true)}>
						<Eye size={14} />
						Preview and test
					</Button>
				)}
				<Button asChild size='xs' px={3}>
					<NextLink href={projectHref(back.href)} onClick={leave}>
						Done
					</NextLink>
				</Button>
			</Flex>

			{saver.status === 'changed' && (
				<Box px={3} pt={3}>
					<Note
						tone='warning'
						action={
							<Flex gap={2}>
								<Button size='xs' px={3} variant='outline' onClick={loadTheirs}>
									Use theirs
								</Button>
								<Button size='xs' px={3} onClick={saver.keepMine}>
									Keep mine
								</Button>
							</Flex>
						}>
						{saver.message} Keep one of the two.
					</Note>
				</Box>
			)}
			{saver.status === 'error' && (
				<Box px={3} pt={3}>
					<Note tone='error' action={<Button size='xs' px={3} variant='outline' onClick={saver.now}>Try again</Button>}>
						Not saved. {saver.message}
					</Note>
				</Box>
			)}

			<Flex flex={1} minH={0}>
				{write && (
					<Box display={{ base: 'none', lg: 'block' }} w='248px' flexShrink={0} borderRightWidth='1px' borderColor='border' overflowY='auto' p={4}>
						{palette}
					</Box>
				)}
				<Flex direction='column' flex={1} minW={0}>
					<Flex direction='column' gap={1} px={4} py={2} borderBottomWidth='1px' borderColor='border' flexShrink={0}>
						<Flex align='center' gap={2}>
							<Text as='label' fontSize='12px' color='fg.muted' w='54px' flexShrink={0} {...({ htmlFor: 'e-subject' } as any)}>
								Subject
							</Text>
							<Input ref={subject} id='e-subject' size='xs' variant='flushed' fontSize='14px' value={mail.subject} maxLength={200} readOnly={!write} placeholder='What’s it about? Short is best' onChange={e => change(m => ({ ...m, subject: e.target.value }), 'subject')} />
							{write && (
								<Box flexShrink={0}>
									<NameMenu details={details} name='Add their name to the subject' onPick={nameInSubject}>
										<Box as='span' display={{ base: 'none', sm: 'inline' }}>
											Add their name
										</Box>
									</NameMenu>
								</Box>
							)}
						</Flex>
						<Flex align='center' gap={2}>
							<Text as='label' fontSize='12px' color='fg.muted' w='54px' flexShrink={0} {...({ htmlFor: 'e-preview' } as any)}>
								Preview
							</Text>
							<Input id='e-preview' size='xs' variant='flushed' fontSize='13px' value={mail.preview} maxLength={200} readOnly={!write} placeholder='The words the inbox shows after the subject' onChange={e => change(m => ({ ...m, preview: e.target.value }), 'preview')} />
						</Flex>
					</Flex>
					{write && (
						<Box px={3} py={1} borderBottomWidth='1px' borderColor='border' flexShrink={0}>
							<FormatBar frame={frame} block={hit && isTyped(hit.block.type) ? hit.block.id : null} rich={isRich(hit?.block.type)} chip={chip} look={look} details={details} />
						</Box>
					)}
					<Flex flex={1} minH={0}>
					<Box flex={1} minW={0} bg='bg.muted' position='relative'>
						{pictures.busy && (
							<Flex position='absolute' zIndex={2} left='50%' top={3} transform='translateX(-50%)' align='center' gap={2} bg='bg.inverted' color='fg.inverted' borderRadius='full' px={3} py={1.5} fontSize='12px' role='status'>
								<Spinner size='xs' />
								Getting your picture ready
							</Flex>
						)}
						<Canvas
							doc={doc}
							brand={brand}
							width={see === 'phone' ? 375 : '100%'}
							selection={write ? selection : null}
							write={write}
							details={details}
							names={NAMES}
							onSelect={select}
							onType={type}
							onDrop={place}
							onNudge={step}
							onCopy={copy}
							onRemove={drop}
							onPicture={pickPicture}
							onKeep={keepRow}
							onEditPicture={id => {
								const b = find(doc, id)?.block;
								if (b?.type === 'image' && b.src) setCutting({ id, src: b.src });
							}}
							onInsert={(to, at) => setAdding({ to, at })}
							onResize={w => ('row' in w ? design(d => patchRow(d, w.row, { widths: w.widths }), `${w.row}.widths`) : design(d => patchBlock(d, w.block, w.patch), `${w.block}.pull`))}
							onFiles={addFiles}
							onPaste={pasted}
							onChip={setChip}
							onReady={setFrame}
							onKey={key}
						/>
					</Box>
					{see === 'both' && (
						<Flex direction='column' display={{ base: 'none', lg: 'flex' }} w='340px' flexShrink={0} borderLeftWidth='1px' borderColor='border' bg='bg.muted' p={3} gap={2} data-testid='live'>
							<Flex justify='space-between' align='center'>
								<Text fontSize='12px' color='fg.muted'>
									As it arrives on a phone
								</Text>
								<Button size='2xs' px={2} variant={dark ? 'solid' : 'outline'} aria-pressed={dark} onClick={() => setDark(d => !d)}>
									<Moon size={12} />
									Dark mode
								</Button>
							</Flex>
							<Box flex={1} minH={0} borderRadius='xl' borderWidth='5px' borderColor='gray.800' overflow='hidden'>
								<LiveEmail doc={doc} brand={brand} dark={dark} width='100%' title='The email on a phone' />
							</Box>
							{dark && (
								<Text fontSize='12px' color='fg.muted' lineHeight='1.5'>
									Apps each do this their own way. This is the strongest, close to Gmail’s on an iPhone.
								</Text>
							)}
						</Flex>
					)}
					</Flex>
					{write && (
						<Flex display={{ base: 'flex', lg: 'none' }} gap={2} p={2} borderTopWidth='1px' borderColor='border' bg='bg.panel' flexShrink={0}>
							<Button flex={1} size='sm' onClick={() => setSheet('add')}>
								<Plus size={15} />
								Add
							</Button>
							<Button flex={1} size='sm' variant='outline' onClick={() => setSheet('edit')}>
								<SlidersHorizontal size={15} />
								{hit ? NAMES[hit.block.type] : row ? 'Section' : 'Look'}
							</Button>
						</Flex>
					)}
				</Flex>
				{write && (
					<Box display={{ base: 'none', lg: 'block' }} w='304px' flexShrink={0} borderLeftWidth='1px' borderColor='border' overflowY='auto' p={4} data-testid='settings'>
						{settings}
					</Box>
				)}
			</Flex>

			<Dialog isOpen={!!sheet} onClose={() => setSheet(null)} size='sm' forceModal>
				<DialogHeader divider>{sheet === 'add' ? 'Add to the email' : 'Settings'}</DialogHeader>
				<DialogCloseButton />
				<DialogBody>{sheet === 'add' ? palette : settings}</DialogBody>
			</Dialog>
			{adding && <InsertMenu at={adding.at} lang={lang} noFooter={hasFooter(doc)} onPick={addHere} onClose={() => setAdding(null)} />}
			<PictureEditor src={cutting?.src || null} onClose={() => setCutting(null)} onDone={src => cutting && design(d => patchBlock(d, cutting.id, { src }))} />
			<KeepSection row={keeping} onClose={() => setKeeping(null)} />
			<Versions open={dialog === 'versions'} onClose={() => setDialog(null)} of={of} brand={brand} onBack={replaceAll} />
			<WithAI open={dialog === 'ai'} onClose={() => setDialog(null)} brand={brand} mail={mail} onMade={replaceAll} />
			<Shortcuts open={dialog === 'keys'} onClose={() => setDialog(null)} />
			<Preview open={preview} onClose={() => setPreview(false)} mail={mail} tested={!!view.mail?.tested} canSetup={view.can.setup} onBlock={id => select({ kind: 'block', id })} />
		</Flex>
	);
};

export default Designer;
