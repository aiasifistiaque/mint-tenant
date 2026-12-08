'use client';

import { FC, useEffect, useState } from 'react';
import NextLink from 'next/link';
import { Box, Button, Field, Flex, Grid, Input, Text, Textarea } from '@chakra-ui/react';
import { RefreshCw } from 'lucide-react';
import { Panel, StatusDot } from '@/components/library/cl';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import GuideLink from '@/components/library/tenant/GuideLink';
import { PasswordInput } from '@/components/ui/password-input';
import { toaster } from '@/components/ui/toaster';
import { useNewWaVerifyTokenMutation, useSaveChatbotWhatsAppMutation, type ChatbotWhatsApp } from '@/components/library/store/services/tenantApi';
import ConnectWhatsApp from './ConnectWhatsApp';
import { Code, Ext, help, label, META_APPS, Paste, Step, Toggle, when } from './parts';

/**
 * The Social bot page's WhatsApp tab (backend docs/social-connect/WHATSAPP.md WA-05): what to have ready, Connect
 * WhatsApp (Mint's own app, Embedded Signup) first, and under "Use my own WhatsApp app" the steps for a Meta app of
 * the project's own — Meta calls https://api.mintapp.cloud/public/whatsapp/<project id> and the bot answers with the
 * project's token.
 */

const BUSINESS_SETTINGS = 'https://business.facebook.com/settings/system-users';
const PRICING = 'https://developers.facebook.com/docs/whatsapp/pricing';

const stateOf = (w: ChatbotWhatsApp) => {
	if (!w.appId || !w.hasAppSecret || !w.hasToken || !w.phoneNumberId) return { tone: 'idle', text: 'Not connected' } as const;
	if (!w.on) return { tone: 'idle', text: 'Off' } as const;
	if (w.lastError && (!w.lastEventAt || (w.lastErrorAt && w.lastErrorAt >= w.lastEventAt))) return { tone: 'failed', text: 'Needs attention' } as const;
	if (w.lastEventAt) return { tone: 'running', text: 'Connected' } as const;
	return { tone: 'pending', text: 'Waiting for the first message' } as const;
};

/** What to have ready, whichever way they connect. */
const BeforeYouStart: FC = () => (
	<Panel
		title='Before you start'
		actions={<GuideLink section='social-bot-whatsapp-before' />}>
		<Box
			as='ul'
			fontSize='12.5px'
			color='fg.muted'
			pl='18px'
			display='flex'
			flexDirection='column'
			gap={1.5}
			css={{ '& b': { color: 'var(--chakra-colors-fg)', fontWeight: 600 } }}>
			<li>
				<b>A phone number that can get an SMS or a call.</b> It can’t be signed in to the regular WhatsApp or WhatsApp Business app at the same time — delete that account on the phone first, or use a new
				number. (Meta lets some WhatsApp Business app numbers keep the app too; Meta’s window offers it when it can.)
			</li>
			<li>
				<b>A Facebook account</b> that is an admin of your business portfolio, or can create one.
			</li>
			<li>
				<b>A display name</b> close to your business’s name. Meta checks it; until it’s approved the number can only send a few messages.
			</li>
			<li>
				<b>The 24-hour window.</b> The bot answers people who wrote to you, within 24 hours of their last message — that’s all it ever needs. Starting a chat yourself needs an approved template, which the
				bot doesn’t send.
			</li>
			<li>
				<b>Meta bills your WhatsApp Business account, not Mint.</b> Replies inside the 24-hour window are free;{' '}
				<Ext href={PRICING}>Meta’s pricing</Ext> covers the rest. Add a payment method in WhatsApp Manager if Meta asks.
			</li>
			<li>
				<b>Business verification</b> (in Meta’s Security Center) raises how many people you can message a day. The bot works without it.
			</li>
		</Box>
	</Panel>
);

const WhatsAppTab: FC<{ whatsapp: ChatbotWhatsApp | null; chatbotLive: boolean }> = ({ whatsapp: w, chatbotLive }) => {
	const [save, { isLoading: saving }] = useSaveChatbotWhatsAppMutation();
	const [renew, { isLoading: renewing }] = useNewWaVerifyTokenMutation();

	const [appId, setAppId] = useState('');
	const [appSecret, setAppSecret] = useState('');
	const [token, setToken] = useState('');
	const [phoneNumberId, setPhoneNumberId] = useState('');
	const [wabaId, setWabaId] = useState('');
	useEffect(() => {
		if (!w) return;
		setAppId(w.appId);
		setPhoneNumberId(w.phoneNumberId);
		setWabaId(w.wabaId);
	}, [w?.appId, w?.phoneNumberId, w?.wabaId]); // eslint-disable-line react-hooks/exhaustive-deps

	const [ownApp, setOwnApp] = useState<boolean | null>(null);
	const ownAppOpen = ownApp ?? !!(w && (w.appId || w.hasToken));

	if (!w)
		return (
			<Flex
				direction='column'
				gap={5}>
				<BeforeYouStart />
				<Panel>
					<Text fontSize='13px'>WhatsApp isn’t available on this server yet — Mint is still rolling it out.</Text>
				</Panel>
			</Flex>
		);

	const changed = appId.trim() !== w.appId || !!appSecret.trim() || !!token.trim() || phoneNumberId.trim() !== w.phoneNumberId || wabaId.trim() !== w.wabaId;
	const keysDone = !!w.appId && w.hasAppSecret && w.hasToken && !!w.phoneNumberId;
	const state = stateOf(w);

	const onSave = async () => {
		try {
			const r = await save({
				appId: appId.trim(),
				...(appSecret.trim() && { appSecret: appSecret.trim() }),
				...(token.trim() && { token: token.trim() }),
				...(phoneNumberId.trim() !== w.phoneNumberId && { phoneNumberId: phoneNumberId.trim() }),
				...(wabaId.trim() !== w.wabaId && { wabaId: wabaId.trim() }),
			}).unwrap();
			setAppSecret('');
			setToken('');
			if (r.subscribed && !r.subscribed.ok)
				toaster.create({
					type: 'warning',
					title: `Saved, and connected to ${r.whatsapp.number || 'the number'} — but Meta didn’t send its messages here yet`,
					description: `${r.subscribed.error} Check step 4: the webhook and its messages field.`,
				});
			else toaster.create({ type: 'success', title: r.whatsapp.number ? `Connected to ${r.whatsapp.number}` : 'Saved' });
		} catch (e: any) {
			toaster.create({ type: 'error', title: e?.data?.message || 'Not saved — try again.' });
		}
	};

	const setOn = async (on: boolean) => {
		try {
			await save({ on }).unwrap();
		} catch (e: any) {
			toaster.create({ type: 'error', title: e?.data?.message || 'Not saved — try again.' });
		}
	};

	const onRenew = async () => {
		try {
			await renew().unwrap();
			toaster.create({ type: 'success', title: 'New verify token', description: 'Paste it into the Meta app’s WhatsApp webhook and verify again.' });
		} catch (e: any) {
			toaster.create({ type: 'error', title: e?.data?.message || 'Not changed — try again.' });
		}
	};

	return (
		<Flex
			direction='column'
			gap={5}>
			<BeforeYouStart />
			<ConnectWhatsApp />
			<Panel>
				<Toggle
					title='Use my own WhatsApp app'
					hint='For teams that already have a Meta app with WhatsApp, or want their own app. Use one way per number, not both.'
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
						title='Connect WhatsApp with your own app'
						actions={<GuideLink section='social-bot-whatsapp-own' />}>
						<Box px={1}>
							<Step
								n={1}
								title='Make a Meta app with WhatsApp'
								done={!!w.appId}
								guide='social-bot-whatsapp-app'>
								<ol>
									<li>
										Open <Ext href={META_APPS}>Meta for Developers → My Apps</Ext> and choose <b>Create app</b>.
									</li>
									<li>
										For the use case pick <b>Connect with customers through WhatsApp</b>, connect it to your business portfolio, name it and create it.
									</li>
									<li>
										<b>App settings → Basic</b> shows the <b>App ID</b> and the <b>App secret</b> (press Show). You paste both in step 5.
									</li>
								</ol>
							</Step>
							<Step
								n={2}
								title='Add your phone number'
								done={!!w.phoneNumberId}
								guide='social-bot-whatsapp-number'>
								<ol>
									<li>
										In the app open <b>WhatsApp → API Setup</b>. Meta gives a free test number to try with; for real customers press <b>Add phone number</b>, enter your business’s display name
										and number, and type the code Meta sends.
									</li>
									<li>
										Under the number, copy the <b>Phone number ID</b> and the <b>WhatsApp Business account ID</b> — both are digits, not the phone number itself. You paste them in step 5.
									</li>
									<li>
										Register the number for the Cloud API: in WhatsApp Manager, the number’s <b>two-step verification</b> needs a 6-digit PIN set.
									</li>
								</ol>
							</Step>
							<Step
								n={3}
								title='Make a token that doesn’t expire'
								done={w.hasToken}
								guide='social-bot-whatsapp-token'>
								<ol>
									<li>
										The token on API Setup lasts 24 hours — don’t use it. Open <Ext href={BUSINESS_SETTINGS}>Business settings → Users → System users</Ext> and <b>Add</b> one with the{' '}
										<b>Admin</b> role.
									</li>
									<li>
										<b>Assign assets</b>: your app (full control) and your WhatsApp account (full control).
									</li>
									<li>
										<b>Generate new token</b> for your app, set it to <b>Never</b> expire, tick <Code>whatsapp_business_messaging</Code> and <Code>whatsapp_business_management</Code>, and copy it.
									</li>
								</ol>
							</Step>
							<Step
								n={4}
								title='Point the webhook at Mint'
								done={!!w.lastEventAt}
								guide='social-bot-whatsapp-webhook'>
								<ol>
									<li>
										In the app open <b>WhatsApp → Configuration</b>. Under <b>Webhook</b> press <b>Edit</b>, paste the <b>Callback URL</b> and <b>Verify token</b> below, and press{' '}
										<b>Verify and save</b>.
									</li>
									<li>
										Under <b>Webhook fields</b>, <b>Subscribe</b> to <Code>messages</Code>.
									</li>
									<li>Mint subscribes your app to the WhatsApp account when you save step 5 with its ID, so its messages reach the webhook.</li>
								</ol>
								<Paste
									title='Callback URL'
									value={w.webhookUrl}
								/>
								<Paste
									title='Verify token'
									value={w.verifyToken}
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
									Each call Meta makes here is signed with your App secret, so only your app can use this address.
								</Text>
							</Step>
							<Step
								n={5}
								title='Give Mint the keys'
								done={keysDone}
								guide='social-bot-whatsapp-keys'>
								<Text mb={3}>Mint checks them with Meta when you save. The secret and the token are kept sealed and never shown again — only their last 4 characters.</Text>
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
											placeholder={w.hasAppSecret ? `Saved — ends in ${w.appSecretLast4}. Paste a new one to change it.` : 'From App settings → Basic'}
											onChange={e => setAppSecret(e.target.value)}
										/>
									</Field.Root>
									<Field.Root>
										<Field.Label {...label}>Phone number ID</Field.Label>
										<Input
											size='sm'
											inputMode='numeric'
											value={phoneNumberId}
											placeholder='From WhatsApp → API Setup'
											onChange={e => setPhoneNumberId(e.target.value.replace(/\D/g, ''))}
										/>
									</Field.Root>
									<Field.Root>
										<Field.Label {...label}>WhatsApp Business account ID</Field.Label>
										<Input
											size='sm'
											inputMode='numeric'
											value={wabaId}
											placeholder='From WhatsApp → API Setup'
											onChange={e => setWabaId(e.target.value.replace(/\D/g, ''))}
										/>
									</Field.Root>
									<Field.Root>
										<Field.Label {...label}>Access token</Field.Label>
										<Textarea
											size='sm'
											rows={3}
											fontFamily='mono'
											fontSize='12px'
											autoComplete='off'
											value={token}
											placeholder={w.hasToken ? `Saved — ends in ${w.tokenLast4}. Paste a new one to change it.` : 'The system user’s token from step 3'}
											onChange={e => setToken(e.target.value)}
										/>
									</Field.Root>
									<Flex>
										<Button
											size='sm'
											loading={saving}
											disabled={!changed || !appId.trim()}
											onClick={onSave}>
											Save and connect
										</Button>
									</Flex>
								</Flex>
							</Step>
							<Step
								n={6}
								title='Test it, then go live'
								done={!!w.lastEventAt}
								guide='social-bot-whatsapp-live'>
								<ol>
									<li>
										Send the number a WhatsApp message from your own phone. The bot answers in a few seconds, and the chat shows up under <b>Chat conversations</b> with the person’s number.
									</li>
									<li>
										With Meta’s test number, add your phone under <b>To</b> on API Setup first — the test number only talks to numbers listed there.
									</li>
									<li>
										To answer everyone, the app needs <Code>whatsapp_business_messaging</Code> approved in <b>App Review</b> and the app switched to <b>Live</b>.
									</li>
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
								<StatusDot
									tone={state.tone}
									label={state.text}
								/>
								{w.number && (
									<Text {...help}>
										Number: <b>{w.number}</b>
										{w.name && ` · ${w.name}`}
									</Text>
								)}
								<Text {...help}>{w.lastEventAt ? `Meta last called ${when(w.lastEventAt)}.` : 'Meta hasn’t sent a message here yet.'}</Text>
								{w.lastError && (
									<Box
										bg='red.subtle'
										color='red.fg'
										borderRadius='8px'
										px={3}
										py={2}
										fontSize='12px'>
										{w.lastError}
										{w.lastErrorAt && (
											<Text
												opacity={0.8}
												mt={1}>
												{when(w.lastErrorAt)}
											</Text>
										)}
									</Box>
								)}
								{!chatbotLive && (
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
							<Toggle
								title='WhatsApp'
								hint='Messages to this number.'
								checked={w.on}
								disabled={saving || !keysDone}
								onChange={setOn}
							/>
						</Panel>
					</Flex>
				</Grid>
			)}
		</Flex>
	);
};

export default WhatsAppTab;
