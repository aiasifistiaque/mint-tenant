'use client';

import { FC, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Flex, Input, Portal, Text } from '@chakra-ui/react';
import { Bookmark, LayoutTemplate } from 'lucide-react';
import { useGetEmailSectionsQuery } from '@/components/library/store/services/marketingApi';
import { ALSO, BLOCKS, COLUMNS, ColumnsIcon } from './blocks';
import type { Dragged } from './Canvas';

/** What can go in at a place on the email: opened by its "+", or "/" on an empty line. Typing narrows it; arrows and Enter pick. */

export type Where = { left: number; top: number; bottom: number };
type Item = { key: string; name: string; hint: string; also?: string; icon: any; what: Dragged; group: string };

/** Its name first, then another name for it, then the rest. */
const rank = (i: Item, q: string) => (i.name.toLowerCase().startsWith(q) ? 2 : ` ${i.also || ''}`.includes(` ${q}`) ? 1 : 0);

const W = 288;
const H = 340;

const InsertMenu: FC<{ at: Where; lang: 'en' | 'bn'; noFooter: boolean; onPick: (what: Dragged) => void; onClose: () => void }> = ({ at, lang, noFooter, onPick, onClose }) => {
	const [search, setSearch] = useState('');
	const [on, setOn] = useState(0);
	const list = useRef<HTMLDivElement>(null);
	const { data } = useGetEmailSectionsQuery(lang);
	const all = useMemo<Item[]>(
		() => [
			...BLOCKS.filter(b => !(noFooter && b.type === 'footer')).map(b => ({ key: b.type, name: b.name, hint: b.hint, also: ALSO[b.type], icon: b.icon, what: { kind: 'new', type: b.type } as Dragged, group: 'Blocks' })),
			...COLUMNS.filter(c => c.layout !== '1').map(c => ({ key: c.layout, name: c.name, hint: '', icon: ColumnsIcon, what: { kind: 'columns', layout: c.layout } as Dragged, group: 'Side by side' })),
			...(data?.mine || []).map(s => ({ key: s._id, name: s.name, hint: '', icon: Bookmark, what: { kind: 'section', row: s.row } as Dragged, group: 'Your sections' })),
			...(data?.ready || []).map(s => ({ key: s.key, name: s.name, hint: '', icon: LayoutTemplate, what: { kind: 'section', row: s.row } as Dragged, group: 'Ready sections' })),
		],
		[data, noFooter]
	);
	const q = search.trim().toLowerCase();
	// What starts with it first: "te" is Text before "Quote" and its hint.
	const shown = q ? all.filter(i => `${i.name} ${i.hint} ${i.also || ''}`.toLowerCase().includes(q)).sort((a, b) => rank(b, q) - rank(a, q)) : all;
	useEffect(() => setOn(0), [q]);
	useEffect(() => {
		// In braces: newer browsers answer with a promise, which an effect mustn't return.
		list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
	}, [on]);

	const key = (e: KeyboardEvent) => {
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			setOn(n => (shown.length ? (n + (e.key === 'ArrowDown' ? 1 : shown.length - 1)) % shown.length : 0));
		} else if (e.key === 'Enter') {
			e.preventDefault();
			if (shown[on]) onPick(shown[on].what);
		} else if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			onClose();
		}
	};
	const left = Math.max(8, Math.min(at.left - W / 2, window.innerWidth - W - 8));
	const below = at.bottom + H + 12 < window.innerHeight;
	const top = below ? at.bottom + 6 : Math.max(8, Math.min(at.top - H - 6, window.innerHeight - H - 8));
	return (
		<Portal>
			<Box position='fixed' inset={0} zIndex='popover' onClick={onClose} />
			<Flex direction='column' position='fixed' zIndex='popover' w={`${W}px`} maxH={`${H}px`} style={{ left, top }} bg='bg.panel' borderWidth='1px' borderColor='border' borderRadius='lg' boxShadow='lg' role='dialog' aria-label='Add here' onKeyDown={key}>
				<Box p={2} borderBottomWidth='1px' borderColor='border.muted'>
					<Input size='sm' autoFocus placeholder='What do you want to add?' aria-label='What do you want to add?' role='combobox' aria-expanded aria-controls='insert-list' aria-activedescendant={shown[on] ? `insert-${shown[on].key}` : undefined} value={search} onChange={e => setSearch(e.target.value)} />
				</Box>
				<Box ref={list} id='insert-list' role='listbox' aria-label='What can be added' overflowY='auto' p={1.5}>
					{shown.map((i, n) => (
						<Box key={i.key}>
							{!q && shown[n - 1]?.group !== i.group && (
								<Text fontSize='12px' fontWeight='600' color='fg.muted' px={2} pt={n ? 3 : 1} pb={1}>
									{i.group}
								</Text>
							)}
							<Flex id={`insert-${i.key}`} role='option' aria-selected={on === n} align='center' gap={2.5} px={2} py={1.5} borderRadius='md' cursor='pointer' bg={on === n ? 'bg.muted' : undefined} onMouseMove={() => setOn(n)} onClick={() => onPick(i.what)}>
								<Box flexShrink={0} color='fg.muted'>
									<i.icon size={15} strokeWidth={1.75} />
								</Box>
								<Box minW={0}>
									<Text fontSize='13px' lineClamp={1}>
										{i.name}
									</Text>
									{i.hint && q && (
										<Text fontSize='12px' color='fg.muted' lineClamp={1}>
											{i.hint}
										</Text>
									)}
								</Box>
							</Flex>
						</Box>
					))}
					{!shown.length && (
						<Text fontSize='13px' color='fg.muted' p={2}>
							Nothing called that.
						</Text>
					)}
				</Box>
			</Flex>
		</Portal>
	);
};

export default InsertMenu;
