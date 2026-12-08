'use client';

import { useEffect, useState } from 'react';
import NextLink from 'next/link';
import { Badge, Box, Button, Field, Flex, Grid, Input, Skeleton, Tabs, Text, Textarea } from '@chakra-ui/react';
import { Facebook, MessageCircle, RefreshCw } from 'lucide-react';
import { Layout } from '@/components/library';
import { EmptyState, PageHeader, Panel, StatusDot } from '@/components/library/cl';
import { HOME, projectHref } from '@/components/library/config/lib/constants/panel';
import { useWorkspace } from '@/components/library/tenant';
import GuideLink from '@/components/library/tenant/GuideLink';
import { PasswordInput } from '@/components/ui/password-input';
import ConnectFacebook from './_components/ConnectFacebook';
import WhatsAppTab from './_components/WhatsAppTab';
import { Code, Ext, label, help, META_APPS, Paste, Step, Toggle, when } from './_components/parts';
import { toaster } from '@/components/ui/toaster';
import {
	useGetChatbotQuery,
	useNewChatbotVerifyTokenMutation,
	useSaveChatbotSocialMutation,
	type ChatbotSocial,
} from '@/components/library/store/services/tenantApi';

/**
 * The social bot (backend docs/chatbot): the project's chatbot answering on its Facebook Page (Messenger) and the
 * Page's Instagram account. The project makes its own Meta app; Meta calls Mint's webhook
 * (https://api.mintapp.cloud/public/meta/<project id>), and the bot answers with the Page token — no server of the
 * project's own. The page walks through the Meta side step by step, gives the webhook address and verify token to
 * paste, and keeps the App ID, App secret and Page token. Same bot, same knowledge and limits as the Chatbot page.
 *
 * Two tabs: Facebook & Instagram, and WhatsApp (backend docs/social-connect/WHATSAPP.md — Connect WhatsApp through
 * Embedded Signup, or the project's own app). ?tab=whatsapp opens the second.
 *
 * Connect Facebook (backend docs/social-connect MB-06) comes first: the project's Pages through Mint's own Meta app,
 * no app of their own. The own-app steps sit under "Use my own Meta app" (D11), open when they're already set up.
 */


/** Where the connection stands, from what's saved and what Meta last did. */
const stateOf = (s: ChatbotSocial) => {
	if (!s.appId || !s.hasAppSecret || !s.hasPageToken) return { tone: 'idle', text: 'Not connected' } as const;
	if (s.lastError && (!s.lastEventAt || (s.lastErrorAt && s.lastErrorAt >= s.lastEventAt))) return { tone: 'failed', text: 'Needs attention' } as const;
	if (s.lastEventAt) return { tone: 'running', text: 'Connected' } as const;
	return { tone: 'pending', text: 'Waiting for the first message' } as const;
};

export default function SocialBotPage() {
	const { project, can, isLoading: loadingProject } = useWorkspace();
	const allowed = can('build') || can('manage-projects');
	const { data, isLoading, isError } = useGetChatbotQuery(undefined, { skip: !project || !allowed });
	const [save, { isLoading: saving }] = useSaveChatbotSocialMutation();
	const [renew, { isLoading: renewing }] = useNewChatbotVerifyTokenMutation();
	const social = data?.social || null;

	const [appId, setAppId] = useState('');
	const [appSecret, setAppSecret] = useState('');
	const [pageToken, setPageToken] = useState('');
	useEffect(() => {
		if (social) setAppId(social.appId);
	}, [social?.appId]); // eslint-disable-line react-hooks/exhaustive-deps

	// The tab, kept in the address (?tab=whatsapp) so links and notifications open the right one
	const [tab, setTab] = useState('facebook');
	useEffect(() => {
		if (new URLSearchParams(window.location.search).get('tab') === 'whatsapp') setTab('whatsapp');
	}, []);
	const pickTab = (t: string) => {
		setTab(t);
		const q = new URLSearchParams(window.location.search);
		if (t === 'whatsapp') q.set('tab', 'whatsapp');
		else q.delete('tab');
		const rest = q.toString();
		window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}`);
	};

	const [ownApp, setOwnApp] = useState<boolean | null>(null);
	const ownAppOpen = ownApp ?? !!(social && (social.appId || social.hasPageToken));

	const keysChanged = !!social && (appId.trim() !== social.appId || !!appSecret.trim() || !!pageToken.trim());

	const onSave = async () => {
		try {
			const r = await save({
				appId: appId.trim(),
				...(appSecret.trim() && { appSecret: appSecret.trim() }),
				...(pageToken.trim() && { pageToken: pageToken.trim() }),
			}).unwrap();
			setAppSecret('');
			setPageToken('');
			if (r.subscribed && !r.subscribed.ok)
				toaster.create({
					type: 'warning',
					title: `Saved, and connected to ${r.social.pageName || 'the Page'} — but Meta didn’t send its messages here yet`,
					description: `${r.subscribed.error} Check step 3: the webhook and its fields.`,
				});
			else toaster.create({ type: 'success', title: r.social.pageName ? `Connected to ${r.social.pageName}` : 'Saved' });
		} catch (e: any) {
			toaster.create({ type: 'error', title: e?.data?.message || 'Not saved — try again.' });
		}
	};

	const setChannel = async (patch: { messenger?: boolean; instagram?: boolean }) => {
		try {
			await save(patch).unwrap();
		} catch (e: any) {
			toaster.create({ type: 'error', title: e?.data?.message || 'Not saved — try again.' });
		}
	};

	const onRenew = async () => {
		try {
			await renew().unwrap();
			toaster.create({ type: 'success', title: 'New verify token', description: 'Paste it into the Meta app’s webhook and verify again.' });
		} catch (e: any) {
			toaster.create({ type: 'error', title: e?.data?.message || 'Not changed — try again.' });
		}
	};

	const body = () => {
		if (loadingProject || !project || (allowed && isLoading)) return <Skeleton h='420px' />;
		if (!allowed)
			return (
				<EmptyState
					title='For people who build'
					description='Roles with Build or Manage projects set up the social bot.'
				/>
			);
		if (isError || !data)
			return (
				<EmptyState
					title='The social bot couldn’t be loaded'
					description='Reload the page to try again.'
				/>
			);
		if (data.locked)
			return (
				<Panel>
					<EmptyState
						title='The chatbot isn’t on for this project yet'
						description='The social bot is the project’s chatbot on Messenger, Instagram and WhatsApp. Ask Mint to turn the chatbot on for this project.'
						action={<GuideLink section='social-bot' />}
					/>
				</Panel>
			);
		if (!data.settings || !social)
			return (
				<Panel>
					<EmptyState
						title='Set up the chatbot first'
						description='The social bot answers with the chatbot’s AI, instructions and knowledge. Pick its AI and save on the Chatbot page, then come back here.'
						action={
							<Button
								size='sm'
								asChild>
								<NextLink href={projectHref('/chatbot')}>Open the Chatbot page</NextLink>
							</Button>
						}
					/>
				</Panel>
			);

		const state = stateOf(social);
		const keysDone = !!social.appId && social.hasAppSecret && social.hasPageToken;

		const facebook = (
			<Flex
				direction='column'
				gap={5}>
				<ConnectFacebook />
				<Panel>
					<Toggle
						title='Use my own Meta app'
						hint='For teams that want their own app’s name on the messages. Use one way per Page, not both.'
						checked={ownAppOpen}
						onChange={setOwnApp}
					/>
				</Panel>
				{ownAppOpen && (
			<Grid
				templateColumns={{ base: '1fr', lg: 'minmax(0, 1fr) 360px' }}
				gap={5}
				alignItems='start'>
				<Panel
					title='Connect Messenger and Instagram'
					actions={<GuideLink section='social-bot' />}>
					<Box px={1}>
						<Step
							n={1}
							title='Make a Meta app'
							done={!!social.appId}
							guide='social-bot-app'>
							<ol>
								<li>
									Open <Ext href={META_APPS}>Meta for Developers → My Apps</Ext> with the Facebook account that manages your Page, and choose <b>Create app</b>.
								</li>
								<li>
									For the use case pick <b>Engage with customers on Messenger from Meta</b>. Add <b>Manage messaging &amp; content on Instagram</b> too if the bot should answer on Instagram.
								</li>
								<li>Connect it to your business portfolio (Meta asks), give it a name and create it.</li>
								<li>
									In the app, <b>App settings → Basic</b> shows the <b>App ID</b> and the <b>App secret</b> (press Show). You paste both in step 4.
								</li>
							</ol>
						</Step>
						<Step
							n={2}
							title='Connect your Page (and Instagram)'
							done={social.hasPageToken}
							guide='social-bot-page'>
							<ol>
								<li>
									In the app, open <b>Messenger → Messenger API Settings</b>. Under <b>Generate access tokens</b> press <b>Connect</b> (or Add Page), pick your Facebook Page and allow everything Meta asks for.
								</li>
								<li>
									Press <b>Generate</b> next to the Page and copy the <b>Page access token</b> — you paste it in step 4. A token made here doesn’t expire.
								</li>
								<li>
									For Instagram: the Instagram account must be a <b>professional</b> (business or creator) account <b>linked to the Page</b>. In the Instagram app on a phone, turn on{' '}
									<b>Settings → Messages and story replies → Message controls → Connected tools → Allow access to messages</b>.
								</li>
							</ol>
						</Step>
						<Step
							n={3}
							title='Point the webhook at Mint'
							done={!!social.lastEventAt}
							guide='social-bot-webhook'>
							<ol>
								<li>
									Still in <b>Messenger API Settings</b>, under <b>Configure webhooks</b>, paste the <b>Callback URL</b> and <b>Verify token</b> below and press <b>Verify and save</b>.
								</li>
								<li>
									Subscribe to the webhook fields <Code>messages</Code> and <Code>message_echoes</Code>. Mint asks Meta to send your Page’s messages here when you save step 4; if that
									couldn’t be done, press <b>Add subscriptions</b> next to the Page and tick the two fields.
								</li>
								<li>
									For Instagram, do the same under <b>Instagram → API setup with Facebook login → Configure webhooks</b>: the same address and token, field <Code>messages</Code>.
								</li>
							</ol>
							<Paste
								title='Callback URL'
								value={social.webhookUrl}
							/>
							<Paste
								title='Verify token'
								value={social.verifyToken}
								action={
									<Button
										size='2xs'
										variant='ghost'
										loading={renewing}
										onClick={onRenew}>
										<RefreshCw size={12} />
										New token
									</Button>
								}
							/>
							<Text
								{...help}
								mt={2}>
								Meta calls this address when it verifies the webhook and for every message. Only your app can use it: each call is signed with your App secret.
							</Text>
						</Step>
						<Step
							n={4}
							title='Give Mint the app’s keys'
							done={keysDone}
							guide='social-bot-keys'>
							<Text mb={3}>Mint checks each one with Meta when you save. The secret and the token are kept sealed and never shown again — only their last 4 characters.</Text>
							<Flex
								direction='column'
								gap={3}
								maxW='520px'>
								<Field.Root>
									<Field.Label {...label}>App ID</Field.Label>
									<Input
										size='sm'
										inputMode='numeric'
										value={appId}
										placeholder='e.g. 1234567890123456'
										onChange={e => setAppId(e.target.value.replace(/\D/g, ''))}
									/>
								</Field.Root>
								<Field.Root>
									<Field.Label {...label}>App secret</Field.Label>
									<PasswordInput
										size='sm'
										value={appSecret}
										autoComplete='off'
										placeholder={social.hasAppSecret ? `Saved — ends in ${social.appSecretLast4}. Paste a new one to change it.` : 'From App settings → Basic'}
										onChange={e => setAppSecret(e.target.value)}
									/>
								</Field.Root>
								<Field.Root>
									<Field.Label {...label}>Page access token</Field.Label>
									<Textarea
										size='sm'
										rows={3}
										fontFamily='mono'
										fontSize='12px'
										autoComplete='off'
										value={pageToken}
										placeholder={social.hasPageToken ? `Saved for ${social.pageName || 'your Page'} — ends in ${social.pageTokenLast4}. Paste a new one to change it.` : 'From Messenger API Settings → Generate access tokens'}
										onChange={e => setPageToken(e.target.value)}
									/>
								</Field.Root>
								<Flex>
									<Button
										size='sm'
										loading={saving}
										disabled={!keysChanged || !appId.trim()}
										onClick={onSave}>
										Save and connect
									</Button>
								</Flex>
							</Flex>
						</Step>
						<Step
							n={5}
							title='Test it, then go live'
							done={!!social.lastEventAt}
							guide='social-bot-live'>
							<ol>
								<li>
									Send your Page a message from a Facebook account that has a role on the app (you, as its admin). The bot answers in a few seconds, and the chat shows up under{' '}
									<b>Chat conversations</b>.
								</li>
								<li>
									While the app is in <b>Development</b> mode the bot only answers people with a role on the app. To answer everyone, ask for <b>Advanced access</b> to{' '}
									<Code>pages_messaging</Code> (and <Code>instagram_manage_messages</Code> for Instagram) in <b>App Review</b>, then switch the app to <b>Live</b>.
								</li>
								<li>When someone from your team writes in a chat from Meta Business Suite, the bot goes quiet in that chat for the hours set on the Chatbot page.</li>
							</ol>
						</Step>
					</Box>
				</Panel>

				<Flex
					direction='column'
					gap={5}
					position={{ lg: 'sticky' }}
					top={{ lg: 4 }}>
					<Panel title='Status'>
						<Flex
							direction='column'
							gap={3}
							fontSize='13px'>
							<Flex
								align='center'
								gap={2}>
								<StatusDot
									tone={state.tone}
									label={state.text}
								/>
							</Flex>
							{social.pageName && (
								<Text {...help}>
									Page: <b>{social.pageName}</b>
								</Text>
							)}
							<Text {...help}>{social.lastEventAt ? `Meta last called ${when(social.lastEventAt)}.` : 'Meta hasn’t sent a message here yet.'}</Text>
							{social.lastError && (
								<Box
									bg='red.subtle'
									color='red.fg'
									borderRadius='8px'
									px={3}
									py={2}
									fontSize='12px'>
									{social.lastError}
									{social.lastErrorAt && (
										<Text
											opacity={0.8}
											mt={1}>
											{when(social.lastErrorAt)}
										</Text>
									)}
								</Box>
							)}
							{!data.settings.live && (
								<Text
									{...help}
									color='orange.fg'>
									The chatbot is off, so messages get its fallback answer. Turn it on on the{' '}
									<NextLink
										href={projectHref('/chatbot')}
										style={{ textDecoration: 'underline' }}>
										Chatbot page
									</NextLink>
									.
								</Text>
							)}
						</Flex>
					</Panel>
					<Panel title='Answer on'>
						<Flex
							direction='column'
							gap={4}>
							<Toggle
								title='Messenger'
								hint='Messages to your Facebook Page.'
								checked={social.messenger}
								disabled={saving}
								onChange={v => setChannel({ messenger: v })}
							/>
							<Toggle
								title='Instagram'
								hint='Direct messages to the Page’s Instagram account.'
								checked={social.instagram}
								disabled={saving}
								onChange={v => setChannel({ instagram: v })}
							/>
						</Flex>
					</Panel>
					<Badge
						alignSelf='flex-start'
						colorPalette='gray'
						variant='subtle'>
						Same AI, instructions and knowledge as the Chatbot page
					</Badge>
				</Flex>
			</Grid>
				)}
			</Flex>
		);

		return (
			<Tabs.Root
				value={tab}
				onValueChange={d => pickTab(d.value)}
				variant='line'
				lazyMount>
				<Tabs.List mb={5}>
					<Tabs.Trigger value='facebook'>
						<Facebook size={14} />
						Facebook &amp; Instagram
					</Tabs.Trigger>
					<Tabs.Trigger value='whatsapp'>
						<MessageCircle size={14} />
						WhatsApp
					</Tabs.Trigger>
				</Tabs.List>
				<Tabs.Content value='facebook'>{facebook}</Tabs.Content>
				<Tabs.Content value='whatsapp'>
					<WhatsAppTab
						whatsapp={data.whatsapp ?? null}
						chatbotLive={!!data.settings.live}
					/>
				</Tabs.Content>
			</Tabs.Root>
		);
	};

	return (
		<Layout
			title='Social bot'
			path='social-bot'>
			<Flex
				direction='column'
				gap={5}
				maxW='1240px'>
				<PageHeader
					breadcrumbs={[
						{ href: HOME, title: 'Home' },
						{ href: projectHref('/chatbot'), title: 'Chatbot' },
						{ href: '#', title: 'Social bot' },
					]}
					title='Social bot'
					meta='Your chatbot on Messenger, Instagram and WhatsApp: connect your Facebook Page or your WhatsApp number, and the bot answers their messages with what it knows.'
				/>
				{body()}
			</Flex>
		</Layout>
	);
}
