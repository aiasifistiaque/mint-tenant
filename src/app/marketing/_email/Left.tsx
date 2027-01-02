'use client';

import { DragEvent, FC, ReactNode, useMemo, useState } from 'react';
import { Box, Button, Flex, IconButton, Menu, Portal, Skeleton, Text } from '@chakra-ui/react';
import { EyeOff, GripVertical, MoreHorizontal } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogFooter, DialogHeader, DiscardButton, PromptDialog } from '@/components/library';
import { styles } from '@/components/library/config';
import GuideLink from '@/components/library/tenant/GuideLink';
import { useDeleteEmailSectionMutation, useGetEmailSectionsQuery, useNameEmailSectionMutation } from '@/components/library/store/services/marketingApi';
import type { KeptSection } from '@/components/library/store/services/marketingApi';
import { failed } from '../_components/ui';
import { errorText } from '../_lib/format';
import { BLOCKS, HIDDEN, NAMES, rowName } from './blocks';
import { grab, held, letGo, type Dragged } from './Canvas';
import { LayoutPick, Words } from './controls';
import EmailView from './EmailView';
import type { Selection, Target } from './store';
import type { BlockType, Brand, EmailDoc, EmailSettings, Layout, Row } from './types';

/** Beside the email: what can be added — blocks, whole sections — and the outline of what's in it (backend docs/marketing/EMAIL_SMS.md §23). */

const Title: FC<{ children: ReactNode; aside?: ReactNode }> = ({ children, aside }) => (
	<Flex justify='space-between' align='center' mb={2} mt={5} _first={{ mt: 0 }}>
		<Text fontSize='13px' fontWeight='600'>
			{children}
		</Text>
		{aside}
	</Flex>
);

const Blocks: FC<{ footer: boolean; onAdd: (t: BlockType) => void; onColumns: (l: Layout) => void }> = ({ footer, onAdd, onColumns }) => (
	<>
		<Box display='grid' gridTemplateColumns='1fr 1fr' gap={2}>
			{BLOCKS.map(b => {
				const off = b.type === 'footer' && footer;
				return (
					<Flex
						key={b.type}
						as='button'
						title={off ? 'This email has its footer' : b.hint}
						direction='column'
						align='center'
						justify='center'
						gap={1.5}
						h='60px'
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
						onClick={() => onAdd(b.type)}>
						<b.icon size={17} strokeWidth={1.75} />
						{b.name}
					</Flex>
				);
			})}
		</Box>
		<Title>Side by side</Title>
		<LayoutPick skip='1' onPick={onColumns} onDragStart={(e, layout) => grab(e, { kind: 'columns', layout })} onDragEnd={letGo} />
		<Text fontSize='12px' color='fg.muted' mt={2} lineHeight='1.5'>
			On a phone, columns go under each other, unless you choose otherwise.
		</Text>
	</>
);

/* ---------------------------------------------------------- sections */

const GROUPS: Record<string, string> = { top: 'To open with', offer: 'Offers', products: 'Products', stories: 'Stories', points: 'Reasons, steps and numbers', people: 'From people', details: 'Prices, times and answers', end: 'To end with' };

const Card: FC<{ row: Row; name: string; brand: Brand; settings: EmailSettings; onAdd: (r: Row) => void; children?: ReactNode }> = ({ row, name, brand, settings, onAdd, children }) => {
	const doc = useMemo<EmailDoc>(() => ({ version: 1, settings, rows: [row] }), [row, settings]);
	return (
		<Box position='relative'>
			<Box
				as='button'
				display='block'
				w='full'
				textAlign='left'
				title={`Add “${name}”`}
				borderWidth='1px'
				borderColor='border'
				borderRadius='md'
				overflow='hidden'
				cursor='grab'
				bg='bg.panel'
				_hover={{ borderColor: 'fg.muted' }}
				draggable
				onDragStart={(e: any) => grab(e, { kind: 'section', row })}
				onDragEnd={letGo}
				onClick={() => onAdd(row)}>
				<EmailView doc={doc} brand={brand} section label={name} maxH='190px' />
				<Text fontSize='12px' px={2.5} py={1.5} pr={children ? 9 : 2.5} borderTopWidth='1px' borderColor='border.muted' lineClamp={1}>
					{name}
				</Text>
			</Box>
			{children && (
				<Box position='absolute' right={1} bottom={0.5}>
					{children}
				</Box>
			)}
		</Box>
	);
};

const Sections: FC<{ brand: Brand; settings: EmailSettings; lang: 'en' | 'bn'; onAdd: (r: Row) => void }> = ({ brand, settings, lang: first, onAdd }) => {
	const [lang, setLang] = useState(first);
	const { data, error, refetch } = useGetEmailSectionsQuery(lang);
	const [rename, renaming] = useNameEmailSectionMutation();
	const [remove] = useDeleteEmailSectionMutation();
	const [naming, setNaming] = useState<KeptSection | null>(null);
	const [name, setName] = useState('');
	const [going, setGoing] = useState<KeptSection | null>(null);
	if (!data)
		return error ? (
			<Box fontSize='13px'>
				{errorText(error)}
				<Button size='xs' px={3} mt={2} variant='outline' display='block' onClick={refetch}>
					Try again
				</Button>
			</Box>
		) : (
			<Flex direction='column' gap={3}>
				{[1, 2, 3, 4].map(i => (
					<Skeleton key={i} h='110px' />
				))}
			</Flex>
		);
	return (
		<>
			<Title>Yours</Title>
			{data.mine.length ? (
				<Flex direction='column' gap={2.5}>
					{data.mine.map(s => (
						<Card key={s._id} row={s.row} name={s.name} brand={brand} settings={settings} onAdd={onAdd}>
							<Menu.Root>
								<Menu.Trigger asChild>
									<IconButton size='2xs' variant='ghost' aria-label={`“${s.name}”: more`}>
										<MoreHorizontal size={14} />
									</IconButton>
								</Menu.Trigger>
								<Portal>
									<Menu.Positioner zIndex='popover'>
										<Menu.Content>
											<Menu.Item
												value='name'
												onClick={() => {
													setName(s.name);
													setNaming(s);
												}}>
												Rename
											</Menu.Item>
											<Menu.Item value='delete' color='fg.error' onClick={() => setGoing(s)}>
												Delete
											</Menu.Item>
										</Menu.Content>
									</Menu.Positioner>
								</Portal>
							</Menu.Root>
						</Card>
					))}
				</Flex>
			) : (
				<Text fontSize='12px' color='fg.muted' lineHeight='1.5'>
					Click a section of your email, then “Save for later”. It’ll be here in every email.
				</Text>
			)}
			<Title
				aside={
					<Flex gap={1}>
						{(['en', 'bn'] as const).map(l => (
							<Button key={l} size='2xs' px={2} variant={lang === l ? 'subtle' : 'ghost'} aria-pressed={lang === l} onClick={() => setLang(l)}>
								{l === 'en' ? 'English' : 'বাংলা'}
							</Button>
						))}
					</Flex>
				}>
				Ready to use
			</Title>
			{Object.entries(GROUPS).map(([group, title]) => (
				<Box key={group} mb={4}>
					<Text fontSize='12px' color='fg.muted' mb={1.5}>
						{title}
					</Text>
					<Flex direction='column' gap={2.5}>
						{data.ready
							.filter(s => s.group === group)
							.map(s => (
								<Card key={s.key} row={s.row} name={s.name} brand={brand} settings={settings} onAdd={onAdd} />
							))}
					</Flex>
				</Box>
			))}
			<Dialog isOpen={!!naming} onClose={() => setNaming(null)} size='sm' forceModal>
				<DialogHeader divider>Rename the section</DialogHeader>
				<DialogCloseButton />
				<DialogBody>
					<Words label='Name' value={name} max={80} onChange={v => setName(v || '')} />
				</DialogBody>
				<DialogFooter>
					<DiscardButton onClick={() => setNaming(null)}>Cancel</DiscardButton>
					<Button
						{...(styles.MODAL_BUTTON as any)}
						disabled={!name.trim()}
						loading={renaming.isLoading}
						onClick={() =>
							rename({ id: naming!._id, name: name.trim() })
								.unwrap()
								.then(() => setNaming(null), failed)
						}>
						Save
					</Button>
				</DialogFooter>
			</Dialog>
			<PromptDialog
				open={!!going}
				onClose={() => setGoing(null)}
				title={`Delete “${going?.name || ''}”?`}
				description='Emails that already have it keep it.'
				confirmLabel='Delete'
				onConfirm={() => {
					remove(going!._id).unwrap().catch(failed);
					setGoing(null);
				}}
			/>
		</>
	);
};

/* ----------------------------------------------------------- outline */

const Outline: FC<{ doc: EmailDoc; selection: Selection; onSelect: (s: Selection) => void; onPlace: (what: Dragged, to: Target) => void; onStep: (id: string, by: -1 | 1) => void }> = ({ doc, selection, onSelect, onPlace, onStep }) => {
	const [line, setLine] = useState<string | null>(null);
	/** Over the upper or the lower half of something. */
	const after = (e: DragEvent) => {
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
		return e.clientY > r.top + r.height / 2;
	};
	const target = (key: string, to: (after: boolean) => Target | null) => ({
		onDragOver: (e: DragEvent) => {
			if (!held() || !to(after(e))) return;
			e.preventDefault();
			e.stopPropagation();
			setLine(`${key}${after(e) ? '+' : '-'}`);
		},
		onDrop: (e: DragEvent) => {
			const what = held();
			const at = to(after(e));
			if (!what || !at) return;
			e.preventDefault();
			e.stopPropagation();
			onPlace(what, at);
			letGo();
			setLine(null);
		},
	});
	const mark = (key: string) => ({ boxShadow: line === `${key}-` ? 'inset 0 2px 0 0 #2563eb' : line === `${key}+` ? 'inset 0 -2px 0 0 #2563eb' : undefined });
	const item = (kind: 'row' | 'block', id: string, name: string, aside: ReactNode, to: (after: boolean) => Target | null, deep = false) => {
		const on = selection?.kind === kind && selection.id === id;
		return (
			<Flex
				key={id}
				align='center'
				gap={1}
				pl={deep ? 5 : 1}
				pr={2}
				h='30px'
				borderRadius='sm'
				bg={on ? 'bg.emphasized' : undefined}
				_hover={on ? undefined : { bg: 'bg.muted' }}
				{...mark(id)}
				{...target(id, to)}
				draggable
				onDragStart={(e: any) => grab(e, { kind, id })}
				onDragEnd={() => {
					letGo();
					setLine(null);
				}}>
				<Box color='fg.subtle' cursor='grab' flexShrink={0}>
					<GripVertical size={12} />
				</Box>
				<Text
					as='button'
					flex={1}
					minW={0}
					textAlign='left'
					fontSize='12.5px'
					fontWeight={deep ? '400' : '500'}
					lineClamp={1}
					aria-pressed={on}
					title='Alt and an arrow key move it'
					onClick={() => onSelect({ kind, id })}
					onKeyDown={(e: any) => {
						if (!e.altKey || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
						e.preventDefault();
						e.stopPropagation();
						onStep(id, e.key === 'ArrowUp' ? -1 : 1);
					}}>
					{name}
				</Text>
				{aside}
			</Flex>
		);
	};
	const hid = (hide?: 'phone' | 'computer') =>
		hide && (
			<Box color='fg.muted' title={HIDDEN[hide]} aria-label={HIDDEN[hide]} flexShrink={0}>
				<EyeOff size={12} />
			</Box>
		);
	return (
		<Box onDragLeave={e => !(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node) && setLine(null)}>
			<Text fontSize='12px' color='fg.muted' mb={3} lineHeight='1.5'>
				Everything in this email, from top to bottom. Click to find it, drag to move it.
			</Text>
			{doc.rows.map((row, r) => (
				<Box key={row.id} mb={1.5}>
					{item('row', row.id, rowName(row), hid(row.hide), a => (held()?.kind === 'block' && !a ? { at: r } : { at: r + (a ? 1 : 0) }))}
					{row.columns.map((c, i) => c.blocks.map((b, n) => item('block', b.id, NAMES[b.type], hid(b.hide), a => (held()?.kind === 'block' ? { row: row.id, column: i, index: n + (a ? 1 : 0) } : null), true)))}
				</Box>
			))}
			{!doc.rows.length && <Text fontSize='13px'>Nothing yet.</Text>}
		</Box>
	);
};

/* -------------------------------------------------------- the panel */

const TABS = [
	['blocks', 'Blocks'],
	['sections', 'Sections'],
	['outline', 'Outline'],
] as const;
export type LeftTab = (typeof TABS)[number][0];

const Left: FC<{
	tab: LeftTab;
	onTab: (t: LeftTab) => void;
	doc: EmailDoc;
	brand: Brand;
	lang: 'en' | 'bn';
	footer: boolean;
	selection: Selection;
	onAdd: (t: BlockType) => void;
	onColumns: (l: Layout) => void;
	onSection: (r: Row) => void;
	onSelect: (s: Selection) => void;
	onPlace: (what: Dragged, to: Target) => void;
	onStep: (id: string, by: -1 | 1) => void;
}> = p => (
	<>
		<Flex role='tablist' aria-label='Beside the email' bg='bg.muted' borderRadius='md' p='2px' mb={4}>
			{TABS.map(([key, name]) => (
				<Button key={key} role='tab' aria-selected={p.tab === key} flex={1} size='xs' h='26px' px={1} variant='ghost' bg={p.tab === key ? 'bg' : 'transparent'} fontWeight={p.tab === key ? '600' : '400'} onClick={() => p.onTab(key)}>
					{name}
				</Button>
			))}
		</Flex>
		{p.tab === 'blocks' && <Blocks footer={p.footer} onAdd={p.onAdd} onColumns={p.onColumns} />}
		{p.tab === 'sections' && <Sections brand={p.brand} settings={p.doc.settings} lang={p.lang} onAdd={p.onSection} />}
		{p.tab === 'outline' && <Outline doc={p.doc} selection={p.selection} onSelect={p.onSelect} onPlace={p.onPlace} onStep={p.onStep} />}
		<Box mt={5}>
			<GuideLink section={p.tab === 'sections' ? 'marketing-designer-sections' : 'marketing-designer'} label='Guide' />
		</Box>
	</>
);

export default Left;
