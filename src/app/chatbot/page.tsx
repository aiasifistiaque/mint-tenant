'use client';

import { FC, ReactNode, Suspense, useEffect, useState } from 'react';
import NextLink from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Badge, Box, Button, Field, Flex, Grid, Input, Skeleton, Switch, Tabs, Text, Textarea } from '@chakra-ui/react';
import { Layout } from '@/components/library';
import { ConsoleTabs, Dropdown, EmptyState, PageHeader, Panel } from '@/components/library/cl';
import { HOME, pagePath, projectHref } from '@/components/library/config/lib/constants/panel';
import { useWorkspace } from '@/components/library/tenant';
import GuideLink from '@/components/library/tenant/GuideLink';
import { PasswordInput } from '@/components/ui/password-input';
import { toaster } from '@/components/ui/toaster';
import { useGetChatbotQuery, useSaveChatbotMutation, type ChatbotProvider, type ChatbotView } from '@/components/library/store/services/tenantApi';
import { MODEL_HINT, PROVIDERS, fromSettings, needsKey, same, toInput, type Draft } from './_components/draft';
import DemoChat from './_components/DemoChat';
import KnowledgeTab from './_components/KnowledgeTab';
import InstallTab from './_components/InstallTab';
import VoiceTab from './_components/VoiceTab';
import { FONTS, ICONS, RADII } from './_components/bubbleStyle';

/**
 * The project's AI chatbot (backend docs/chatbot): the AI and its key, how it behaves, what it knows, how a
 * website or Messenger reaches it — and a demo chat that answers with the settings as they are on the page.
 * The super admin turns it on per project; until then the page says so and nothing can be changed.
 */

const TABS = [
	{ value: 'ai', label: 'AI & key' },
	{ value: 'behaviour', label: 'Behaviour' },
	{ value: 'knowledge', label: 'Knowledge' },
	{ value: 'voice', label: 'Voice' },
	{ value: 'install', label: 'Install' },
];

const label: any = { fontSize: '13px', fontWeight: '600', m: 0 };
const help: any = { fontSize: '12px', color: 'fg.muted' };

const Row: FC<{ title: string; hint?: ReactNode; children: ReactNode; id?: string }> = ({ title, hint, children, id }) => (
	<Field.Root id={id}>
		<Field.Label {...label}>{title}</Field.Label>
		{children}
		{hint && <Field.HelperText {...help}>{hint}</Field.HelperText>}
	</Field.Root>
);

const Toggle: FC<{ checked: boolean; onChange: (v: boolean) => void; title: string; hint: string; disabled?: boolean }> = ({ checked, onChange, title, hint, disabled }) => (
	<Flex
		gap={3}
		align='flex-start'
		justify='space-between'>
		<Box>
			<Text {...label}>{title}</Text>
			<Text {...help}>{hint}</Text>
		</Box>
		<Switch.Root
			checked={checked}
			disabled={disabled}
			onCheckedChange={d => onChange(!!d.checked)}>
			<Switch.HiddenInput />
			<Switch.Control />
		</Switch.Root>
	</Flex>
);

const AiTab: FC<{ data: ChatbotView; draft: Draft; set: (p: Partial<Draft>) => void }> = ({ data, draft, set }) => {
	const s = data.settings;
	const provider = PROVIDERS.find(p => p.value === draft.provider) || PROVIDERS[0];
	const listed = data.choices.models[draft.provider] || [];
	const keyShown = s?.hasKey && !draft.clearKey;
	const ownKey = needsKey(draft.provider);
	return (
		<Flex
			direction='column'
			gap={5}>
			<Toggle
				title='Answer people'
				hint='On: the bot answers on your website and other channels. Off: messages are still saved, nobody gets an answer. The demo chat works either way.'
				checked={draft.live}
				onChange={live => set({ live })}
			/>
			<Grid
				templateColumns={{ base: '1fr', md: '1fr 1fr' }}
				gap={4}>
				<Row
					id='chatbot-ai'
					title='AI'>
					<Dropdown
						size='sm'
						value={draft.provider}
						items={PROVIDERS.map(p => ({ value: p.value, label: p.label }))}
						onChange={v => {
							const p = v as ChatbotProvider;
							const first = data.choices.models[p]?.[0]?.value || MODEL_HINT[p];
							set({ provider: p, model: first, ...(p !== s?.provider && { apiKey: '' }) });
						}}
					/>
				</Row>
				<Row
					title='Model'
					hint={listed.length ? 'Faster models answer sooner and cost less; bigger ones reason better.' : `Any ${provider.label} model name, like ${MODEL_HINT[draft.provider]}.`}>
					{listed.length ? (
						<Dropdown
							size='sm'
							value={draft.model}
							items={[...listed, ...(listed.some(m => m.value === draft.model) ? [] : [{ value: draft.model, label: draft.model }])]}
							onChange={model => set({ model })}
						/>
					) : (
						<Input
							size='sm'
							value={draft.model}
							maxLength={120}
							placeholder={MODEL_HINT[draft.provider]}
							onChange={e => set({ model: e.target.value.trim() })}
						/>
					)}
				</Row>
			</Grid>
			{!ownKey && (
				<Text
					id='chatbot-key'
					fontSize='13px'
					color='fg.muted'>
					Mint AI runs on Mint’s own servers, so there’s no key to add and nothing to pay an AI company. The first answer after a quiet spell can take up to a minute while it wakes up. It answers questions but doesn’t save leads by itself yet.
				</Text>
			)}
			{ownKey && (
			<Row
				id='chatbot-key'
				title='API key'
				hint={
					<>
						Your own key from {provider.label} —{' '}
						<a
							href={provider.keyFrom}
							target='_blank'
							rel='noreferrer'
							style={{ textDecoration: 'underline' }}>
							get one
						</a>
						. The bot’s answers are billed to it. It’s stored encrypted and never shown again.
					</>
				}>
				{keyShown && !draft.apiKey ? (
					<Flex
						gap={2}
						align='center'
						w='full'>
						<Text
							fontSize='13px'
							fontFamily='mono'
							flex={1}>
							Saved •••• {s?.apiKeyLast4}
						</Text>
						<Button
							size='xs'
							variant='outline'
							onClick={() => set({ apiKey: ' ' })}>
							Replace
						</Button>
						<Button
							size='xs'
							variant='ghost'
							colorPalette='red'
							onClick={() => set({ clearKey: true })}>
							Remove
						</Button>
					</Flex>
				) : (
					<PasswordInput
						size='sm'
						autoComplete='off'
						value={draft.apiKey.trimStart()}
						placeholder={provider.keyHint}
						onChange={e => set({ apiKey: e.target.value, clearKey: draft.clearKey && !e.target.value })}
					/>
				)}
			</Row>
			)}
			{ownKey && draft.clearKey && !draft.apiKey && (
				<Text
					fontSize='12px'
					color='red.fg'>
					The saved key is removed when you save. The bot can’t answer without one.
				</Text>
			)}
		</Flex>
	);
};

const BehaviourTab: FC<{ draft: Draft; set: (p: Partial<Draft>) => void }> = ({ draft, set }) => (
	<Flex
		direction='column'
		gap={5}>
		<Grid
			templateColumns={{ base: '1fr', md: '1fr 2fr' }}
			gap={4}>
			<Row
				title='Name'
				hint='Its name. It speaks as this person: name it Doe and it says “Hi there, welcome! I'm Doe…”. Left empty it is Hades.'>
				<Input
					size='sm'
					value={draft.name}
					maxLength={80}
					onChange={e => set({ name: e.target.value })}
				/>
			</Row>
			<Row
				title='Greeting'
				hint='The first message a visitor sees. Leave it empty and the bot introduces itself by name and says what it can do. {name} in your own text becomes its name.'>
				<Input
					size='sm'
					value={draft.greeting}
					maxLength={500}
					placeholder='Hi there, welcome! I’m Hades 😊 What are you looking for today?'
					onChange={e => set({ greeting: e.target.value })}
				/>
			</Row>
		</Grid>
		<Row
			id='chatbot-instructions'
			title='Instructions'
			hint='How it talks and what it does: tone, language, what to recommend, when to ask for a phone number. Facts go on Knowledge.'>
			<Textarea
				size='sm'
				rows={8}
				value={draft.instructions}
				maxLength={20000}
				placeholder={'Be friendly and short. Answer in the language the person writes in.\nRecommend the Growth package to shops with more than 100 products.'}
				onChange={e => set({ instructions: e.target.value })}
			/>
		</Row>
		<Row
			title='When it can’t answer'
			hint='Sent when the AI is down, the key fails or the daily limit is reached.'>
			<Input
				size='sm'
				value={draft.fallback}
				maxLength={1000}
				placeholder='Thanks! Someone from our team will reply soon.'
				onChange={e => set({ fallback: e.target.value })}
			/>
		</Row>
		<Toggle
			title='Collect leads'
			hint='The bot asks interested people for a name and phone or email, and marks the chat Lead — or Wants a person when they ask for one.'
			checked={draft.collectLeads}
			onChange={collectLeads => set({ collectLeads })}
		/>
		<Grid
			templateColumns={{ base: '1fr', md: '1fr 1fr' }}
			gap={4}>
			<Row
				id='chatbot-pause'
				title='Pause after your team answers'
				hint='Hours the bot stays quiet in a chat after a person from your team writes in it. 0: never pauses.'>
				<Input
					size='sm'
					type='number'
					min={0}
					max={168}
					value={draft.pauseHours}
					onChange={e => set({ pauseHours: Math.min(168, Math.max(0, Number(e.target.value) || 0)) })}
				/>
			</Row>
			<Row
				title='Answers a day'
				hint='At most this many answers a day, to cap what the key spends. Then the fallback message.'>
				<Input
					size='sm'
					type='number'
					min={1}
					max={100000}
					value={draft.dailyLimit}
					onChange={e => set({ dailyLimit: Math.min(100000, Math.max(1, Number(e.target.value) || 1)) })}
				/>
			</Row>
		</Grid>
		<BubbleSection
			draft={draft}
			set={set}
		/>
	</Flex>
);

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Black or white, whichever reads on the colour (as chat.js picks it). */
const inkOn = (hex: string) => {
	const c = parseInt(hex.slice(1), 16);
	return 0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255) > 160 ? '#111111' : '#ffffff';
};

/** The chat button chat.js draws on a website (backend docs/chatbot CB-09), with a preview of it. */
const BubbleSection: FC<{ draft: Draft; set: (p: Partial<Draft>) => void }> = ({ draft, set }) => {
	const b = draft.bubble;
	const put = (patch: Partial<Draft['bubble']>) => set({ bubble: { ...b, ...patch } });
	const [hex, setHex] = useState(b.color);
	useEffect(() => setHex(b.color), [b.color]);
	const color = HEX.test(b.color) ? b.color : '#111111';
	return (
		<Box
			id='chatbot-bubble'
			borderTopWidth='1px'
			pt={5}>
			<Flex
				direction='column'
				gap={4}>
				<Flex justify='flex-end'>
					<GuideLink section='chatbot-bubble' />
				</Flex>
				<Toggle
					title='Chat button on your website'
					hint='The round button chat.js draws in a corner of every page (Install → Script or Cloudflare). Off: the script draws nothing.'
					checked={b.show}
					onChange={show => put({ show })}
				/>
				{b.show && (
					<Grid
						templateColumns={{ base: '1fr', md: '1fr 1fr 1fr' }}
						gap={4}>
						<Row
							title='Colour'
							hint='The button, the header and your visitor’s messages.'>
							<Flex
								gap={2}
								align='center'>
								<input
									type='color'
									aria-label='Pick the colour'
									value={color}
									onChange={e => put({ color: e.target.value })}
									style={{ width: 36, height: 32, border: 0, padding: 0, background: 'transparent', cursor: 'pointer' }}
								/>
								<Input
									size='sm'
									fontFamily='mono'
									value={hex}
									maxLength={7}
									onChange={e => {
										const v = e.target.value.trim();
										setHex(v);
										if (HEX.test(v)) put({ color: v.toLowerCase() });
									}}
								/>
							</Flex>
						</Row>
						<Row
							title='Corner'
							hint='Where on the page it sits.'>
							<Dropdown
								size='sm'
								value={b.position}
								items={[
									{ value: 'right', label: 'Bottom right' },
									{ value: 'left', label: 'Bottom left' },
								]}
								onChange={v => put({ position: v === 'left' ? 'left' : 'right' })}
							/>
						</Row>
						<Row
							title='Opens by itself after'
							hint='Seconds on the first visit; 0 = only when clicked.'>
							<Input
								size='sm'
								type='number'
								min={0}
								max={600}
								value={b.openAfter}
								onChange={e => put({ openAfter: Math.min(600, Math.max(0, Math.round(Number(e.target.value) || 0))) })}
							/>
						</Row>
						<Row
							title='Words on the button'
							hint='Empty: the round button alone.'>
							<Input
								size='sm'
								value={b.label}
								maxLength={40}
								placeholder='Chat with us'
								onChange={e => put({ label: e.target.value })}
							/>
						</Row>
						<Row
							title='Icon'
							hint='The picture on the button.'>
							<Dropdown
								size='sm'
								value={b.icon || 'default'}
								items={ICONS.map(i => ({ value: i.value || 'default', label: i.label }))}
								onChange={v => put({ icon: (v === 'default' ? '' : v) as Draft['bubble']['icon'] })}
							/>
						</Row>
						<Row
							title='Font'
							hint='The typeface inside the chat.'>
							<Dropdown
								size='sm'
								value={b.font || 'default'}
								items={FONTS.map(f => ({ value: f.value || 'default', label: f.label }))}
								onChange={v => put({ font: (v === 'default' ? '' : v) as Draft['bubble']['font'] })}
							/>
						</Row>
						<Row
							title='Corners'
							hint='How round the chat box, button, messages and fields are.'>
							<Dropdown
								size='sm'
								value={b.radius}
								items={RADII.map(r => ({ value: r.value, label: r.label }))}
								onChange={v => put({ radius: v as Draft['bubble']['radius'] })}
							/>
						</Row>
						<Box gridColumn={{ md: 'span 2' }}>
							<Text
								{...label}
								mb={2}>
								Preview
							</Text>
							<Flex
								h='96px'
								borderWidth='1px'
								borderRadius='md'
								bg='bg.muted'
								align='flex-end'
								justify={b.position === 'left' ? 'flex-start' : 'flex-end'}
								p={3}>
								<Flex
									as='span'
									align='center'
									gap={2}
									h='48px'
									minW='48px'
									px={b.label ? 4 : 0}
									justify='center'
									boxShadow='md'
									fontSize='14px'
									fontWeight='600'
									style={{ background: color, color: inkOn(color), borderRadius: RADII.find(r => r.value === b.radius)?.button ?? 0, fontFamily: FONTS.find(f => f.value === b.font)?.css }}>
									<svg
										viewBox='0 0 24 24'
										width='22'
										height='22'
										fill='none'
										stroke='currentColor'
										strokeWidth='2'
										strokeLinecap='round'
										strokeLinejoin='round'
										aria-hidden='true'>
										<g dangerouslySetInnerHTML={{ __html: (ICONS.find(i => i.value === b.icon) || ICONS[0]).svg }} />
									</svg>
									{b.label}
								</Flex>
							</Flex>
						</Box>
					</Grid>
				)}
			</Flex>
		</Box>
	);
};

function Chatbot() {
	const router = useRouter();
	const params = useSearchParams();
	const { project, can, isLoading: loadingProject } = useWorkspace();
	const allowed = can('build') || can('manage-projects');
	const { data, isLoading, isError } = useGetChatbotQuery(undefined, { skip: !project || !allowed });
	const [save, { isLoading: saving }] = useSaveChatbotMutation();
	const [draft, setDraft] = useState<Draft>(() => fromSettings(null));
	const saved = fromSettings(data?.settings);
	const dirty = !!data && !same(draft, saved);
	const tab = TABS.some(t => t.value === params.get('tab')) ? (params.get('tab') as string) : 'ai';

	useEffect(() => {
		if (data) setDraft(fromSettings(data.settings));
		// Only when what's saved changes, not on every refetch of the same settings
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [data?.settings?.updatedAt, !!data]);

	const set = (patch: Partial<Draft>) => setDraft(d => ({ ...d, ...patch }));

	const onSave = async () => {
		try {
			const r = await save(toInput(draft)).unwrap();
			setDraft(fromSettings(r.settings as any));
			toaster.create({
				type: 'success',
				title: 'Chatbot saved',
				description: r.built?.length ? 'Chat conversations, Chat messages and Chatbot knowledge are now in the sidebar, under Chatbot.' : undefined,
			});
		} catch (e: any) {
			toaster.create({ type: 'error', title: e?.data?.message || 'Not saved — try again.' });
		}
	};

	const badge = !data ? null : data.locked ? (
		<Badge colorPalette='gray'>Locked</Badge>
	) : data.settings?.live ? (
		<Badge colorPalette='green'>Live</Badge>
	) : (
		<Badge colorPalette='gray'>Off</Badge>
	);

	const body = () => {
		if (loadingProject || !project) return <Skeleton h='320px' />;
		if (!allowed)
			return (
				<EmptyState
					title='For people who build'
					description='Roles with Build or Manage projects set up the chatbot.'
				/>
			);
		if (isLoading) return <Skeleton h='320px' />;
		if (isError || !data)
			return (
				<EmptyState
					title='The chatbot couldn’t be loaded'
					description='Reload the page to try again.'
				/>
			);
		if (data.locked)
			return (
				<Panel>
					<EmptyState
						title='The chatbot isn’t on for this project yet'
						description='An AI chatbot that answers on your website, Messenger and Instagram from what you tell it, and passes leads to your team. Ask Mint to turn it on for this project.'
						action={<GuideLink section='chatbot' />}
					/>
				</Panel>
			);
		return (
			<Grid
				templateColumns={{ base: '1fr', lg: 'minmax(0, 1fr) 380px' }}
				gap={5}
				alignItems='start'>
				<Flex
					direction='column'
					gap={5}
					minW={0}>
					{data.counts && (
						<Flex
							gap={5}
							fontSize='12.5px'
							color='fg.muted'
							wrap='wrap'>
							<Link href={pagePath(data.routes.conversations)}>{data.counts.conversations} conversations</Link>
							<Link href={`${pagePath(data.routes.conversations)}?status=lead`}>{data.counts.leads} leads and hand-overs</Link>
							<Link href={pagePath(data.routes.knowledge)}>{data.counts.articles} knowledge articles</Link>
						</Flex>
					)}
					<Panel
						title='Set up'
						actions={<GuideLink section='chatbot' />}>
						<ConsoleTabs
							tabs={TABS}
							value={tab}
							onChange={v => router.replace(`?tab=${v}`, { scroll: false })}>
							<Tabs.Content value='ai'>
								<AiTab
									data={data}
									draft={draft}
									set={set}
								/>
							</Tabs.Content>
							<Tabs.Content value='behaviour'>
								<BehaviourTab
									draft={draft}
									set={set}
								/>
							</Tabs.Content>
							<Tabs.Content value='knowledge'>
								<KnowledgeTab
									data={data}
									draft={draft}
									set={set}
								/>
							</Tabs.Content>
							<Tabs.Content value='voice'>
								<VoiceTab data={data} />
							</Tabs.Content>
							<Tabs.Content value='install'>
								<InstallTab />
							</Tabs.Content>
						</ConsoleTabs>
					</Panel>
					{(dirty || !data.settings) && (
						<Flex
							position='sticky'
							bottom={4}
							zIndex={2}
							gap={3}
							align='center'
							justify='space-between'
							bg='bg.panel'
							borderWidth='1px'
							borderColor='border'
							borderRadius='12px'
							boxShadow='md'
							px={4}
							py={3}>
							<Text fontSize='13px'>{data.settings ? 'You have changes that aren’t saved.' : 'Save to set up the chatbot and add its pages.'}</Text>
							<Flex gap={2}>
								{dirty && data.settings && (
									<Button
										size='sm'
										variant='ghost'
										onClick={() => setDraft(saved)}>
										Undo
									</Button>
								)}
								<Button
									size='sm'
									loading={saving}
									onClick={onSave}>
									Save
								</Button>
							</Flex>
						</Flex>
					)}
				</Flex>
				<Box
					position={{ lg: 'sticky' }}
					top={{ lg: 4 }}>
					<DemoChat
						draft={draft}
						hasKey={!!data.settings?.hasKey && !draft.clearKey}
						voice={data.voice}
					/>
				</Box>
			</Grid>
		);
	};

	return (
		<Layout
			title='Chatbot'
			path='chatbot'>
			<Flex
				direction='column'
				gap={5}
				maxW='1240px'>
				<PageHeader
					breadcrumbs={[
						{ href: HOME, title: 'Home' },
						{ href: '#', title: 'Chatbot' },
					]}
					title='Chatbot'
					badge={badge}
					meta='An AI that answers your visitors from what you tell it — with your own AI key — and hands leads to your team.'
				/>
				{body()}
			</Flex>
		</Layout>
	);
}

const Link: FC<{ href: string; children: ReactNode }> = ({ href, children }) => (
	<NextLink
		href={projectHref(href)}
		style={{ textDecoration: 'underline', textUnderlineOffset: '2px' }}>
		{children}
	</NextLink>
);

// useSearchParams (the ?tab=) needs a Suspense boundary to prerender.
export default function ChatbotPage() {
	return (
		<Suspense>
			<Chatbot />
		</Suspense>
	);
}
