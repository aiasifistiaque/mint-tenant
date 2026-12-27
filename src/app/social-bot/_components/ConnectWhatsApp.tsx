'use client';

import { FC, useEffect, useRef, useState } from 'react';
import { Badge, Box, Button, Field, Flex, Input, RadioGroup, Skeleton, Switch, Text } from '@chakra-ui/react';
import { MessageCircle, Plug, RefreshCw, Unplug } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogFooter, DialogHeader, DiscardButton } from '@/components/library';
import { EmptyState, Panel, StatusDot } from '@/components/library/cl';
import { styles } from '@/components/library/config';
import GuideLink from '@/components/library/tenant/GuideLink';
import { toaster } from '@/components/ui/toaster';
import {
	useConnectWaNumberMutation,
	useDisconnectWaNumberMutation,
	useGetWaNumberChatsQuery,
	useGetWaConnectQuery,
	useGetWaNumbersQuery,
	useGetWaPendingQuery,
	useUpdateWaNumberMutation,
	useWaSignupMutation,
	type WaNumber,
} from '@/components/library/store/services/tenantApi';
import DisconnectDialog from './DisconnectDialog';
import { help, when } from './parts';

/**
 * Connect WhatsApp (backend docs/social-connect/WHATSAPP.md WA-05): a WhatsApp number through Mint's own Meta app,
 * by Meta's Embedded Signup.
 *
 * Connect WhatsApp → Facebook's JS SDK opens Meta's sign-up popup (FB.login with the WhatsApp configuration) → the
 * person picks or makes a WhatsApp Business account and a number → the popup posts WA_EMBEDDED_SIGNUP (the account
 * and number ids) and FB.login gives a code → POST signup → pick the number and type its 6-digit PIN → connected.
 * The SDK is loaded only when the button is pressed.
 */

declare global {
	interface Window {
		FB?: any;
		fbAsyncInit?: () => void;
	}
}

/** Facebook's JS SDK, loaded once, on demand. */
let sdk: Promise<any> | null = null;
const loadSdk = (appId: string, version: string) => {
	if (sdk) return sdk;
	sdk = new Promise((resolve, reject) => {
		if (window.FB) {
			window.FB.init({ appId, autoLogAppEvents: true, xfbml: false, version });
			return resolve(window.FB);
		}
		window.fbAsyncInit = () => {
			window.FB.init({ appId, autoLogAppEvents: true, xfbml: false, version });
			resolve(window.FB);
		};
		const s = document.createElement('script');
		s.src = 'https://connect.facebook.net/en_US/sdk.js';
		s.async = true;
		s.defer = true;
		s.crossOrigin = 'anonymous';
		s.onerror = () => {
			sdk = null;
			reject(new Error('Facebook’s sign-in script didn’t load. A blocker in the browser may be stopping it.'));
		};
		document.body.appendChild(s);
	});
	return sdk;
};

const stateOf = (n: WaNumber) => {
	if (n.status === 'token_invalid') return { tone: 'failed', text: 'Reconnect needed' } as const;
	if (!n.on) return { tone: 'idle', text: 'Off' } as const;
	if (n.lastError && (!n.lastEventAt || (n.lastErrorAt && n.lastErrorAt >= n.lastEventAt))) return { tone: 'failed', text: 'Needs attention' } as const;
	if (n.lastEventAt) return { tone: 'running', text: 'Answering' } as const;
	return { tone: 'pending', text: 'Waiting for the first message' } as const;
};

/* ------------------------------------------------------------ pick the number */

const PickNumber: FC<{ id: string; onClose: () => void }> = ({ id, onClose }) => {
	const { data, isLoading, isError, error } = useGetWaPendingQuery(id, { skip: !id });
	const [connect, { isLoading: connecting }] = useConnectWaNumberMutation();
	const [picked, setPicked] = useState('');
	const [pin, setPin] = useState('');
	const numbers = data?.numbers || [];
	useEffect(() => {
		const first = numbers.find(n => n.connected !== 'here');
		if (first && !picked) setPicked(first.id);
	}, [data]); // eslint-disable-line react-hooks/exhaustive-deps

	const chosen = numbers.find(n => n.id === picked);
	const moving = chosen?.connected === 'elsewhere';

	const submit = async () => {
		try {
			const r = await connect({ pending: id, phoneNumberId: picked, pin, move: moving }).unwrap();
			toaster.create({ type: 'success', title: `Connected ${r.connected.number || r.connected.name || 'the number'}`, description: 'Send it a WhatsApp message to see the bot answer.' });
			onClose();
		} catch (e: any) {
			toaster.create({ type: 'error', title: e?.data?.message || 'Not connected — try again.' });
		}
	};

	const body = () => {
		if (isLoading) return <Skeleton h='160px' />;
		if (isError)
			return (
				<Text
					fontSize='13px'
					color='red.fg'>
					{(error as any)?.data?.message || 'The numbers couldn’t be loaded.'}
				</Text>
			);
		if (!numbers.length)
			return (
				<Text fontSize='13px'>
					Meta didn’t share a number. Press <b>Connect WhatsApp</b> again and add or pick a phone number in Meta’s window.
				</Text>
			);
		return (
			<Flex
				direction='column'
				gap={4}>
				<RadioGroup.Root
					value={picked}
					onValueChange={d => setPicked(d.value || '')}>
					<Flex
						direction='column'
						gap={1}>
						{numbers.map(n => (
							<RadioGroup.Item
								key={n.id}
								value={n.id}
								disabled={n.connected === 'here'}
								alignItems='flex-start'
								gap={3}
								px={2}
								py={2}
								borderRadius='8px'
								_hover={{ bg: 'bg.muted' }}>
								<RadioGroup.ItemHiddenInput />
								<RadioGroup.ItemIndicator mt={0.5} />
								<Box>
									<RadioGroup.ItemText
										fontSize='13px'
										fontWeight='600'>
										{n.number || n.id}
										{n.name && ` · ${n.name}`}
									</RadioGroup.ItemText>
									<Text {...help}>
										{n.wabaName ? `WhatsApp Business account: ${n.wabaName}` : `WhatsApp Business account ${n.wabaId}`}
										{!n.verified && ' · number not verified yet'}
										{n.connected === 'here' && ' · already connected here'}
										{n.connected === 'elsewhere' && ` · connected to ${n.elsewhere || 'another project'} — connecting moves it here`}
									</Text>
								</Box>
							</RadioGroup.Item>
						))}
					</Flex>
				</RadioGroup.Root>
				<Field.Root>
					<Field.Label
						fontSize='13px'
						fontWeight='600'>
						Two-step verification PIN
					</Field.Label>
					<Input
						size='sm'
						maxW='160px'
						inputMode='numeric'
						autoComplete='off'
						value={pin}
						placeholder='6 digits'
						onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
					/>
					<Field.HelperText {...help}>
						Meta needs a 6-digit PIN to put the number on the Cloud API. If the number already has one, type that PIN; if it’s new, the PIN you type here becomes its PIN — keep it somewhere safe.
					</Field.HelperText>
				</Field.Root>
			</Flex>
		);
	};

	return (
		<Dialog
			isOpen={!!id}
			onClose={onClose}
			size='md'
			forceModal>
			<DialogHeader
				divider
				icon={<MessageCircle size={17} strokeWidth={1.75} />}
				description='The bot answers WhatsApp messages sent to the number you pick.'>
				Pick your number
			</DialogHeader>
			<DialogCloseButton />
			<DialogBody>{body()}</DialogBody>
			<DialogFooter>
				<DiscardButton onClick={onClose}>Cancel</DiscardButton>
				<Button
					{...(styles.MODAL_BUTTON as any)}
					disabled={!chosen || chosen.connected === 'here' || pin.length !== 6}
					loading={connecting}
					onClick={submit}>
					{moving ? 'Connect and move' : 'Connect'}
				</Button>
			</DialogFooter>
		</Dialog>
	);
};

/* ------------------------------------------------------------ one connected number */

const NumberRow: FC<{ n: WaNumber }> = ({ n }) => {
	const [update, { isLoading: saving }] = useUpdateWaNumberMutation();
	const [disconnect, { isLoading: removing }] = useDisconnectWaNumberMutation();
	const [confirm, setConfirm] = useState(false);
	const { data: chats, isFetching: counting, isError: countFailed } = useGetWaNumberChatsQuery(n.phoneNumberId, { skip: !confirm, refetchOnMountOrArgChange: true });
	const state = stateOf(n);

	const setOn = async (on: boolean) => {
		try {
			await update({ id: n.phoneNumberId, on }).unwrap();
		} catch (e: any) {
			toaster.create({ type: 'error', title: e?.data?.message || 'Not saved — try again.' });
		}
	};

	return (
		<Box
			py={4}
			borderTopWidth='1px'
			borderColor='border'
			_first={{ borderTopWidth: 0 }}>
			<Flex
				justify='space-between'
				gap={3}
				wrap='wrap'>
				<Box>
					<Text
						fontSize='14px'
						fontWeight='600'>
						{n.number || n.phoneNumberId}
					</Text>
					<Text {...help}>
						{n.name || 'No display name yet'}
						{n.quality && ` · quality ${n.quality.toLowerCase()}`}
					</Text>
				</Box>
				<StatusDot
					tone={state.tone}
					label={state.text}
				/>
			</Flex>
			<Text
				{...help}
				mt={1.5}>
				{n.lastEventAt ? `Last message ${when(n.lastEventAt)}.` : 'No message yet — send the number a WhatsApp message to test the bot.'}
			</Text>
			{n.lastError && (
				<Box
					mt={2}
					bg='red.subtle'
					color='red.fg'
					borderRadius='8px'
					px={3}
					py={2}
					fontSize='12px'>
					{n.lastError}
					{n.lastErrorAt && <Text opacity={0.8}>{when(n.lastErrorAt)}</Text>}
				</Box>
			)}
			<Flex
				mt={3}
				gap={5}
				align='center'
				wrap='wrap'>
				<Switch.Root
					size='sm'
					checked={n.on}
					disabled={saving}
					onCheckedChange={d => setOn(!!d.checked)}>
					<Switch.HiddenInput />
					<Switch.Control />
					<Switch.Label fontSize='12.5px'>Bot answers this number</Switch.Label>
				</Switch.Root>
				<Button
					size='xs'
					variant='ghost'
					color='fg.muted'
					ml='auto'
					onClick={() => setConfirm(true)}>
					<Unplug size={13} />
					Disconnect
				</Button>
			</Flex>
			<DisconnectDialog
				open={confirm}
				onClose={() => setConfirm(false)}
				onConfirm={async deleteChats => {
					try {
						const out = await disconnect({ id: n.phoneNumberId, deleteChats }).unwrap();
						setConfirm(false);
						if (deleteChats) toaster.create({ type: 'success', title: `Disconnected, and ${out.deletedChats === 1 ? '1 chat' : `${out.deletedChats || 0} chats`} deleted` });
					} catch (e: any) {
						toaster.create({ type: 'error', title: e?.data?.message || 'Not disconnected — try again.' });
					}
				}}
				title={`Disconnect ${n.number || 'this number'}?`}
				description='The bot stops answering its WhatsApp messages. The number stays yours in Meta, and you can connect it again any time.'
				what='this number'
				app='WhatsApp'
				chats={countFailed ? undefined : chats}
				counting={counting}
				loading={removing}
			/>
		</Box>
	);
};

/* ------------------------------------------------------------ the panel */

const ConnectWhatsApp: FC = () => {
	const { data, isLoading } = useGetWaNumbersQuery();
	const { data: info } = useGetWaConnectQuery();
	const [signup, { isLoading: finishing }] = useWaSignupMutation();
	const [opening, setOpening] = useState(false);
	const [pending, setPending] = useState('');
	// What the popup said (the account and number it picked), to send with the code
	const session = useRef<{ wabaId?: string; phoneNumberId?: string }>({});

	useEffect(() => {
		const onMessage = (e: MessageEvent) => {
			try {
				if (!/(^|\.)facebook\.com$/.test(new URL(e.origin).hostname)) return;
				const d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
				if (d?.type !== 'WA_EMBEDDED_SIGNUP') return;
				if (String(d.event || '').startsWith('FINISH')) session.current = { wabaId: d.data?.waba_id ? String(d.data.waba_id) : undefined, phoneNumberId: d.data?.phone_number_id ? String(d.data.phone_number_id) : undefined };
				if (d.event === 'CANCEL' && d.data?.error_message) toaster.create({ type: 'error', title: 'WhatsApp sign-up stopped', description: String(d.data.error_message) });
			} catch {
				/* not the sign-up's message */
			}
		};
		window.addEventListener('message', onMessage);
		return () => window.removeEventListener('message', onMessage);
	}, []);

	const finish = async (code: string) => {
		try {
			const r = await signup({ code, ...session.current }).unwrap();
			setPending(r.id);
		} catch (e: any) {
			toaster.create({ type: 'error', title: e?.data?.message || 'WhatsApp wasn’t connected — try again.' });
		}
	};

	const open = async () => {
		if (!info?.ready) return;
		setOpening(true);
		session.current = {};
		try {
			const FB = await loadSdk(info.appId, info.graphVersion);
			// FB.login's callback must not be async
			FB.login(
				(response: any) => {
					setOpening(false);
					const code = response?.authResponse?.code;
					if (code) finish(code);
				},
				{
					config_id: info.configId,
					response_type: 'code',
					override_default_response_type: true,
					extras: { setup: {}, featureType: '', sessionInfoVersion: '3' },
				}
			);
		} catch (e: any) {
			setOpening(false);
			toaster.create({ type: 'error', title: e?.message || 'Meta’s sign-up can’t be opened right now — try again.' });
		}
	};

	const numbers = data?.numbers || [];
	const broken = numbers.filter(n => n.status === 'token_invalid');

	const connectButton = (label: string) => (
		<Button
			size='sm'
			loading={opening || finishing}
			disabled={!data?.ready || !info?.ready}
			onClick={open}>
			<MessageCircle size={14} />
			{label}
		</Button>
	);

	return (
		<Panel
			title='Connect WhatsApp'
			subtitle='Sign in with Facebook, pick or add your WhatsApp Business number, and the bot answers its WhatsApp messages.'
			actions={<GuideLink section='social-bot-whatsapp-connect' />}>
			{isLoading ? (
				<Skeleton h='120px' />
			) : !data?.ready ? (
				<EmptyState
					title='Connect WhatsApp isn’t available yet'
					description='Mint is still setting up WhatsApp on its Facebook app. Until then, use your own Meta app below.'
				/>
			) : (
				<Flex
					direction='column'
					gap={3}>
					{broken.length > 0 && (
						<Flex
							bg='red.subtle'
							color='red.fg'
							borderRadius='8px'
							px={3}
							py={2.5}
							gap={3}
							align='center'
							justify='space-between'
							wrap='wrap'
							fontSize='13px'>
							<Text>Meta stopped accepting {broken.map(b => b.number || b.phoneNumberId).join(', ')}. Connect WhatsApp again with an account that manages it.</Text>
							<Button
								size='xs'
								colorPalette='red'
								loading={opening}
								onClick={open}>
								<RefreshCw size={13} />
								Reconnect
							</Button>
						</Flex>
					)}
					{numbers.length ? (
						<>
							<Box>
								{numbers.map(n => (
									<NumberRow
										key={n.phoneNumberId}
										n={n}
									/>
								))}
							</Box>
							<Flex
								gap={3}
								align='center'
								wrap='wrap'>
								{connectButton('Add another number')}
								<Badge
									variant='subtle'
									colorPalette='gray'>
									<Plug size={11} /> Through Mint Social, Mint’s Facebook app
								</Badge>
							</Flex>
						</>
					) : (
						<Flex
							direction='column'
							align='flex-start'
							gap={3}
							py={2}>
							<Box
								as='ol'
								fontSize='13px'
								pl='18px'
								display='flex'
								flexDirection='column'
								gap={1}>
								<li>
									Press <b>Connect WhatsApp</b>. Meta opens a window — sign in with the Facebook account that manages your business.
								</li>
								<li>Pick your business portfolio, then pick or create a WhatsApp Business account and its display name.</li>
								<li>
									Add your phone number and type the code Meta sends to it by SMS or call. (Or pick a number that’s already on the account.)
								</li>
								<li>Back here, pick the number, type a 6-digit PIN, and press Connect.</li>
							</Box>
							{connectButton('Connect WhatsApp')}
						</Flex>
					)}
				</Flex>
			)}
			{pending && (
				<PickNumber
					id={pending}
					onClose={() => setPending('')}
				/>
			)}
		</Panel>
	);
};

export default ConnectWhatsApp;
