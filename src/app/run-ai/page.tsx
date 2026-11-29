'use client';

import { FC, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Badge, Box, Button, Flex, Input, Text } from '@chakra-ui/react';
import { RotateCcw, Send } from 'lucide-react';
import type { Socket } from 'socket.io-client';
import { Layout } from '@/components/library';
import { PageHeader, Panel } from '@/components/library/cl';
import { HOME, getProjectSlug } from '@/components/library/config/lib/constants/panel';
import type { ChatbotTryReply } from '@/components/library/store/services/tenantApi';
import { askSocket, openChatbotSocket, type ChatbotSocketMessage } from '@/components/library/tenant/chatbotSocket';

/**
 * Hidden test page (not in any menu): chat with Mint's own Qwen on RunPod, as the project's chatbot would answer.
 * Open it inside a project: /<project>/run-ai. It talks to Mint's backend over socket.io (chatbot/socket.ts), not
 * HTTP: Heroku ends a request at 30 seconds and a cold RunPod worker takes longer. The backend keeps the conversation
 * — the page sends only the new message and the conversation's id, and the backend sends the whole history to the AI,
 * so RunPod holds nothing between messages. The backend also builds the project's context (the bot's instructions,
 * knowledge articles and the records it reads) and calls RunPod with its own key.
 */

type Msg = { role: 'user' | 'assistant'; text: string; error?: boolean; meta?: ChatbotTryReply };

const DRAFT = { provider: 'runpod', model: 'Qwen/Qwen3-8B' };
const idKey = (project: string) => `mint_run_ai_${project}`;

export default function RunAiPage() {
	const [messages, setMessages] = useState<Msg[]>([]);
	const [text, setText] = useState('');
	const [isLoading, setLoading] = useState(false);
	const [connected, setConnected] = useState(false);
	const [waited, setWaited] = useState(0);
	const socket = useRef<Socket | null>(null);
	const conversationId = useRef<string | null>(null);
	const project = useRef<string>('');
	const end = useRef<HTMLDivElement>(null);

	const keepId = (id: string | null) => {
		conversationId.current = id;
		try {
			if (id) localStorage.setItem(idKey(project.current), id);
			else localStorage.removeItem(idKey(project.current));
		} catch {}
	};

	// Connect, then load this project's conversation from the backend.
	useEffect(() => {
		project.current = getProjectSlug() || '';
		try {
			conversationId.current = localStorage.getItem(idKey(project.current));
		} catch {}
		const s = openChatbotSocket();
		socket.current = s;
		const loadHistory = async () => {
			setConnected(true);
			const r: any = await askSocket(s, 'chatbot:history', { project: project.current, conversationId: conversationId.current }, 15_000);
			if (!r.ok) return;
			keepId(r.conversationId);
			setMessages((r.messages as ChatbotSocketMessage[]).map(m => ({ role: m.role, text: m.text })));
		};
		s.on('connect', loadHistory);
		s.on('disconnect', () => setConnected(false));
		return () => {
			s.off('connect', loadHistory);
			s.disconnect();
			socket.current = null;
		};
	}, []);

	useEffect(() => {
		end.current?.scrollIntoView({ block: 'nearest' });
	}, [messages, isLoading]);

	// A running count while waiting, so a cold start doesn't look like a hang.
	useEffect(() => {
		if (!isLoading) return setWaited(0);
		const t = setInterval(() => setWaited(w => w + 1), 1000);
		return () => clearInterval(t);
	}, [isLoading]);

	const send = async (e: FormEvent) => {
		e.preventDefault();
		const t = text.trim();
		if (!t || isLoading || !socket.current) return;
		const next: Msg[] = [...messages.filter(m => !m.error), { role: 'user', text: t }];
		setMessages(next);
		setText('');
		setLoading(true);
		const r: any = await askSocket(socket.current, 'chatbot:send', { project: project.current, conversationId: conversationId.current, text: t, draft: DRAFT });
		setLoading(false);
		if (r.ok) {
			keepId(r.conversationId);
			setMessages([...next, { role: 'assistant', text: r.data?.reply || '(no answer)', meta: r.data }]);
		} else {
			if (r.code === 'conversation_not_found') keepId(null);
			setMessages([...next, { role: 'assistant', text: r.message || 'No answer — try again.', error: true }]);
		}
	};

	const startOver = useCallback(async () => {
		setMessages([]);
		if (!socket.current) return keepId(null);
		const r: any = await askSocket(socket.current, 'chatbot:new', { project: project.current }, 15_000);
		keepId(r.ok ? r.conversationId : null);
	}, []);

	return (
		<Layout
			title='Run AI'
			path='run-ai'>
			<Flex
				direction='column'
				gap={5}
				maxW='900px'>
				<PageHeader
					breadcrumbs={[
						{ href: HOME, title: 'Home' },
						{ href: '#', title: 'Run AI' },
					]}
					title='Run AI'
					badge={
						<Badge
							colorPalette='orange'
							size='sm'>
							Test
						</Badge>
					}
					meta='Qwen on RunPod, answering with this project’s chatbot instructions and knowledge. Mint keeps this chat for you (30 days); Start over begins a new one. The first reply after a quiet spell is slow while the worker starts.'
				/>
				<Panel
					title='Chat'
					actions={
						<Button
							size='xs'
							variant='ghost'
							onClick={startOver}
							disabled={!messages.length || isLoading}>
							<RotateCcw size={13} />
							Start over
						</Button>
					}
					bodyProps={{ p: 0 }}>
					<Flex
						direction='column'
						h={{ base: '460px', lg: 'calc(100vh - 330px)' }}
						minH='380px'>
						<Flex
							direction='column'
							gap={3}
							flex={1}
							overflowY='auto'
							p={4}>
							{!messages.length && (
								<Text
									fontSize='12.5px'
									color='fg.muted'
									textAlign='center'
									mt={8}>
									Ask what a visitor would ask.
								</Text>
							)}
							{messages.map((m, i) => (
								<Bubble
									key={i}
									m={m}
								/>
							))}
							{isLoading && (
								<Text
									fontSize='12px'
									color='fg.muted'>
									Qwen is writing… {waited}s{waited > 8 ? ' — waking the worker, the first reply can take a minute or more' : ''}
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
									placeholder='Write a message…'
									onChange={e => setText(e.target.value)}
								/>
								<Button
									size='sm'
									type='submit'
									loading={isLoading}
									disabled={!text.trim() || !connected}
									aria-label='Send'>
									<Send size={14} />
								</Button>
							</Flex>
						</form>
					</Flex>
				</Panel>
			</Flex>
		</Layout>
	);
}

const Bubble: FC<{ m: Msg }> = ({ m }) => (
	<Flex
		direction='column'
		align={m.role === 'user' ? 'flex-end' : 'flex-start'}>
		{m.role === 'assistant' && (
			<Text
				fontSize='11px'
				color='fg.subtle'
				mb={0.5}>
				{m.error ? 'Error' : 'Qwen'}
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
			bg={m.error ? 'red.subtle' : m.role === 'user' ? 'fg' : 'bg.muted'}
			color={m.error ? 'red.fg' : m.role === 'user' ? 'bg' : 'fg'}>
			{m.text}
		</Box>
		{m.meta && (
			<Text
				fontSize='11px'
				color='fg.subtle'
				mt={0.5}>
				{(m.meta.ms / 1000).toFixed(1)}s · read {m.meta.knowledge.articles} articles and {m.meta.knowledge.records} records
				{m.meta.knowledge.trimmed ? ' (trimmed)' : ''}
			</Text>
		)}
	</Flex>
);
