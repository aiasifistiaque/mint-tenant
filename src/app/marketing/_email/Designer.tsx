'use client';

import { FC, MouseEvent, ReactNode, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { Box, Button, Flex, IconButton, Input, Text } from '@chakra-ui/react';
import { ArrowLeft, Check, Eye, Monitor, Plus, Redo2, SlidersHorizontal, Smartphone, Undo2 } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogHeader } from '@/components/library';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import GuideLink from '@/components/library/tenant/GuideLink';
import type { MarketingView } from '@/components/library/store/services/marketingApi';
import { Note, failed } from '../_components/ui';
import { BLOCKS, NAMES } from './blocks';
import Canvas, { grab, isRich, isTyped, letGo, type Dragged } from './Canvas';
import { LayoutPick, LookContext } from './controls';
import { lookOf, lookOn, toneOf } from './draw';
import FormatBar, { NameMenu, otherwiseFor } from './FormatBar';
import Preview from './Preview';
import { BlockSettings, LookSettings, RemoveButton, RowSettings } from './Settings';
import { copyBlock, copyRow, find, hasFooter, insert, move, moveRow, newBlock, newRow, nudge, patchBlock, patchRow, placeFor, reducer, relayout, remove, removeRow, start, type Mail, type Selection, type Target } from './store';
import type { BlockType, Brand, EmailDoc, Layout } from './types';
import { useSaver, type Store } from './useSaver';
import { DETAILS } from './words';

/**
 * The email designer (backend docs/marketing/EMAIL_SMS.md E9, ES-12): blocks on the left, the email in the middle, what's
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
};

const Designer: FC<DesignerProps> = ({ initial, brand, view, store, back, block, nameHint = 'Name' }) => {
	const router = useRouter();
	const [state, dispatch] = useReducer(reducer, initial, m => ({ ...start(m), selection: block && find(m.design, block) ? { kind: 'block' as const, id: block } : null }));
	const { mail, selection } = state;
	const doc = mail.design;
	const write = view.can.write;
	const saver = useSaver(state, store);
	const [phone, setPhone] = useState(false);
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
			(el as any).blur?.();
			select(null);
		} else if ((e.key === 'Delete' || e.key === 'Backspace') && !typing && inFrame && selection && write) {
			e.preventDefault();
			drop(selection);
		}
	};
	const keys = useRef(key);
	keys.current = key;
	useEffect(() => {
		const on = (e: KeyboardEvent) => !document.querySelector('[role="dialog"][data-state="open"]') && keys.current(e);
		window.addEventListener('keydown', on);
		return () => window.removeEventListener('keydown', on);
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

	const palette = (
		<>
			<Head title='Add'>
				<GuideLink section='marketing-designer' label='Guide' />
			</Head>
			<Box display='grid' gridTemplateColumns='1fr 1fr' gap={2}>
				{BLOCKS.map(b => {
					const off = b.type === 'footer' && hasFooter(doc);
					return (
						<Flex
							key={b.type}
							as='button'
							title={off ? 'This email has its footer' : b.hint}
							direction='column'
							align='center'
							justify='center'
							gap={1.5}
							h='64px'
							borderWidth='1px'
							borderColor='border'
							borderRadius='md'
							fontSize='12px'
							bg='bg.panel'
							cursor={off ? 'default' : 'grab'}
							opacity={off ? 0.45 : 1}
							_hover={off ? undefined : { borderColor: 'fg.muted' }}
							{...({ disabled: off } as any)}
							draggable={!off}
							onDragStart={(e: any) => grab(e, { kind: 'new', type: b.type })}
							onDragEnd={letGo}
							onClick={() => add(b.type)}>
							<b.icon size={17} strokeWidth={1.75} />
							{b.name}
						</Flex>
					);
				})}
			</Box>
			<Text fontSize='13px' fontWeight='600' mt={5} mb={2}>
				Side by side
			</Text>
			<LayoutPick skip='1' onPick={addColumns} onDragStart={(e, layout) => grab(e, { kind: 'columns', layout })} onDragEnd={letGo} />
			<Text fontSize='12px' color='fg.muted' mt={2} lineHeight='1.5'>
				On a phone, columns go under each other.
			</Text>
		</>
	);

	const settings = hit ? (
		<LookContext.Provider value={hit.row.background ? lookOn(look, toneOf(hit.row.background, look)!) : look}>
			<Head title={NAMES[hit.block.type]}>
				<Button size='xs' variant='ghost' color='fg.muted' onClick={() => select({ kind: 'row', id: hit.row.id })}>
					Its section
				</Button>
			</Head>
			<BlockSettings key={hit.block.id} block={hit.block} brand={brand} set={(patch, k) => design(d => patchBlock(d, hit.block.id, patch), k && `${hit.block.id}.${k}`)} />
			<RemoveButton onClick={() => drop({ kind: 'block', id: hit.block.id })}>Delete</RemoveButton>
		</LookContext.Provider>
	) : row ? (
		<LookContext.Provider value={look}>
			<Head title='Section' />
			<RowSettings key={row.id} row={row} set={(patch, k) => design(d => patchRow(d, row.id, patch), k && `${row.id}.${k}`)} onLayout={l => design(d => relayout(d, row.id, l))} />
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
			<Flex align='center' gap={1.5} px={3} py={2} borderBottomWidth='1px' borderColor='border' bg='bg.panel' flexShrink={0}>
				<IconButton asChild size='xs' variant='ghost' aria-label={back.label} title={back.label}>
					<NextLink href={projectHref(back.href)} onClick={leave}>
						<ArrowLeft size={16} />
					</NextLink>
				</IconButton>
				<Input size='xs' variant='outline' borderColor='transparent' _hover={{ borderColor: 'border' }} fontSize='14px' fontWeight='600' maxW='240px' minW='80px' aria-label='Name of this email' placeholder={nameHint} value={mail.name} maxLength={80} readOnly={!write} onChange={e => change(m => ({ ...m, name: e.target.value }), 'name')} />
				{write && (
					<Flex align='center' gap={1} fontSize='12px' color={saver.status === 'error' || saver.status === 'changed' ? 'red.fg' : 'fg.muted'} title={saver.message || undefined} aria-live='polite' data-testid='saved' whiteSpace='nowrap'>
						{saver.status === 'saved' && <Check size={13} />}
						{SAID}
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
				<Flex display={{ base: 'none', lg: 'flex' }} bg='bg.muted' borderRadius='md' p='2px' mx={1} role='group' aria-label='Width'>
					{([false, true] as const).map(p => (
						<IconButton key={String(p)} size='xs' h='26px' variant='ghost' aria-label={p ? 'On a phone' : 'On a computer'} title={p ? 'On a phone' : 'On a computer'} aria-pressed={phone === p} bg={phone === p ? 'bg' : 'transparent'} onClick={() => setPhone(p)}>
							{p ? <Smartphone size={15} /> : <Monitor size={15} />}
						</IconButton>
					))}
				</Flex>
				{write && (
					<Button size='xs' px={3} variant='outline' onClick={() => setPreview(true)}>
						<Eye size={14} />
						<Box as='span' display={{ base: 'none', sm: 'inline' }}>
							Preview and test
						</Box>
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
					<Box display={{ base: 'none', lg: 'block' }} w='232px' flexShrink={0} borderRightWidth='1px' borderColor='border' overflowY='auto' p={4}>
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
					<Box flex={1} minH={0} bg='bg.muted'>
						<Canvas
							doc={doc}
							brand={brand}
							width={phone ? 375 : '100%'}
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
							onChip={setChip}
							onReady={setFrame}
							onKey={key}
						/>
					</Box>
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
			<Preview open={preview} onClose={() => setPreview(false)} mail={mail} tested={!!view.mail?.tested} canSetup={view.can.setup} onBlock={id => select({ kind: 'block', id })} />
		</Flex>
	);
};

export default Designer;
