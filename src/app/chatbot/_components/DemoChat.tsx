'use client';

import { FC, FormEvent, useEffect, useRef, useState } from 'react';
import { Badge, Box, Button, Flex, Input, Text } from '@chakra-ui/react';
import { RotateCcw, Send } from 'lucide-react';
import { useTryChatbotMutation, type ChatbotTryReply } from '@/components/library/store/services/tenantApi';
import { Panel } from '@/components/library/cl';
import GuideLink from '@/components/library/tenant/GuideLink';
import { needsKey, toInput, type Draft } from './draft';

type Msg = { role: 'user' | 'assistant'; text: string; error?: boolean; meta?: ChatbotTryReply };

/**
 * The demo chat (docs/chatbot D9): talks to the bot with the settings as they are on the page,
 * saved or not, and saves nothing — no conversation, no lead. A lead it would have saved shows under the answer.
 */
const DemoChat: FC<{ draft: Draft; hasKey: boolean }> = ({ draft, hasKey }) => {
	const [messages, setMessages] = useState<Msg[]>([]);
	const [text, setText] = useState('');
	const [ask, { isLoading }] = useTryChatbotMutation();
	const end = useRef<HTMLDivElement>(null);
	const canTalk = hasKey || !!draft.apiKey.trim() || !needsKey(draft.provider);

	useEffect(() => {
		end.current?.scrollIntoView({ block: 'nearest' });
	}, [messages, isLoading]);

	const send = async (e: FormEvent) => {
		e.preventDefault();
		const t = text.trim();
		if (!t || isLoading) return;
		const next: Msg[] = [...messages, { role: 'user', text: t }];
		setMessages(next);
		setText('');
		try {
			const r = await ask({
				messages: next.filter(m => !m.error).map(m => ({ role: m.role, text: m.text })),
				draft: toInput(draft, { forTry: true }),
			}).unwrap();
			setMessages([...next, { role: 'assistant', text: r.reply || '(no answer)', meta: r }]);
		} catch (err: any) {
			setMessages([...next, { role: 'assistant', text: err?.data?.message || 'The bot couldn’t answer — try again.', error: true }]);
		}
	};

	return (
		<Panel
			title='Try it'
			subtitle='Chat with the bot as it is on this page, saved or not. Nothing here is saved.'
			actions={
				<Flex
					gap={2}
					align='center'>
					<GuideLink section='chatbot-try' />
					<Button
						size='xs'
						variant='ghost'
						onClick={() => setMessages([])}
						disabled={!messages.length || isLoading}>
						<RotateCcw size={13} />
						Start over
					</Button>
				</Flex>
			}
			bodyProps={{ p: 0 }}>
			<Flex
				direction='column'
				h={{ base: '460px', lg: 'calc(100vh - 260px)' }}
				minH='380px'>
				<Flex
					direction='column'
					gap={3}
					flex={1}
					overflowY='auto'
					p={4}>
					{draft.greeting && (
						<Bubble
							role='assistant'
							name={draft.name}>
							{draft.greeting}
						</Bubble>
					)}
					{!messages.length && !draft.greeting && (
						<Text
							fontSize='12.5px'
							color='fg.muted'
							textAlign='center'
							mt={8}>
							{canTalk ? 'Ask what a visitor would ask — prices, how it works, how to reach you.' : 'Add an API key on AI & key, then ask what a visitor would ask.'}
						</Text>
					)}
					{messages.map((m, i) => (
						<Box key={i}>
							<Bubble
								role={m.role}
								name={draft.name}
								error={m.error}>
								{m.text}
							</Bubble>
							{m.meta && <Meta r={m.meta} />}
						</Box>
					))}
					{isLoading && (
						<Text
							fontSize='12px'
							color='fg.muted'>
							{draft.name || 'The bot'} is writing…
						</Text>
					)}
					<div ref={end} />
				</Flex>
				<form onSubmit={send}>
					<Flex
						gap={2}
						p={3}
						borderTopWidth='1px'
						borderColor='border'>
						<Input
							size='sm'
							value={text}
							maxLength={2000}
							disabled={!canTalk}
							placeholder={canTalk ? 'Write a message…' : 'Add an API key first'}
							onChange={e => setText(e.target.value)}
						/>
						<Button
							size='sm'
							type='submit'
							loading={isLoading}
							disabled={!canTalk || !text.trim()}
							aria-label='Send'>
							<Send size={14} />
						</Button>
					</Flex>
				</form>
			</Flex>
		</Panel>
	);
};

const Bubble: FC<{ role: 'user' | 'assistant'; name: string; error?: boolean; children: string }> = ({ role, name, error, children }) => (
	<Flex
		direction='column'
		align={role === 'user' ? 'flex-end' : 'flex-start'}>
		{role === 'assistant' && (
			<Text
				fontSize='11px'
				color='fg.subtle'
				mb={0.5}>
				{error ? 'Error' : name || 'Assistant'}
			</Text>
		)}
		<Box
			maxW='85%'
			px={3}
			py={2}
			borderRadius='12px'
			fontSize='13px'
			whiteSpace='pre-wrap'
			wordBreak='break-word'
			bg={error ? 'red.subtle' : role === 'user' ? 'fg' : 'bg.muted'}
			color={error ? 'red.fg' : role === 'user' ? 'bg' : 'fg'}>
			{children}
		</Box>
	</Flex>
);

const Meta: FC<{ r: ChatbotTryReply }> = ({ r }) => (
	<Flex
		direction='column'
		gap={1}
		mt={1}>
		{r.leads.map((l, i) => (
			<Box
				key={i}
				fontSize='11.5px'
				borderWidth='1px'
				borderColor='border'
				borderRadius='8px'
				px={2.5}
				py={1.5}>
				<Badge
					size='xs'
					colorPalette={l.status === 'handover' ? 'orange' : 'green'}
					mr={1.5}>
					{l.status === 'handover' ? 'Wants a person' : 'Lead'}
				</Badge>
				{[l.name, l.email, l.phone, l.interest].filter(Boolean).join(' · ') || 'No details yet'}
				<Text
					as='span'
					color='fg.subtle'>
					{' '}
					— would be saved to Chat conversations
				</Text>
			</Box>
		))}
		<Text
			fontSize='11px'
			color='fg.subtle'>
			{(r.ms / 1000).toFixed(1)}s · read {r.knowledge.articles} articles and {r.knowledge.records} records
			{r.knowledge.trimmed ? ' (trimmed to fit)' : ''}
			{r.refused ? ' · the AI declined, so the fallback answered' : ''}
		</Text>
	</Flex>
);

export default DemoChat;
