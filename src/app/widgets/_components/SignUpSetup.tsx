'use client';

import { FC, useState } from 'react';
import { Box, Button, Flex, Input, Text } from '@chakra-ui/react';
import { Dropdown } from '@/components/library/cl';
import { useGetMarketingGroupsQuery, useGetMarketingQuery, useSaveMarketingGroupMutation } from '@/components/library/store/services/marketingApi';
import type { MarketingView } from '@/components/library/store/services/marketingApi';
import { LinkButton, Note, failed } from '@/app/marketing/_components/ui';
import { help, label } from './parts';

/**
 * The Sign-up form's own parts of its set-up (backend docs/marketing/EMAIL_SMS.md §20, ES-14): the group people go in, what
 * the project's Marketing can't do yet, and why the form can't be on.
 */

/** Why the form can't be on, or null. A server or a role that doesn't say: it answers when it's switched on. */
export const marketingMissing = (name: string, marketing?: MarketingView) =>
	name === 'signup' && marketing && marketing.status !== 'on' ? 'Marketing isn’t turned on yet. People who sign up become its contacts.' : null;

/** What to ask for to begin with: what this project can send. */
export const askFor = (m?: MarketingView) => (!m ? 'email' : m.channels.email && m.channels.sms ? 'both' : m.channels.sms ? 'phone' : 'email');

const NEW = '__new';

export const GroupField: FC<{ value: string; onChange: (id: string) => void }> = ({ value, onChange }) => {
	const { data: marketing } = useGetMarketingQuery();
	const { data, isError } = useGetMarketingGroupsQuery();
	const [name, setName] = useState<string | null>(null);
	const [save, saving] = useSaveMarketingGroupMutation();
	const groups = (data?.doc || []).filter(g => g.kind === 'hand');
	const make = async () => {
		if (!name?.trim()) return;
		try {
			onChange((await save({ body: { name: name.trim(), kind: 'hand' } }).unwrap())._id);
			setName(null);
		} catch (e) {
			failed(e);
		}
	};
	if (isError) return <Text {...help}>Your role can’t see Marketing’s groups. Someone who runs your marketing can choose one here.</Text>;
	return name === null ? (
		<Dropdown
			size='sm'
			value={value}
			onChange={(v: string) => (v === NEW ? setName('From the website') : onChange(v))}
			items={[
				{ value: '', label: 'No group' },
				...groups.map(g => ({ value: g._id, label: g.name })),
				// Chosen before, and gone since.
				...(value && data && !groups.some(g => g._id === value) ? [{ value, label: 'A group that was deleted' }] : []),
				...(marketing?.can.write ? [{ value: NEW, label: 'Make a new group…' }] : []),
			]}
		/>
	) : (
		<Flex gap={2}>
			<Input
				size='sm'
				autoFocus
				aria-label='Group name'
				value={name}
				maxLength={80}
				onChange={e => setName(e.target.value)}
				onKeyDown={e => {
					if (e.key === 'Enter') {
						e.preventDefault();
						make();
					}
					if (e.key === 'Escape') {
						e.stopPropagation();
						setName(null);
					}
				}}
			/>
			<Button size='sm' px={3} loading={saving.isLoading} disabled={!name.trim()} onClick={make}>
				Make it
			</Button>
			<Button size='sm' px={3} variant='ghost' onClick={() => setName(null)}>
				Cancel
			</Button>
		</Flex>
	);
};

/** Before the options: what Marketing here has still to have for what's asked. */
export const SignUpNotes: FC<{ ask: string; onMarketing?: () => void }> = ({ ask, onMarketing }) => {
	const { data: m } = useGetMarketingQuery();
	if (!m) return null;
	if (m.status !== 'on')
		return (
			<Box mb={4}>
				<Note
					tone='warning'
					action={
						onMarketing && m.can.setup ? (
							<Button size='xs' px={3} variant='outline' onClick={onMarketing}>
								Set up Marketing
							</Button>
						) : undefined
					}>
					Turn Marketing on first: people who sign up become its contacts. You can add the form now and switch it on after.
				</Note>
			</Box>
		);
	const no = [ask !== 'phone' && !m.channels.email && 'emails', ask !== 'email' && !m.channels.sms && 'SMS'].filter(Boolean);
	return no.length ? (
		<Box mb={4}>
			<Note
				action={
					m.can.setup ? (
						<LinkButton href='/marketing/settings' size='xs' variant='outline'>
							Settings
						</LinkButton>
					) : undefined
				}>
				{no[0] === 'emails'
					? 'You don’t send emails from Marketing yet. Addresses are kept for when you do, without asking people to confirm them.'
					: 'You don’t send SMS from Marketing yet. Numbers are kept for when you do.'}
			</Note>
		</Box>
	) : null;
};

/** On the Widgets screen: where the people go. */
export const SignUpPeople: FC<{ group: string }> = ({ group }) => {
	const { data: m } = useGetMarketingQuery();
	const { data } = useGetMarketingGroupsQuery(undefined, { skip: m?.status !== 'on' });
	const g = data?.doc.find(x => x._id === group);
	if (m?.status !== 'on' || !m.can.view) return null;
	return (
		<Box mb={4}>
			<Text {...label}>Who signed up</Text>
			<Flex align='center' gap={3} wrap='wrap'>
				<Text fontSize='13px' color='fg.muted'>
					{g ? `They go in the group “${g.name}”, with ${g.people.toLocaleString('en-US')} ${g.people === 1 ? 'person' : 'people'} in it now.` : 'They’re in your marketing contacts, in no group.'}
				</Text>
				<LinkButton href={g ? `/marketing/contacts?group=${g._id}` : '/marketing/contacts'} size='xs' variant='outline'>
					See them
				</LinkButton>
			</Flex>
		</Box>
	);
};
