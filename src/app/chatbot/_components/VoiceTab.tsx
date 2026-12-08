'use client';

import { FC, ReactNode, useEffect, useRef, useState } from 'react';
import { Badge, Box, Button, Field, Flex, Grid, Input, Spinner, Switch, Text } from '@chakra-ui/react';
import { PromptDialog } from '@/components/library';
import { Dropdown } from '@/components/library/cl';
import GuideLink from '@/components/library/tenant/GuideLink';
import { PasswordInput } from '@/components/ui/password-input';
import {
	useGetVoiceChoicesQuery,
	usePreviewVoiceMutation,
	useRemoveVoiceKeyMutation,
	useSaveChatbotVoiceMutation,
	useSaveVoiceKeyMutation,
	type ChatbotView,
	type VoiceProvider,
} from '@/components/library/store/services/tenantApi';
import { toaster } from '@/components/ui/toaster';
import { VOICE_CARDS, cardOf, type VoiceCard } from './voiceProviders';

/**
 * The Voice tab (backend docs/voice VA-05): the owner adds their OWN speech-service key, picks which service hears
 * visitors and which speaks replies, and turns voice on. Nothing here goes through the page's Save bar — each change
 * is saved at once, because a key is tested the moment it's pasted. No key, no mic: the switch stays off until
 * both roles are covered.
 */

const label: any = { fontSize: '13px', fontWeight: '600', m: 0 };
const help: any = { fontSize: '12px', color: 'fg.muted' };
const errorOf = (res: any, fallback: string) => res?.error?.data?.message || fallback;

const LANGUAGES = [
	{ value: 'auto', label: 'Detect it' },
	{ value: 'en', label: 'English' },
	{ value: 'bn', label: 'Bangla' },
	{ value: 'hi', label: 'Hindi' },
	{ value: 'ur', label: 'Urdu' },
	{ value: 'ar', label: 'Arabic' },
	{ value: 'es', label: 'Spanish' },
	{ value: 'fr', label: 'French' },
	{ value: 'de', label: 'German' },
	{ value: 'id', label: 'Indonesian' },
	{ value: 'tr', label: 'Turkish' },
	{ value: 'zh', label: 'Chinese' },
	{ value: 'ja', label: 'Japanese' },
];

const Field2: FC<{ title: string; hint?: ReactNode; children: ReactNode }> = ({ title, hint, children }) => (
	<Field.Root>
		<Field.Label {...label}>{title}</Field.Label>
		{children}
		{hint && <Field.HelperText {...help}>{hint}</Field.HelperText>}
	</Field.Root>
);

/** One service: the steps to get a key, the key box, and what the test said. */
const ProviderCard: FC<{ card: VoiceCard; view: ChatbotView['voice'] & {} }> = ({ card, view }) => {
	const saved = view.keys[card.id];
	const [open, setOpen] = useState(!saved);
	const [key, setKey] = useState('');
	const [region, setRegion] = useState('');
	const [removing, setRemoving] = useState(false);
	const [save, saving] = useSaveVoiceKeyMutation();
	const [remove, removeState] = useRemoveVoiceKeyMutation();

	const test = async () => {
		const res: any = await save({ provider: card.id, key: key.trim(), ...(card.region && { region: region.trim() }) });
		if (res?.error) return toaster.create({ type: 'error', title: errorOf(res, 'That key didn’t work — check it and try again.') });
		setKey('');
		setOpen(false);
		toaster.create({ type: 'success', title: `${card.name} works — the key is saved.` });
	};

	return (
		<Box
			id={`voice-${card.id}`}
			borderWidth='1px'
			borderRadius='md'
			p={3}>
			<Flex
				align='center'
				justify='space-between'
				gap={3}
				wrap='wrap'>
				<Flex
					align='center'
					gap={2}
					wrap='wrap'>
					<Text
						fontSize='13.5px'
						fontWeight='600'>
						{card.name}
					</Text>
					<Badge size='sm'>{card.does}</Badge>
					{saved?.ok && (
						<Badge
							size='sm'
							colorPalette='green'>
							Working · ends {saved.last4}
						</Badge>
					)}
					{saved && !saved.ok && (
						<Badge
							size='sm'
							colorPalette='red'>
							Refused
						</Badge>
					)}
				</Flex>
				<Flex
					align='center'
					gap={2}>
					<GuideLink section={`voice-${card.id}`} />
					{saved && (
						<Button
							size='xs'
							variant='ghost'
							onClick={() => setOpen(o => !o)}>
							{open ? 'Close' : 'Change key'}
						</Button>
					)}
				</Flex>
			</Flex>
			<Text
				{...help}
				mt={1}>
				{card.note}
			</Text>
			{saved && !saved.ok && saved.error && (
				<Text
					fontSize='12px'
					color='red.fg'
					mt={1}>
					{saved.error}
				</Text>
			)}
			{open && (
				<Box mt={3}>
					<Flex
						as='ol'
						direction='column'
						gap={1}
						pl={5}
						mb={3}
						fontSize='12.5px'>
						{card.steps.map((s, i) => (
							<li key={i}>{s}</li>
						))}
					</Flex>
					<Button
						asChild
						size='xs'
						variant='outline'
						mb={3}>
						<a
							href={card.keyUrl}
							target='_blank'
							rel='noreferrer'>
							Get a key ↗
						</a>
					</Button>
					<Grid
						templateColumns={{ base: '1fr', md: card.region ? 'minmax(0, 1fr) 160px' : '1fr' }}
						gap={3}
						mb={3}>
						<PasswordInput
							size='sm'
							value={key}
							placeholder={card.placeholder}
							autoComplete='off'
							onChange={e => setKey(e.target.value)}
						/>
						{card.region && (
							<Input
								size='sm'
								value={region}
								placeholder='Region, e.g. eastus'
								onChange={e => setRegion(e.target.value)}
							/>
						)}
					</Grid>
					<Text
						{...help}
						mb={3}>
						{card.name} bills you directly for what visitors say and hear. Mint adds nothing on top.
					</Text>
					<Button
						size='sm'
						disabled={!key.trim() || (!!card.region && !region.trim())}
						loading={saving.isLoading}
						loadingText='Testing'
						onClick={test}>
						Test &amp; save
					</Button>
				</Box>
			)}
			{saved && !open && (
				<Button
					size='xs'
					variant='ghost'
					colorPalette='red'
					mt={2}
					onClick={() => setRemoving(true)}>
					Remove key
				</Button>
			)}
			<PromptDialog
				open={removing}
				onClose={() => setRemoving(false)}
				onConfirm={async () => {
					const res: any = await remove(card.id);
					setRemoving(false);
					if (res?.error) toaster.create({ type: 'error', title: errorOf(res, 'Not removed — try again.') });
					else toaster.create({ type: 'success', title: `${card.name}’s key is gone.` });
				}}
				title={`Remove the ${card.name} key?`}
				description={`Mint forgets the key. If ${card.name} was hearing or speaking for your chat, voice switches off until you pick another service.`}
				confirmLabel='Remove'
				loading={removeState.isLoading}
				loadingText='Removing'
			/>
		</Box>
	);
};

/** The voice list of the Speaking service, with a sample of the one picked. */
const Speaking: FC<{ view: ChatbotView['voice'] & {}; save: (b: any) => Promise<any> }> = ({ view, save }) => {
	const provider = view.speak.provider as VoiceProvider | 'browser' | '';
	const server = !!provider && provider !== 'browser';
	const { data, isFetching } = useGetVoiceChoicesQuery({ provider: provider as VoiceProvider, language: view.hear.language }, { skip: !server });
	const [preview, previewing] = usePreviewVoiceMutation();
	const audio = useRef<HTMLAudioElement | null>(null);
	const voices = data?.doc || [];

	useEffect(() => () => void audio.current?.pause(), []);

	const play = async () => {
		const res: any = await preview({});
		if (res?.error) return toaster.create({ type: 'error', title: errorOf(res, 'No sample — try again.') });
		audio.current?.pause();
		audio.current = new Audio(res.data);
		audio.current.play().catch(() => toaster.create({ type: 'error', title: 'Your browser blocked the sample — press Play again.' }));
	};

	if (!server) return null;
	return (
		<>
			<Field2
				title='Voice'
				hint={isFetching ? 'Loading the voices…' : voices.length ? 'The voice the bot answers with.' : 'This service has no voice list — the default one is used.'}>
				<Dropdown
					size='sm'
					value={view.speak.voice || ''}
					placeholder='Default voice'
					items={voices.map(v => ({ value: v.id, label: v.lang ? `${v.name} · ${v.lang}` : v.name }))}
					onChange={id => save({ speak: { voice: id, voiceName: voices.find(v => v.id === id)?.name || '' } })}
				/>
			</Field2>
			<Box>
				<Button
					size='sm'
					variant='outline'
					loading={previewing.isLoading}
					loadingText='Playing'
					onClick={play}>
					Play a sample
				</Button>
			</Box>
		</>
	);
};

const VoiceTab: FC<{ data: ChatbotView }> = ({ data }) => {
	const view = data.voice;
	const [save, saving] = useSaveChatbotVoiceMutation();
	const [minutes, setMinutes] = useState('');

	useEffect(() => {
		if (view) setMinutes(String(view.dailyMinutes));
	}, [view?.dailyMinutes]);

	if (!view)
		return (
			<Text
				fontSize='13px'
				color='fg.muted'>
				Voice isn’t available yet — it arrives with the next Mint update. Nothing here needs changing meanwhile.
			</Text>
		);

	const change = async (body: any) => {
		const res: any = await save(body);
		if (res?.error) toaster.create({ type: 'error', title: errorOf(res, 'Not saved — try again.') });
		return res;
	};

	const roleItems = (role: 'hear' | 'speak') => [
		{ value: '', label: 'Not chosen yet' },
		{ value: 'browser', label: 'Free — the visitor’s browser' },
		...VOICE_CARDS.filter(c => c[role] && view.keys[c.id]?.ok).map(c => ({ value: c.id, label: c.name })),
	];
	const missingKey = VOICE_CARDS.every(c => !view.keys[c.id]?.ok);

	return (
		<Flex
			direction='column'
			gap={5}>
			<Flex
				gap={3}
				align='flex-start'
				justify='space-between'>
				<Box>
					<Text {...label}>Voice</Text>
					<Text {...help}>
						Visitors tap a mic, talk, and hear the answer. You bring your own speech service, so you pay it directly and keep control. Off, the chat stays typed.
					</Text>
					{!view.ready && !view.on && (
						<Text
							{...help}
							mt={1}>
							To turn it on: add a key below, then choose who Hears and who Speaks. Or use the free browser option for either.
						</Text>
					)}
				</Box>
				<Flex
					align='center'
					gap={3}>
					<GuideLink section='voice' />
					<Switch.Root
						id='voice-on'
						checked={view.on}
						disabled={saving.isLoading || (!view.on && !view.ready)}
						onCheckedChange={d => change({ on: !!d.checked })}>
						<Switch.HiddenInput />
						<Switch.Control />
					</Switch.Root>
				</Flex>
			</Flex>

			<Box id='voice-pick'>
				<Flex
					justify='space-between'
					align='center'
					mb={2}>
					<Text {...label}>Who hears and who speaks</Text>
					<GuideLink section='voice-pick' />
				</Flex>
				<Grid
					templateColumns={{ base: '1fr', md: '1fr 1fr' }}
					gap={4}>
					<Flex
						direction='column'
						gap={3}>
						<Field2
							title='Hearing'
							hint='Turns what the visitor says into text.'>
							<Dropdown
								size='sm'
								value={view.hear.provider || ''}
								items={roleItems('hear')}
								onChange={provider => provider && change({ hear: { provider } })}
							/>
						</Field2>
						<Field2
							title='Language'
							hint='What visitors speak. “Detect it” works for most services.'>
							<Dropdown
								size='sm'
								value={view.hear.language || 'auto'}
								items={LANGUAGES}
								onChange={language => change({ hear: { language } })}
							/>
						</Field2>
					</Flex>
					<Flex
						direction='column'
						gap={3}>
						<Field2
							title='Speaking'
							hint='Reads the bot’s replies aloud.'>
							<Dropdown
								size='sm'
								value={view.speak.provider || ''}
								items={roleItems('speak')}
								onChange={provider => provider && change({ speak: { provider } })}
							/>
						</Field2>
						<Speaking
							view={view}
							save={change}
						/>
					</Flex>
				</Grid>
				{missingKey && (
					<Text
						{...help}
						mt={2}>
						No key yet — only the free browser option is on offer until one of the services below works.
					</Text>
				)}
			</Box>

			<Box id='voice-limit'>
				<Flex
					justify='space-between'
					align='center'
					mb={2}>
					<Text {...label}>Daily limit</Text>
					<GuideLink section='voice-limit' />
				</Flex>
				<Flex
					align='center'
					gap={2}>
					<Input
						size='sm'
						w='100px'
						type='number'
						min={1}
						max={1440}
						value={minutes}
						onChange={e => setMinutes(e.target.value)}
						onBlur={() => {
							const n = Math.max(1, Math.min(1440, Math.round(Number(minutes) || 0)));
							setMinutes(String(n));
							if (n !== view.dailyMinutes) change({ dailyMinutes: n });
						}}
					/>
					<Text {...help}>minutes of voice a day. After that the chat carries on typed, so a surprise bill can’t build up.</Text>
				</Flex>
			</Box>

			<Box>
				<Text
					{...label}
					mb={2}>
					Speech services
				</Text>
				<Flex
					direction='column'
					gap={3}>
					{VOICE_CARDS.map(card => (
						<ProviderCard
							key={card.id}
							card={card}
							view={view}
						/>
					))}
				</Flex>
			</Box>
			{saving.isLoading && <Spinner size='xs' />}
		</Flex>
	);
};

export default VoiceTab;
