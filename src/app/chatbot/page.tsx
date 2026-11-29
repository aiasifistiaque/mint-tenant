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

/**
 * The project's AI chatbot (backend docs/chatbot): the AI and its key, how it behaves, what it knows, how a
 * website or Messenger reaches it — and a demo chat that answers with the settings as they are on the page.
 * The super admin turns it on per project; until then the page says so and nothing can be changed.
 */

const TABS = [
	{ value: 'ai', label: 'AI & key' },
	{ value: 'behaviour', label: 'Behaviour' },
	{ value: 'knowledge', label: 'Knowledge' },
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
				hint='What it calls itself.'>
				<Input
					size='sm'
					value={draft.name}
					maxLength={80}
					onChange={e => set({ name: e.target.value })}
				/>
			</Row>
			<Row
				title='Greeting'
				hint='The first message a visitor sees.'>
				<Input
					size='sm'
					value={draft.greeting}
					maxLength={500}
					placeholder='Hi! Ask me about our services and prices.'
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
	</Flex>
);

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
