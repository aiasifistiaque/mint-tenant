'use client';

import { FC, FormEvent, useEffect, useRef, useState } from 'react';
import { Badge, Box, Button, Flex, Input, Text } from '@chakra-ui/react';
import { Mic, RotateCcw, Send, Square, Volume2, VolumeX } from 'lucide-react';
import { useHearVoiceMutation, usePreviewVoiceMutation, useTryChatbotMutation, type ChatbotTryReply, type ChatbotVoice } from '@/components/library/store/services/tenantApi';
import { toaster } from '@/components/ui/toaster';
import { Panel } from '@/components/library/cl';
import GuideLink from '@/components/library/tenant/GuideLink';
import { needsKey, toInput, type Draft } from './draft';
import { startRecording, type WavRecorder } from './wavRecorder';

type Msg = { role: 'user' | 'assistant'; text: string; error?: boolean; meta?: ChatbotTryReply };

/**
 * The demo chat (docs/chatbot D9): talks to the bot with the settings as they are on the page,
 * saved or not, and saves nothing — no conversation, no lead. A lead it would have saved shows under the answer.
 */
const DemoChat: FC<{ draft: Draft; hasKey: boolean; voice?: ChatbotVoice }> = ({ draft, hasKey, voice }) => {
	const [messages, setMessages] = useState<Msg[]>([]);
	const [text, setText] = useState('');
	const [ask, { isLoading }] = useTryChatbotMutation();
	const end = useRef<HTMLDivElement>(null);
	const canTalk = hasKey || !!draft.apiKey.trim() || !needsKey(draft.provider);

	// Voice (docs/voice VA-06): the same services the visitors get, through the panel's own helpers. Only when voice is set up.
	const ready = !!voice?.ready;
	const hearBrowser = voice?.hear.provider === 'browser';
	const speakBrowser = voice?.speak.provider === 'browser';
	const SR: any = typeof window !== 'undefined' ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : null;
	const mic = ready && (!hearBrowser || !!SR);
	const [recording, setRecording] = useState(false);
	const [hearing, setHearing] = useState(false);
	const [aloud, setAloud] = useState(true);
	const rec = useRef<WavRecorder | null>(null);
	const recTimer = useRef<any>(null);
	const player = useRef<HTMLAudioElement | null>(null);
	const [hear] = useHearVoiceMutation();
	const [preview] = usePreviewVoiceMutation();

	useEffect(
		() => () => {
			clearTimeout(recTimer.current);
			rec.current?.cancel();
			player.current?.pause();
			window.speechSynthesis?.cancel();
		},
		[]
	);

	const speak = async (t: string) => {
		if (!ready || !aloud || !t) return;
		if (speakBrowser) {
			window.speechSynthesis?.cancel();
			window.speechSynthesis?.speak(new SpeechSynthesisUtterance(t.slice(0, 600)));
			return;
		}
		const res: any = await preview({ text: t.slice(0, 600) });
		if (res?.error) return toaster.create({ type: 'error', title: res.error?.data?.message || 'The reply couldn’t be spoken.' });
		player.current?.pause();
		player.current = new Audio(res.data);
		player.current.play().catch(() => {});
	};

	useEffect(() => {
		end.current?.scrollIntoView({ block: 'nearest' });
	}, [messages, isLoading]);

	const send = (e: FormEvent) => {
		e.preventDefault();
		void sendText(text);
	};

	const sendText = async (raw: string) => {
		const t = raw.trim();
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
			if (r.reply) void speak(r.reply);
		} catch (err: any) {
			setMessages([...next, { role: 'assistant', text: err?.data?.message || 'The bot couldn’t answer — try again.', error: true }]);
		}
	};

	const stopMic = async () => {
		clearTimeout(recTimer.current);
		const r = rec.current;
		rec.current = null;
		setRecording(false);
		if (!r) return;
		setHearing(true);
		try {
			const file = await r.stop();
			if (file.size < 4000) return toaster.create({ type: 'info', title: 'Nothing heard — try again, a little closer to the mic.' });
			const res: any = await hear(file);
			if (res?.error) return toaster.create({ type: 'error', title: res.error?.data?.message || 'Couldn’t hear that — try again.' });
			if (!res.data?.text?.trim()) return toaster.create({ type: 'info', title: 'Nothing heard — try again.' });
			await sendText(res.data.text);
		} finally {
			setHearing(false);
		}
	};

	const tapMic = async () => {
		if (recording) return stopMic();
		player.current?.pause();
		window.speechSynthesis?.cancel();
		if (hearBrowser) {
			const rc = new SR();
			rc.lang = voice?.hear.language && voice.hear.language !== 'auto' ? voice.hear.language : undefined;
			rc.onresult = (e: any) => void sendText(e.results?.[0]?.[0]?.transcript || '');
			rc.onend = () => setRecording(false);
			rc.onerror = () => toaster.create({ type: 'error', title: 'The browser couldn’t hear that.' });
			setRecording(true);
			rc.start();
			return;
		}
		try {
			rec.current = await startRecording();
			setRecording(true);
			recTimer.current = setTimeout(() => void stopMic(), 60000);
		} catch {
			toaster.create({ type: 'error', title: 'The microphone is blocked — allow it for this site and try again.' });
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
					{ready && (
						<Button
							size='xs'
							variant='ghost'
							aria-label={aloud ? 'Replies are read aloud' : 'Replies are silent'}
							title={aloud ? 'Replies are read aloud' : 'Replies are silent'}
							onClick={() => {
								setAloud(a => !a);
								player.current?.pause();
								window.speechSynthesis?.cancel();
							}}>
							{aloud ? <Volume2 size={13} /> : <VolumeX size={13} />}
						</Button>
					)}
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
					<Bubble
						role='assistant'
						name={draft.name || 'Hades'}>
						{draft.greeting.trim()
							? draft.greeting.replace(/\{name\}/gi, draft.name || 'Hades')
							: `Hello, my name is ${draft.name || 'Hades'}. I can answer your questions, help you find what you need and bring in the team when you'd like a person. How can I help?`}
					</Bubble>
					{messages.map((m, i) => (
						<Box key={i}>
							<Bubble
								role={m.role}
								name={draft.name || 'Hades'}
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
						{mic && (
							<Button
								size='sm'
								variant={recording ? 'solid' : 'outline'}
								colorPalette={recording ? 'red' : undefined}
								disabled={!canTalk || isLoading || hearing}
								loading={hearing}
								aria-label={recording ? 'Stop and send' : 'Talk to the bot'}
								title={recording ? 'Stop and send' : 'Talk to the bot'}
								onClick={tapMic}>
								{recording ? <Square size={14} /> : <Mic size={14} />}
							</Button>
						)}
						<Input
							size='sm'
							value={text}
							maxLength={2000}
							disabled={!canTalk}
							placeholder={recording ? 'Listening… tap the square when you’re done' : canTalk ? 'Write a message…' : 'Add an API key first'}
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
				{error ? 'Error' : name || 'Hades'}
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
