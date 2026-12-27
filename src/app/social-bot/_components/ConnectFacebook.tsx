'use client';

import { FC, useEffect, useState } from 'react';
import { Badge, Box, Button, Checkbox, Flex, Skeleton, Switch, Text } from '@chakra-ui/react';
import { Facebook, Instagram, Plug, RefreshCw, Unplug } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogFooter, DialogHeader, DiscardButton } from '@/components/library';
import { EmptyState, Panel, StatusDot } from '@/components/library/cl';
import { styles } from '@/components/library/config';
import GuideLink from '@/components/library/tenant/GuideLink';
import { toaster } from '@/components/ui/toaster';
import {
	useConnectSocialPagesMutation,
	useDisconnectSocialPageMutation,
	useGetSocialPageChatsQuery,
	useGetSocialConnectUrlMutation,
	useGetSocialPagesQuery,
	useGetSocialPendingQuery,
	useUpdateSocialPageMutation,
	type SocialPage,
} from '@/components/library/store/services/tenantApi';
import DisconnectDialog from './DisconnectDialog';

/**
 * Connect Facebook (backend docs/social-connect MB-06): the project's Pages through Mint's own Meta app, Mint Social.
 *
 * Connect Facebook → facebook.com (Facebook Login for Business) → the backend's callback → back here with
 * ?meta=<pending id> (the Pages to pick, for 15 minutes) or ?meta_error=<why>. The picked Pages are subscribed to
 * Mint's app and answered by the same bot. A Page whose token stopped working shows a Reconnect banner.
 */

const help: any = { fontSize: '12px', color: 'fg.muted' };
const when = (d?: string | null) => (d ? new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');

const Picture: FC<{ src?: string; name: string }> = ({ src, name }) =>
	src ? (
		<Box
			as='img'
			{...({ src, alt: '' } as any)}
			w='36px'
			h='36px'
			borderRadius='full'
			objectFit='cover'
			flexShrink={0}
			bg='bg.muted'
		/>
	) : (
		<Flex
			w='36px'
			h='36px'
			borderRadius='full'
			bg='bg.muted'
			align='center'
			justify='center'
			fontSize='14px'
			fontWeight='600'
			flexShrink={0}>
			{name.slice(0, 1).toUpperCase() || '?'}
		</Flex>
	);

const stateOf = (p: SocialPage) => {
	if (p.status === 'token_invalid') return { tone: 'failed', text: 'Reconnect needed' } as const;
	if (p.lastError && (!p.lastEventAt || (p.lastErrorAt && p.lastErrorAt >= p.lastEventAt))) return { tone: 'failed', text: 'Needs attention' } as const;
	if (p.lastEventAt) return { tone: 'running', text: 'Answering' } as const;
	return { tone: 'pending', text: 'Waiting for the first message' } as const;
};

/** The ?meta / ?meta_error the backend's callback sends back, read once and taken off the address. */
const useReturn = () => {
	const [pending, setPending] = useState('');
	const [error, setError] = useState('');
	useEffect(() => {
		const q = new URLSearchParams(window.location.search);
		const p = q.get('meta') || '';
		const e = q.get('meta_error') || '';
		if (!p && !e) return;
		setPending(p);
		setError(e);
		q.delete('meta');
		q.delete('meta_error');
		const rest = q.toString();
		window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}`);
	}, []);
	return { pending, setPending, error, setError };
};

/* ------------------------------------------------------------ pick the Pages */

const PickPages: FC<{ id: string; onClose: () => void }> = ({ id, onClose }) => {
	const { data, isLoading, isError, error } = useGetSocialPendingQuery(id, { skip: !id });
	const [connect, { isLoading: connecting }] = useConnectSocialPagesMutation();
	const [picked, setPicked] = useState<string[]>([]);
	useEffect(() => {
		// Ticked to start with: the Pages not connected anywhere yet
		if (data) setPicked(data.pages.filter(p => !p.connected).map(p => p.id));
	}, [data]);

	const pages = data?.pages || [];
	const moving = pages.filter(p => p.connected === 'elsewhere' && picked.includes(p.id));
	const toggle = (pageId: string) => setPicked(list => (list.includes(pageId) ? list.filter(x => x !== pageId) : [...list, pageId]));

	const submit = async () => {
		try {
			const r = await connect({ pending: id, pages: picked, move: moving.length > 0 }).unwrap();
			if (r.connected.length)
				toaster.create({
					type: 'success',
					title: `Connected ${r.connected.map(c => c.pageName || c.pageId).join(', ')}`,
					description: 'Send the Page a message to see the bot answer.',
				});
			for (const f of r.failed) toaster.create({ type: 'error', title: `${f.name || f.pageId} wasn’t connected`, description: f.error });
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
					{(error as any)?.data?.message || 'The Pages couldn’t be loaded.'}
				</Text>
			);
		if (!pages.length)
			return (
				<Text fontSize='13px'>
					Facebook didn’t share any Pages. Press <b>Connect Facebook</b> again and, when Facebook asks, choose <b>Edit access</b> (or <b>Opt in to current Pages</b>) and tick the Pages the bot should answer on.
				</Text>
			);
		return (
			<Flex
				direction='column'
				gap={1}>
				{pages.map(p => (
					<Checkbox.Root
						key={p.id}
						checked={picked.includes(p.id)}
						disabled={p.connected === 'here'}
						onCheckedChange={() => toggle(p.id)}
						alignItems='center'
						gap={3}
						px={2}
						py={2}
						borderRadius='8px'
						_hover={{ bg: 'bg.muted' }}>
						<Checkbox.HiddenInput />
						<Checkbox.Control />
						<Picture
							src={p.picture}
							name={p.name}
						/>
						<Box
							flex={1}
							minW={0}>
							<Checkbox.Label
								fontSize='13px'
								fontWeight='600'>
								{p.name || p.id}
							</Checkbox.Label>
							<Text {...help}>
								{p.igUsername ? `Instagram @${p.igUsername}` : 'No Instagram account linked'}
								{p.connected === 'here' && ' · already connected here'}
								{p.connected === 'elsewhere' && ` · connected to ${p.elsewhere || 'another project'} — connecting moves it here`}
							</Text>
						</Box>
					</Checkbox.Root>
				))}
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
				icon={<Facebook size={17} strokeWidth={1.75} />}
				description='The bot answers Messenger messages on each Page you pick, and Instagram messages on its linked Instagram account.'>
				Pick your Pages
			</DialogHeader>
			<DialogCloseButton />
			<DialogBody>{body()}</DialogBody>
			<DialogFooter>
				<DiscardButton onClick={onClose}>Cancel</DiscardButton>
				<Button
					{...(styles.MODAL_BUTTON as any)}
					disabled={!picked.filter(x => pages.find(p => p.id === x && p.connected !== 'here')).length}
					loading={connecting}
					onClick={submit}>
					{moving.length ? 'Connect and move' : 'Connect'}
				</Button>
			</DialogFooter>
		</Dialog>
	);
};

/* ------------------------------------------------------------ one connected Page */

const PageRow: FC<{ page: SocialPage }> = ({ page }) => {
	const [update, { isLoading: saving }] = useUpdateSocialPageMutation();
	const [disconnect, { isLoading: removing }] = useDisconnectSocialPageMutation();
	const [confirm, setConfirm] = useState(false);
	const { data: chats, isFetching: counting, isError: countFailed } = useGetSocialPageChatsQuery(page.pageId, { skip: !confirm, refetchOnMountOrArgChange: true });
	const state = stateOf(page);

	const set = async (patch: { messenger?: boolean; instagram?: boolean }) => {
		try {
			await update({ pageId: page.pageId, ...patch }).unwrap();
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
				gap={3}
				align='flex-start'>
				<Picture
					src={page.pagePicture}
					name={page.pageName}
				/>
				<Box
					flex={1}
					minW={0}>
					<Flex
						justify='space-between'
						gap={3}
						wrap='wrap'>
						<Box>
							<Text
								fontSize='14px'
								fontWeight='600'>
								{page.pageName || page.pageId}
							</Text>
							<Text {...help}>{page.igUsername ? `Instagram @${page.igUsername}` : 'No Instagram account linked to this Page'}</Text>
						</Box>
						<StatusDot
							tone={state.tone}
							label={state.text}
						/>
					</Flex>
					<Text
						{...help}
						mt={1.5}>
						{page.lastEventAt ? `Last message ${when(page.lastEventAt)}.` : 'No message yet — send the Page one to test the bot.'}
					</Text>
					{page.lastError && (
						<Box
							mt={2}
							bg='red.subtle'
							color='red.fg'
							borderRadius='8px'
							px={3}
							py={2}
							fontSize='12px'>
							{page.lastError}
							{page.lastErrorAt && <Text opacity={0.8}>{when(page.lastErrorAt)}</Text>}
						</Box>
					)}
					<Flex
						mt={3}
						gap={5}
						align='center'
						wrap='wrap'>
						<Switch.Root
							size='sm'
							checked={page.messenger}
							disabled={saving}
							onCheckedChange={d => set({ messenger: !!d.checked })}>
							<Switch.HiddenInput />
							<Switch.Control />
							<Switch.Label fontSize='12.5px'>
								<Facebook size={13} /> Messenger
							</Switch.Label>
						</Switch.Root>
						<Switch.Root
							size='sm'
							checked={page.instagram && !!page.igId}
							disabled={saving || !page.igId}
							onCheckedChange={d => set({ instagram: !!d.checked })}>
							<Switch.HiddenInput />
							<Switch.Control />
							<Switch.Label fontSize='12.5px'>
								<Instagram size={13} /> Instagram
							</Switch.Label>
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
				</Box>
			</Flex>
			<DisconnectDialog
				open={confirm}
				onClose={() => setConfirm(false)}
				onConfirm={async deleteChats => {
					try {
						const out = await disconnect({ pageId: page.pageId, deleteChats }).unwrap();
						setConfirm(false);
						if (deleteChats) toaster.create({ type: 'success', title: `Disconnected, and ${out.deletedChats === 1 ? '1 chat' : `${out.deletedChats || 0} chats`} deleted` });
					} catch (e: any) {
						toaster.create({ type: 'error', title: e?.data?.message || 'Not disconnected — try again.' });
					}
				}}
				title={`Disconnect ${page.pageName || 'this Page'}?`}
				description='The bot stops answering its Messenger and Instagram messages. You can connect it again any time.'
				what='this Page'
				app='Facebook or Instagram'
				chats={countFailed ? undefined : chats}
				counting={counting}
				loading={removing}
			/>
		</Box>
	);
};

/* ------------------------------------------------------------ the panel */

const ConnectFacebook: FC = () => {
	const { data, isLoading } = useGetSocialPagesQuery();
	const [getUrl, { isLoading: opening }] = useGetSocialConnectUrlMutation();
	const back = useReturn();

	useEffect(() => {
		if (back.error) toaster.create({ type: 'error', title: 'Facebook wasn’t connected', description: back.error });
	}, [back.error]);

	const open = async () => {
		try {
			const r = await getUrl().unwrap();
			window.location.assign(r.url);
		} catch (e: any) {
			toaster.create({ type: 'error', title: e?.data?.message || 'Facebook can’t be opened right now — try again.' });
		}
	};

	const pages = data?.pages || [];
	const broken = pages.filter(p => p.status === 'token_invalid');

	const connectButton = (label: string) => (
		<Button
			size='sm'
			loading={opening}
			disabled={!data?.ready}
			onClick={open}>
			<Facebook size={14} />
			{label}
		</Button>
	);

	return (
		<Panel
			title='Connect Facebook'
			subtitle='Sign in with Facebook, pick your Page, and the bot answers its Messenger and Instagram messages.'
			actions={<GuideLink section='social-bot-connect' />}>
			{isLoading ? (
				<Skeleton h='120px' />
			) : !data?.ready ? (
				<EmptyState
					title='Connect Facebook isn’t available yet'
					description='Mint is still setting up its Facebook app. Until then, use your own Meta app below.'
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
							<Text>
								Facebook stopped accepting {broken.map(b => b.pageName || b.pageId).join(', ')}. Connect Facebook again with an account that manages {broken.length > 1 ? 'those Pages' : 'that Page'}.
							</Text>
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
					{pages.length ? (
						<>
							<Box>
								{pages.map(p => (
									<PageRow
										key={p.pageId}
										page={p}
									/>
								))}
							</Box>
							<Flex
								gap={3}
								align='center'
								wrap='wrap'>
								{connectButton('Add or change Pages')}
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
							<Text fontSize='13px'>
								You need to be an admin of the Facebook Page. For Instagram, the account must be a professional account linked to the Page, with <b>Allow access to messages</b> on (Instagram →
								Settings → Messages and story replies → Message controls → Connected tools).
							</Text>
							{connectButton('Connect Facebook')}
						</Flex>
					)}
				</Flex>
			)}
			{back.pending && (
				<PickPages
					id={back.pending}
					onClose={() => back.setPending('')}
				/>
			)}
		</Panel>
	);
};

export default ConnectFacebook;
