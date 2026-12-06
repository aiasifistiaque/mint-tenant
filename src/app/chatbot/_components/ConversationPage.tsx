'use client';

import { FC, Fragment, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Box, Button, Checkbox, Flex, Grid, Skeleton, Text, Textarea } from '@chakra-ui/react';
import { Bot, Copy, Download, Mail, MessageCircle, Phone, Send, User, Users } from 'lucide-react';
import RecordView from '../../view/_components/RecordView';
import { Dropdown } from '@/components/library/cl';
import GuideLink from '@/components/library/tenant/GuideLink';
import { useGetAllQuery, useGetByIdQuery, usePostMutation, useUpdateByIdMutation } from '@/components/library/store/services/commonApi';
import { toaster } from '@/components/ui/toaster';

/**
 * A chatbot conversation as a page of its own (backend docs/chatbot): the whole thread, every message from the
 * person, the bot and the team, in order and grouped by day — with who it is and the follow-up (status, bot off,
 * notes) beside it. Overview, Comments and History follow as on any record's page.
 * /<project>/view/chat-conversations/<id> opens it (app/view/[slug]/[id]).
 */
export const CONVERSATIONS = 'chat-conversations';
const MESSAGES = 'chat-messages';
/** A thread longer than this shows its newest messages, with a note. */
const MAX = 1000;

const STATUS = [
	{ value: 'open', label: 'Open', color: 'gray' },
	{ value: 'lead', label: 'Lead', color: 'green' },
	{ value: 'handover', label: 'Wants a person', color: 'orange' },
	{ value: 'closed', label: 'Closed', color: 'gray' },
];
const CHANNEL: Record<string, string> = { website: 'Website', messenger: 'Messenger', instagram: 'Instagram', whatsapp: 'WhatsApp', other: 'Other' };
const WHO: Record<string, { label: string; icon: typeof User }> = {
	user: { label: 'Person', icon: User },
	assistant: { label: 'Bot', icon: Bot },
	staff: { label: 'Team', icon: Users },
};

const dayOf = (d: string) => new Date(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const timeOf = (d: string) => new Date(d).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/** Links in a message open in a new tab; the rest stays as typed. */
const withLinks = (text: string): ReactNode[] =>
	String(text || '')
		.split(/(https?:\/\/[^\s)]+)/g)
		.map((part, i) =>
			/^https?:\/\//.test(part) ? (
				<a
					key={i}
					href={part}
					target='_blank'
					rel='noreferrer'
					style={{ textDecoration: 'underline', wordBreak: 'break-all' }}>
					{part}
				</a>
			) : (
				<Fragment key={i}>{part}</Fragment>
			)
		);

const asText = (conv: any, msgs: any[]) =>
	[
		`Conversation with ${conv?.name || 'someone'} (${CHANNEL[conv?.channel] || conv?.channel || 'chat'})`,
		'',
		...msgs.map(m => `[${new Date(m.createdAt).toLocaleString()}] ${WHO[m.role]?.label || m.role}: ${m.text}`),
	].join('\n');

const Bubble: FC<{ m: any }> = ({ m }) => {
	const mine = m.role !== 'user';
	const staff = m.role === 'staff';
	const Icon = WHO[m.role]?.icon || User;
	return (
		<Flex
			justify={mine ? 'flex-end' : 'flex-start'}
			gap={2}
			align='flex-end'>
			{!mine && (
				<Flex
					w='26px'
					h='26px'
					flexShrink={0}
					borderRadius='full'
					bg='bg.emphasized'
					align='center'
					justify='center'>
					<Icon size={13} />
				</Flex>
			)}
			<Box maxW={{ base: '85%', md: '70%' }}>
				<Box
					px={3.5}
					py={2.5}
					borderRadius='14px'
					borderBottomLeftRadius={mine ? '14px' : '4px'}
					borderBottomRightRadius={mine ? '4px' : '14px'}
					bg={staff ? 'fg' : mine ? 'colorPalette.solid' : 'bg.muted'}
					colorPalette='blue'
					color={staff ? 'bg' : mine ? 'colorPalette.contrast' : 'fg'}
					fontSize='13.5px'
					lineHeight='1.55'
					whiteSpace='pre-wrap'
					wordBreak='break-word'>
					{withLinks(m.text)}
				</Box>
				<Text
					fontSize='11px'
					color='fg.muted'
					mt={1}
					textAlign={mine ? 'right' : 'left'}>
					{WHO[m.role]?.label || m.role} · {timeOf(m.createdAt)}
				</Text>
			</Box>
			{mine && (
				<Flex
					w='26px'
					h='26px'
					flexShrink={0}
					borderRadius='full'
					bg={staff ? 'fg' : 'blue.solid'}
					color={staff ? 'bg' : 'white'}
					align='center'
					justify='center'>
					<Icon size={13} />
				</Flex>
			)}
		</Flex>
	);
};

const Detail: FC<{ icon: typeof User; label: string; value?: ReactNode }> = ({ icon: Icon, label, value }) =>
	value ? (
		<Flex
			gap={2.5}
			align='flex-start'>
			<Box
				mt='2px'
				color='fg.muted'>
				<Icon size={14} />
			</Box>
			<Box minW={0}>
				<Text
					fontSize='11px'
					color='fg.muted'>
					{label}
				</Text>
				<Text
					fontSize='13px'
					wordBreak='break-word'>
					{value}
				</Text>
			</Box>
		</Flex>
	) : null;

const Thread: FC<{ id: string; conv: any }> = ({ id, conv }) => {
	const { data, isLoading } = useGetAllQuery({ path: MESSAGES, filters: { conversation: id }, sort: '-createdAt', limit: MAX }, { pollingInterval: 15000 });
	const msgs: any[] = useMemo(() => [...(data?.doc || [])].reverse(), [data]);
	const total: number = data?.totalDocs ?? msgs.length;
	const end = useRef<HTMLDivElement>(null);
	useEffect(() => {
		end.current?.scrollIntoView({ block: 'end' });
	}, [msgs.length]);

	const copy = async () => {
		await navigator.clipboard.writeText(asText(conv, msgs));
		toaster.create({ type: 'success', title: 'The conversation is copied' });
	};
	const download = () => {
		const url = URL.createObjectURL(new Blob([asText(conv, msgs)], { type: 'text/plain' }));
		const a = document.createElement('a');
		a.href = url;
		a.download = `conversation-${(conv?.name || id).toString().replace(/[^\w-]+/g, '-').toLowerCase()}.txt`;
		a.click();
		URL.revokeObjectURL(url);
	};

	const counts = { user: 0, assistant: 0, staff: 0 } as Record<string, number>;
	for (const m of msgs) counts[m.role] = (counts[m.role] || 0) + 1;

	return (
		<Box
			borderWidth='1px'
			borderColor='border'
			borderRadius='md'
			overflow='hidden'
			display='flex'
			flexDirection='column'
			minW={0}>
			<Flex
				px={4}
				py={3}
				borderBottomWidth='1px'
				borderColor='border'
				align='center'
				gap={3}
				wrap='wrap'>
				<Box flex={1}>
					<Text
						fontSize='14px'
						fontWeight='600'>
						The whole conversation
					</Text>
					<Text
						fontSize='12px'
						color='fg.muted'>
						{isLoading
							? 'Reading…'
							: `${total} message${total === 1 ? '' : 's'} · ${counts.user} from the person, ${counts.assistant} from the bot${counts.staff ? `, ${counts.staff} from the team` : ''}`}
					</Text>
				</Box>
				<Button
					size='xs'
					variant='ghost'
					disabled={!msgs.length}
					onClick={copy}>
					<Copy size={13} />
					Copy
				</Button>
				<Button
					size='xs'
					variant='ghost'
					disabled={!msgs.length}
					onClick={download}>
					<Download size={13} />
					Download
				</Button>
			</Flex>
			<Box
				px={{ base: 3, md: 5 }}
				py={4}
				maxH={{ base: 'none', lg: 'calc(100vh - 260px)' }}
				minH='320px'
				overflowY='auto'
				bg='bg.subtle'>
				{isLoading ? (
					<Flex
						direction='column'
						gap={3}>
						<Skeleton
							h='44px'
							w='60%'
						/>
						<Skeleton
							h='64px'
							w='70%'
							alignSelf='flex-end'
						/>
						<Skeleton
							h='44px'
							w='50%'
						/>
					</Flex>
				) : !msgs.length ? (
					<Flex
						direction='column'
						align='center'
						justify='center'
						h='280px'
						color='fg.muted'
						gap={2}>
						<MessageCircle size={22} />
						<Text fontSize='13px'>No messages in this conversation yet.</Text>
					</Flex>
				) : (
					<Flex
						direction='column'
						gap={3}>
						{total > msgs.length && (
							<Text
								fontSize='12px'
								color='fg.muted'
								textAlign='center'>
								Showing the newest {msgs.length} of {total} messages.
							</Text>
						)}
						{msgs.map((m, i) => {
							const day = dayOf(m.createdAt);
							const newDay = i === 0 || dayOf(msgs[i - 1].createdAt) !== day;
							return (
								<Fragment key={m._id}>
									{newDay && (
										<Flex
											align='center'
											gap={3}
											my={1}>
											<Box
												flex={1}
												h='1px'
												bg='border'
											/>
											<Text
												fontSize='11px'
												color='fg.muted'
												fontWeight='500'>
												{day}
											</Text>
											<Box
												flex={1}
												h='1px'
												bg='border'
											/>
										</Flex>
									)}
									<Bubble m={m} />
								</Fragment>
							);
						})}
						<div ref={end} />
					</Flex>
				)}
			</Box>
			{conv?.channel === 'website' && <TeamReply id={id} />}
		</Box>
	);
};

/**
 * The team answers a website chat (backend docs/chatbot CB-10): saved as a Team message, so the bot goes quiet in
 * this chat for the hours on the Chatbot page, and a visitor with the chat open sees it at once (chat.js).
 * Messenger and Instagram are answered in Meta Business Suite instead.
 */
const TeamReply: FC<{ id: string }> = ({ id }) => {
	const [post, { isLoading }] = usePostMutation();
	const [text, setText] = useState('');
	const send = async () => {
		const said = text.trim();
		if (!said) return;
		try {
			await post({ path: MESSAGES, body: { conversation: id, role: 'staff', text: said } }).unwrap();
			setText('');
		} catch (e: any) {
			toaster.create({ type: 'error', title: e?.data?.message || 'The reply couldn’t be sent.' });
		}
	};
	return (
		<Flex
			gap={2}
			p={3}
			borderTopWidth='1px'
			borderColor='border'
			align='flex-end'>
			<Box flex={1}>
				<Textarea
					size='sm'
					rows={2}
					value={text}
					maxLength={8000}
					placeholder='Reply as your team — the visitor sees it in the website chat'
					onChange={e => setText(e.target.value)}
					onKeyDown={e => {
						if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send();
					}}
				/>
				<Flex
					align='center'
					justify='space-between'
					gap={3}
					mt={1}>
					<Text
						fontSize='11px'
						color='fg.muted'>
						The bot stays quiet in this chat for a while after you write (Chatbot → Behaviour). ⌘/Ctrl + Enter sends.
					</Text>
					<GuideLink section='chatbot-leads' />
				</Flex>
			</Box>
			<Button
				size='sm'
				loading={isLoading}
				disabled={!text.trim()}
				onClick={send}>
				<Send size={14} />
				Send
			</Button>
		</Flex>
	);
};

const FollowUp: FC<{ id: string; conv: any }> = ({ id, conv }) => {
	const [update, { isLoading }] = useUpdateByIdMutation();
	const [notes, setNotes] = useState(conv?.notes || '');
	useEffect(() => setNotes(conv?.notes || ''), [conv?.notes]);

	const save = async (body: any, done: string) => {
		try {
			await update({ path: CONVERSATIONS, id, body, invalidate: ['history'] }).unwrap();
			toaster.create({ type: 'success', title: done });
		} catch (e: any) {
			toaster.create({ type: 'error', title: e?.data?.message || 'That couldn’t be saved.' });
		}
	};

	return (
		<Flex
			direction='column'
			gap={4}>
			<Box
				borderWidth='1px'
				borderColor='border'
				borderRadius='md'
				p={4}>
				<Text
					fontSize='14px'
					fontWeight='600'
					mb={3}>
					Who
				</Text>
				<Flex
					direction='column'
					gap={3}>
					<Detail
						icon={User}
						label='Name'
						value={conv?.name || 'Not given'}
					/>
					<Detail
						icon={Mail}
						label='Email'
						value={conv?.email && <a href={`mailto:${conv.email}`}>{conv.email}</a>}
					/>
					<Detail
						icon={Phone}
						label='Phone'
						value={conv?.phone && <a href={`tel:${conv.phone}`}>{conv.phone}</a>}
					/>
					<Detail
						icon={MessageCircle}
						label='Channel'
						value={[CHANNEL[conv?.channel] || conv?.channel, conv?.page && `started on ${conv.page}`].filter(Boolean).join(' · ')}
					/>
					<Detail
						icon={Bot}
						label='Interested in'
						value={conv?.interest}
					/>
				</Flex>
			</Box>

			<Box
				borderWidth='1px'
				borderColor='border'
				borderRadius='md'
				p={4}>
				<Text
					fontSize='14px'
					fontWeight='600'
					mb={3}>
					Follow-up
				</Text>
				<Flex
					direction='column'
					gap={3}>
					<Box>
						<Text
							fontSize='12px'
							fontWeight='600'
							mb={1}>
							Status
						</Text>
						<Dropdown
							size='sm'
							value={conv?.status || 'open'}
							items={STATUS.map(s => ({ value: s.value, label: s.label }))}
							onChange={(v: string) => save({ status: v }, `Status: ${STATUS.find(s => s.value === v)?.label}`)}
						/>
					</Box>
					<Checkbox.Root
						size='sm'
						checked={!!conv?.botOff}
						disabled={isLoading}
						onCheckedChange={d => save({ botOff: !!d.checked }, d.checked ? 'The bot stops answering in this chat' : 'The bot answers in this chat again')}>
						<Checkbox.HiddenInput />
						<Checkbox.Control />
						<Checkbox.Label fontSize='13px'>Bot off in this chat</Checkbox.Label>
					</Checkbox.Root>
					<Box>
						<Text
							fontSize='12px'
							fontWeight='600'
							mb={1}>
							Team notes
						</Text>
						<Textarea
							size='sm'
							rows={4}
							value={notes}
							placeholder='Called them, sent a quote…'
							onChange={e => setNotes(e.target.value)}
						/>
						<Button
							size='xs'
							mt={2}
							variant='outline'
							loading={isLoading}
							disabled={notes === (conv?.notes || '')}
							onClick={() => save({ notes }, 'Notes saved')}>
							Save notes
						</Button>
					</Box>
				</Flex>
			</Box>
		</Flex>
	);
};

const ConversationPage: FC<{ id: string }> = ({ id }) => {
	const { data: conv } = useGetByIdQuery({ path: CONVERSATIONS, id });
	const status = STATUS.find(s => s.value === (conv?.status || 'open'));
	const last = conv?.lastMessageAt ? `Last message ${new Date(conv.lastMessageAt).toLocaleString()}` : '';

	return (
		<RecordView
			slug={CONVERSATIONS}
			id={id}
			title={conv ? `Chat with ${conv.name || 'someone'}` : undefined}
			badge={
				<Flex gap={1.5}>
					<Badge
						size='sm'
						variant='subtle'
						colorPalette={status?.color}>
						{status?.label}
					</Badge>
					{conv?.botOff && (
						<Badge
							size='sm'
							variant='subtle'
							colorPalette='red'>
							Bot off
						</Badge>
					)}
				</Flex>
			}
			meta={[CHANNEL[conv?.channel] || conv?.channel, last].filter(Boolean).join(' · ') || undefined}
			tabs={[
				{
					value: 'conversation',
					label: 'Conversation',
					content: (
						<Grid
							templateColumns={{ base: '1fr', lg: 'minmax(0, 1fr) 300px' }}
							gap={4}
							alignItems='start'>
							<Thread
								id={id}
								conv={conv}
							/>
							<FollowUp
								id={id}
								conv={conv}
							/>
						</Grid>
					),
				},
			]}
		/>
	);
};

export default ConversationPage;
