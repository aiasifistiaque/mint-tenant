'use client';

import { FC, FormEvent, useEffect, useRef, useState } from 'react';
import { Badge, Box, Button, Flex, Input, Text } from '@chakra-ui/react';
import { RotateCcw, Send } from 'lucide-react';
import { Layout } from '@/components/library';
import { PageHeader, Panel } from '@/components/library/cl';
import { HOME } from '@/components/library/config/lib/constants/panel';
import { useTryChatbotMutation, type ChatbotTryReply } from '@/components/library/store/services/tenantApi';

/**
 * Hidden test page (not in any menu): chat with Mint's own Qwen on RunPod, as the project's chatbot would answer.
 * Open it inside a project: /<project>/run-ai. The browser only talks to Mint's backend (chatbot/try with provider
 * `runpod`); the backend builds the project's context — the bot's instructions, knowledge articles and the records it
 * reads — and calls RunPod with its own key. Nothing is saved. The first reply after a quiet spell is slow: the worker
 * has to start and load the model.
 */

type Msg = { role: 'user' | 'assistant'; text: string; error?: boolean; meta?: ChatbotTryReply };

export default function RunAiPage() {
	const [messages, setMessages] = useState<Msg[]>([]);
	const [text, setText] = useState('');
	const [ask, { isLoading }] = useTryChatbotMutation();
	const [waited, setWaited] = useState(0);
	const end = useRef<HTMLDivElement>(null);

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
		if (!t || isLoading) return;
		const next: Msg[] = [...messages, { role: 'user', text: t }];
		setMessages(next);
		setText('');
		try {
			const r = await ask({
				messages: next.filter(m => !m.error).map(m => ({ role: m.role, text: m.text })),
				draft: { provider: 'runpod', model: 'Qwen/Qwen3-8B' },
			}).unwrap();
			setMessages([...next, { role: 'assistant', text: r.reply || '(no answer)', meta: r }]);
		} catch (err: any) {
			setMessages([...next, { role: 'assistant', text: err?.data?.message || 'No answer — try again.', error: true }]);
		}
	};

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
					meta='Qwen on RunPod, answering with this project’s chatbot instructions and knowledge. Nothing is saved. The first reply after a quiet spell is slow while the worker starts.'
				/>
				<Panel
					title='Chat'
					actions={
						<Button
							size='xs'
							variant='ghost'
							onClick={() => setMessages([])}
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
									disabled={!text.trim()}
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
