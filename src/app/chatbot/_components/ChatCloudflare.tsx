'use client';

import { FC, ReactNode, useEffect, useState } from 'react';
import { Box, Button, Flex, Grid, Input, Text } from '@chakra-ui/react';
import { PromptDialog } from '@/components/library';
import GuideLink from '@/components/library/tenant/GuideLink';
import {
	useCheckChatCloudflareMutation,
	useConnectChatCloudflareMutation,
	useGetChatCloudflareQuery,
	usePreviewChatCloudflareMutation,
	useRemoveChatCloudflareMutation,
	useUpdateChatCloudflareMutation,
	type ChatCloudflare as Installed,
	type ChatCloudflarePreview,
} from '@/components/library/store/services/tenantApi';
import { toaster } from '@/components/ui/toaster';

/**
 * Install → Website → Cloudflare (backend docs/chatbot CB-13): the owner makes a Cloudflare API token with the three
 * permissions ticked, pastes it, sees what it opens, and Mint installs its chat Worker in their account. The Worker's
 * code is never shown or served; the token is sealed on Mint's side and never comes back to the browser.
 */

const hint: any = { fontSize: '12.5px', color: 'fg.muted' };
const errorOf = (res: any, fallback: string) => res?.error?.data?.message || fallback;
const when = (d?: string | null) => (d ? new Date(d).toLocaleString() : '—');

/** One numbered step, with its guide section. */
const Step: FC<{ n: number; title: string; section?: string; lead?: ReactNode; children?: ReactNode }> = ({ n, title, section, lead, children }) => (
	<Box
		borderTopWidth='1px'
		pt={3}>
		<Flex
			align='center'
			justify='space-between'
			gap={3}
			mb={1}>
			<Text
				fontSize='12.5px'
				fontWeight='600'>
				{n}. {title}
			</Text>
			{section && <GuideLink section={section} />}
		</Flex>
		{lead && (
			<Text
				{...hint}
				mb={2}>
				{lead}
			</Text>
		)}
		{children}
	</Box>
);

/** Label → value rows, in order. */
const Facts: FC<{ rows: Record<string, ReactNode> }> = ({ rows }) => (
	<Grid
		templateColumns={{ base: '1fr', md: '150px minmax(0, 1fr)' }}
		gap={2}
		fontSize='12.5px'>
		{Object.entries(rows).map(([k, v]) => (
			<Box
				key={k}
				display='contents'>
				<Text color='fg.muted'>{k}</Text>
				<Box>{v}</Box>
			</Box>
		))}
	</Grid>
);

/** What Mint installed, with Update, Check, another token and Remove. */
const Manage: FC<{ cf: Installed; onAgain: () => void }> = ({ cf, onAgain }) => {
	const [update, updating] = useUpdateChatCloudflareMutation();
	const [check, checking] = useCheckChatCloudflareMutation();
	const [remove, removing] = useRemoveChatCloudflareMutation();
	const [confirming, setConfirming] = useState(false);
	const run = async (fn: () => Promise<any>, done: string, failed: string) => {
		const res: any = await fn();
		if (res?.error) return toaster.create({ type: 'error', title: errorOf(res, failed) });
		if (res.data?.note) return toaster.create({ type: 'info', title: 'Mint forgot its side.', description: res.data.note });
		toaster.create({ type: res.data?.check && !res.data.check.ok ? 'info' : 'success', title: res.data?.check?.message || done });
	};
	const last = cf.lastCheck;
	return (
		<Flex
			direction='column'
			gap={3}>
			<Facts
				rows={{
					'Cloudflare account': cf.account || '—',
					Site: cf.site || cf.zone,
					Worker: (
						<>
							{cf.script} · version {cf.version || '—'}
							{cf.updateAvailable && (
								<Text
									as='span'
									color='orange.fg'>
									{' '}
									— {cf.latest} is out
								</Text>
							)}
						</>
					),
					Routes: (
						<Text
							as='span'
							fontFamily='mono'
							fontSize='12px'>
							{cf.routes.join(', ')}
						</Text>
					),
					Token: cf.tokenEnds ? `ends in ${cf.tokenEnds}` : 'saved',
					Installed: when(cf.installedAt),
				}}
			/>
			<Text
				fontSize='12.5px'
				color={last ? (last.ok ? 'green.fg' : 'orange.fg') : 'fg.muted'}>
				{last ? `${last.ok ? '✓' : '!'} ${last.message}` : 'Press Check to see the site answering through the Worker.'}
			</Text>
			<Flex
				gap={2}
				align='center'
				wrap='wrap'>
				{cf.updateAvailable && (
					<Button
						size='xs'
						loading={updating.isLoading}
						loadingText='Updating'
						onClick={() => run(() => update(), `Worker updated to ${cf.latest}.`, 'Not updated — try again.')}>
						Update to {cf.latest}
					</Button>
				)}
				<Button
					size='xs'
					variant='outline'
					loading={checking.isLoading}
					loadingText='Checking'
					onClick={() => run(() => check(), 'Checked.', 'Couldn’t check — try again.')}>
					Check
				</Button>
				<Button
					size='xs'
					variant='ghost'
					onClick={onAgain}>
					Use another token or site
				</Button>
				<Button
					size='xs'
					variant='ghost'
					colorPalette='red'
					onClick={() => setConfirming(true)}>
					Remove from Cloudflare
				</Button>
				<GuideLink
					section='chatbot-cloudflare-manage'
					label='Updating and removing'
				/>
			</Flex>
			<PromptDialog
				open={confirming}
				onClose={() => setConfirming(false)}
				onConfirm={async () => {
					await run(() => remove(), 'The chat Worker is off your site and out of your Cloudflare account.', 'Not removed — try again.');
					setConfirming(false);
				}}
				title='Remove the chat Worker from Cloudflare?'
				description={`Mint deletes the Worker “${cf.script}” and its routes from your account (a route that was your own Worker’s goes back to it), and forgets the token. The chat button leaves your site unless it also has the one-line script. You can connect again any time.`}
				confirmLabel='Remove'
				loading={removing.isLoading}
				loadingText='Removing'
			/>
		</Flex>
	);
};

/** The Cloudflare way for the chat: site, token, paste, install — or what Mint installed. */
const ChatCloudflare: FC = () => {
	const { data } = useGetChatCloudflareQuery();
	const installed = data?.cloudflare || null;
	const [address, setAddress] = useState('');
	const [token, setToken] = useState('');
	const [found, setFound] = useState<ChatCloudflarePreview | null>(null);
	const [error, setError] = useState('');
	const [again, setAgain] = useState(false);
	const [replacing, setReplacing] = useState(false);
	const [preview, previewing] = usePreviewChatCloudflareMutation();
	const [connect, connecting] = useConnectChatCloudflareMutation();

	// Start from the installed site, else the project's first domain.
	useEffect(() => {
		if (!address && (installed?.site || data?.domains?.[0])) setAddress(installed?.site || data?.domains?.[0] || '');
	}, [installed?.site, data?.domains]); // eslint-disable-line react-hooks/exhaustive-deps

	const look = async () => {
		setError('');
		setFound(null);
		const res: any = await preview({ token: token.trim(), address: address.trim() || undefined });
		if (res?.error) return setError(errorOf(res, 'Mint couldn’t check the token — try again.'));
		setFound(res.data);
	};
	const install = async (replace = false) => {
		setError('');
		const res: any = await connect({ token: token.trim(), address: address.trim() || undefined, ...(replace && { replace: true }) });
		setReplacing(false);
		if (res?.error) return setError(errorOf(res, 'The Worker wasn’t installed — try again.'));
		setToken('');
		setFound(null);
		setAgain(false);
		const ok = res.data?.check?.ok;
		toaster.create({
			type: ok ? 'success' : 'info',
			title: ok ? 'The chat is on your site through Cloudflare.' : 'Mint’s chat Worker is installed.',
			description: ok ? undefined : res.data?.check?.message,
		});
	};

	if (installed && !again)
		return (
			<Manage
				cf={installed}
				onAgain={() => setAgain(true)}
			/>
		);

	const otherTaken = (found?.taken || []).filter(t => !/^mint-edge-/.test(t.script));
	return (
		<Flex
			direction='column'
			gap={3}>
			<Step
				n={1}
				title='Your site on Cloudflare'
				lead='The site’s domain is in your Cloudflare account (the free plan is enough), its DNS records proxied (orange cloud). It must also be one of the project’s domains (Site setup → Domains), or the chat won’t answer there.'>
				<Input
					size='sm'
					maxW='340px'
					placeholder='www.your-site.com'
					value={address}
					onChange={e => {
						setAddress(e.target.value);
						setFound(null);
					}}
				/>
			</Step>
			<Step
				n={2}
				title='Make a Cloudflare token for Mint'
				section='chatbot-cloudflare-token'
				lead={
					<>
						Cloudflare opens with the three permissions Mint needs already ticked — Workers Scripts: Edit, Workers Routes: Edit and Zone: Read. Under{' '}
						<b>Zone Resources</b> pick your site, then <b>Continue to summary</b> → <b>Create Token</b>, and copy the token. Cloudflare shows it only
						once.
					</>
				}>
				<Button
					size='sm'
					variant='outline'
					disabled={!data?.tokenUrl}
					asChild>
					<a
						href={data?.tokenUrl}
						target='_blank'
						rel='noreferrer'>
						Make the token for me ↗
					</a>
				</Button>
			</Step>
			<Step
				n={3}
				title='Paste it here'
				section='chatbot-cloudflare-token'
				lead='Mint checks what the token opens before it changes anything. It’s kept locked on our side and never shown again.'>
				<form
					onSubmit={e => {
						e.preventDefault();
						if (token.trim()) look();
					}}>
					<Flex
						gap={2}
						wrap='wrap'>
						<Input
							size='sm'
							type='password'
							autoComplete='off'
							spellCheck={false}
							placeholder='Cloudflare API token'
							value={token}
							onChange={e => {
								setToken(e.target.value);
								setFound(null);
							}}
							flex='1'
							minW='220px'
							fontFamily='mono'
						/>
						<Button
							size='sm'
							variant='outline'
							type='submit'
							disabled={!token.trim()}
							loading={previewing.isLoading}
							loadingText='Checking'>
							Check token
						</Button>
					</Flex>
				</form>
				{error && !found && (
					<Text
						mt={2}
						fontSize='12px'
						color='red.fg'>
						{error}
					</Text>
				)}
			</Step>
			<Step
				n={4}
				title='Install Mint’s chat Worker'
				section='chatbot-cloudflare-install'
				lead='Mint adds its chat Worker to your account with this project’s key and sends your site through it (fail open — your site stays up if the Worker ever can’t run).'>
				{found ? (
					<Flex
						direction='column'
						gap={3}>
						<Facts
							rows={{
								'Cloudflare account': found.account || '—',
								Site: (
									<>
										{found.site}
										{!found.zoneActive && (
											<Text
												as='span'
												color='orange.fg'>
												{' '}
												— not active yet (nameservers still moving)
											</Text>
										)}
									</>
								),
								'Routes Mint adds': (
									<Text
										as='span'
										fontFamily='mono'
										fontSize='12px'>
										{found.routes.join(', ')}
									</Text>
								),
							}}
						/>
						{found.edge ? (
							<Text
								fontSize='12px'
								color='orange.fg'>
								This site runs Mint’s SEO Worker, and a page runs one Worker. Use the one-line script above instead — the SEO Worker leaves it alone.
							</Text>
						) : (
							<>
								{otherTaken.length > 0 && (
									<Text
										fontSize='12px'
										color='orange.fg'>
										{otherTaken.map(t => `${t.pattern} goes through your Worker “${t.script}” now.`).join(' ')} A page runs one Worker, so Mint’s would take its
										place.
									</Text>
								)}
								{error && (
									<Text
										fontSize='12px'
										color='red.fg'>
										{error}
									</Text>
								)}
								<Button
									size='sm'
									alignSelf='flex-start'
									loading={connecting.isLoading}
									loadingText='Installing — this takes up to half a minute'
									onClick={() => (otherTaken.length ? setReplacing(true) : install())}>
									Install Mint’s chat Worker
								</Button>
							</>
						)}
					</Flex>
				) : (
					<Text {...hint}>Check the token first.</Text>
				)}
			</Step>
			{installed && (
				<Button
					size='xs'
					variant='ghost'
					alignSelf='flex-start'
					onClick={() => {
						setAgain(false);
						setFound(null);
						setToken('');
						setError('');
					}}>
					Keep the Worker as it is
				</Button>
			)}
			<PromptDialog
				open={replacing}
				onClose={() => setReplacing(false)}
				onConfirm={() => install(true)}
				title={`Replace your Worker on ${otherTaken.length > 1 ? 'these addresses' : 'this address'}?`}
				description={`${otherTaken.map(t => `${t.pattern} (now “${t.script}”)`).join(', ')}. Your own Worker stays in your account. If you remove Mint’s later, the route goes back to it.`}
				confirmLabel='Replace it'
				tone='default'
				loading={connecting.isLoading}
				loadingText='Installing'
			/>
		</Flex>
	);
};

export default ChatCloudflare;
