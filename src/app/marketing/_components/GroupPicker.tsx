'use client';

import { FC, useState } from 'react';
import { Box, Button, Flex, Input, Text } from '@chakra-ui/react';
import { Check, Plus } from 'lucide-react';
import { useGetMarketingGroupsQuery, useSaveMarketingGroupMutation } from '@/components/library/store/services/marketingApi';
import { num } from '../_lib/format';
import { failed, help } from './ui';

/** Groups to tick, with how many people are in each; a new one can be made on the spot. */
const GroupPicker: FC<{ value: string[]; onChange: (ids: string[]) => void; handOnly?: boolean; canAdd?: boolean; hide?: string[]; count?: 'people' | 'sms' | 'mail' }> = ({ value, onChange, handOnly, canAdd, hide = [], count = 'people' }) => {
	const { data } = useGetMarketingGroupsQuery();
	const [adding, setAdding] = useState<string | null>(null);
	const [save, saving] = useSaveMarketingGroupMutation();
	const list = (data?.doc || []).filter(g => (!handOnly || g.kind === 'hand') && !hide.includes(g._id));
	const toggle = (id: string) => onChange(value.includes(id) ? value.filter(v => v !== id) : [...value, id]);
	const add = async () => {
		if (!adding?.trim()) return setAdding(null);
		try {
			const g = await save({ body: { name: adding.trim(), kind: 'hand' } }).unwrap();
			onChange([...value, g._id]);
			setAdding(null);
		} catch (e) {
			failed(e);
		}
	};
	return (
		<Box>
			<Flex gap={2} wrap='wrap' role='group'>
				{list.map(g => {
					const on = value.includes(g._id);
					return (
						<Button key={g._id} size='sm' px={3} variant='outline' role='checkbox' aria-checked={on} bg={on ? 'bg.subtle' : undefined} borderColor={on ? 'fg.muted' : 'border'} onClick={() => toggle(g._id)}>
							{on && <Check size={14} />}
							{g.name}
							<Text as='span' color='fg.muted' fontSize='12px'>
								{num(g[count])}
							</Text>
						</Button>
					);
				})}
				{canAdd &&
					(adding === null ? (
						<Button size='sm' px={3} variant='ghost' onClick={() => setAdding('')}>
							<Plus size={14} />
							New group
						</Button>
					) : (
						<Flex gap={1}>
							<Input
								size='sm'
								w='170px'
								autoFocus
								value={adding}
								maxLength={80}
								placeholder='Group name'
								onChange={e => setAdding(e.target.value)}
								onKeyDown={e => {
									if (e.key === 'Enter') {
										e.preventDefault();
										add();
									}
									if (e.key === 'Escape') {
										e.stopPropagation();
										setAdding(null);
									}
								}}
							/>
							<Button size='sm' px={3} loading={saving.isLoading} onClick={add}>
								Add
							</Button>
						</Flex>
					))}
			</Flex>
			{!list.length && !canAdd && <Text {...help}>No groups yet.</Text>}
		</Box>
	);
};

export default GroupPicker;
