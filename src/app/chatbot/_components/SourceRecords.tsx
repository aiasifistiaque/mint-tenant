'use client';

import { FC, useEffect, useState } from 'react';
import { Box, Checkbox, Flex, Input, Skeleton, Text } from '@chakra-ui/react';
import { Search, X } from 'lucide-react';
import { Dropdown } from '@/components/library/cl';
import { useGetChatbotSourceRecordsQuery, type ChatbotSource, type ChatbotSourceMode } from '@/components/library/store/services/tenantApi';

const hint: any = { fontSize: '12px', color: 'fg.muted' };

const MODES: { value: ChatbotSourceMode; label: string }[] = [
	{ value: 'all', label: 'Every record' },
	{ value: 'only', label: 'Only the ones I pick' },
	{ value: 'except', label: 'All but the ones I pick' },
];

/**
 * Which records of a page the bot reads (backend docs/chatbot D5): all of them, only the picked ones, or all but the
 * picked ones — so a project, a client or one record can be kept out of (or be the only thing in) what the AI knows.
 */
const SourceRecords: FC<{ source: ChatbotSource; onChange: (patch: Partial<ChatbotSource>) => void }> = ({ source, onChange }) => {
	const mode = source.mode || 'all';
	const picked = source.records || [];
	const [typed, setTyped] = useState('');
	const [search, setSearch] = useState('');
	useEffect(() => {
		const t = setTimeout(() => setSearch(typed.trim()), 300);
		return () => clearTimeout(t);
	}, [typed]);

	const list = useGetChatbotSourceRecordsQuery({ route: source.route, search }, { skip: mode === 'all' });
	// The picked ones' names, even when they aren't in the search results
	const named = useGetChatbotSourceRecordsQuery({ route: source.route, ids: picked }, { skip: mode === 'all' || !picked.length });
	const nameOf = (id: string) => named.data?.doc.find(r => r._id === id)?.label || list.data?.doc.find(r => r._id === id)?.label || 'Record';

	const toggle = (id: string, on: boolean) => onChange({ records: on ? [...picked, id].slice(0, 300) : picked.filter(x => x !== id) });

	return (
		<Box
			mt={3}
			pt={3}
			borderTopWidth='1px'
			borderColor='border'>
			<Flex
				gap={2}
				align='center'
				wrap='wrap'>
				<Text
					fontSize='12.5px'
					fontWeight='600'>
					Which records
				</Text>
				<Box w='220px'>
					<Dropdown
						size='xs'
						value={mode}
						items={MODES}
						onChange={(v: string) => onChange({ mode: v as ChatbotSourceMode })}
					/>
				</Box>
				{mode !== 'all' && (
					<Text {...hint}>
						{picked.length
							? `${picked.length} picked — ${mode === 'only' ? 'the bot reads only these' : 'the bot never reads these'}`
							: mode === 'only'
							? 'None picked yet, so the bot reads nothing from this page'
							: 'None picked yet, so the bot reads every record'}
					</Text>
				)}
			</Flex>

			{mode !== 'all' && (
				<>
					{picked.length > 0 && (
						<Flex
							gap={1.5}
							wrap='wrap'
							mt={2.5}>
							{picked.map(id => (
								<Flex
									key={id}
									align='center'
									gap={1}
									pl={2.5}
									pr={1}
									h='24px'
									borderRadius='full'
									fontSize='12px'
									bg={mode === 'only' ? 'green.subtle' : 'red.subtle'}
									color={mode === 'only' ? 'green.fg' : 'red.fg'}>
									<Text
										maxW='220px'
										truncate>
										{nameOf(id)}
									</Text>
									<Box
										as='button'
										aria-label='Remove'
										display='flex'
										p={0.5}
										borderRadius='full'
										_hover={{ bg: 'blackAlpha.100' }}
										onClick={() => toggle(id, false)}>
										<X size={12} />
									</Box>
								</Flex>
							))}
						</Flex>
					)}

					<Flex
						align='center'
						gap={2}
						mt={2.5}
						maxW='360px'
						borderWidth='1px'
						borderColor='border'
						borderRadius='8px'
						px={2.5}>
						<Search
							size={13}
							opacity={0.5}
						/>
						<Input
							size='xs'
							variant='flushed'
							border='none'
							placeholder='Find a record…'
							value={typed}
							onChange={e => setTyped(e.target.value)}
						/>
					</Flex>
					<Box
						mt={1.5}
						maxW='360px'
						maxH='200px'
						overflowY='auto'
						borderWidth='1px'
						borderColor='border'
						borderRadius='8px'>
						{list.isFetching && !list.data ? (
							<Skeleton
								h='80px'
								m={2}
							/>
						) : list.data?.doc.length ? (
							list.data.doc.map(r => (
								<Flex
									key={r._id}
									px={2.5}
									py={1.5}
									_hover={{ bg: 'bg.muted' }}>
									<Checkbox.Root
										size='sm'
										checked={picked.includes(r._id)}
										onCheckedChange={d => toggle(r._id, !!d.checked)}>
										<Checkbox.HiddenInput />
										<Checkbox.Control />
										<Checkbox.Label fontSize='12.5px'>{r.label}</Checkbox.Label>
									</Checkbox.Root>
								</Flex>
							))
						) : (
							<Text
								{...hint}
								p={2.5}>
								{list.isError ? 'The records couldn’t be loaded — try again in a moment.' : search ? 'No record matches that.' : 'This page has no records yet.'}
							</Text>
						)}
					</Box>
					<Text
						{...hint}
						mt={1}>
						Shows the newest 50 — type to find others.
					</Text>
				</>
			)}
		</Box>
	);
};

export default SourceRecords;
