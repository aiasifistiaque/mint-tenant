'use client';

import { FC, useEffect, useState } from 'react';
import { Badge, Box, Button, Flex, Grid, Input, Text } from '@chakra-ui/react';
import { Plus, RefreshCw } from 'lucide-react';
import GuideLink from '@/components/library/tenant/GuideLink';
import { useWorkspace } from '@/components/library/tenant';
import { useGetMarketingMailDomainQuery, useSaveMarketingMailMutation, useTestMarketingMailMutation } from '@/components/library/store/services/marketingApi';
import type { MailLimits, MarketingView } from '@/components/library/store/services/marketingApi';
import ConnectDialog from '@/app/email-accounts/_components/ConnectDialog';
import DomainReady from '@/app/email-accounts/_components/DomainReady';
import { errorText, num } from '../_lib/format';
import { Choice, Note, Reveal, failed, help, label } from './ui';

/**
 * The email account (backend docs/marketing/EMAIL_SMS.md E1b, E12, E13, ES-10), in set-up and in Settings: one of the
 * project's own, or a new one connected here; how many emails it may send; a test to yourself; and whether its domain
 * is ready for sending to many people.
 */

const PORTS = [25, 465, 587, 2465, 2525, 2587];

/** "Up to 500 an hour and 2,000 a day". */
export const limitsText = (l?: MailLimits) => {
	const parts = [l?.perHour ? `${num(l.perHour)} an hour` : '', l?.perDay ? `${num(l.perDay)} a day` : ''].filter(Boolean);
	return parts.length ? `Up to ${parts.join(' and ')}` : 'No sending limit set';
};

export const MailConnect: FC<{ view: MarketingView }> = ({ view }) => {
	const { project } = useWorkspace();
	const [save, saving] = useSaveMarketingMailMutation();
	const [connecting, setConnecting] = useState(false);
	const accounts = view.mailAccounts || [];
	const pick = (account: string) => save({ account }).unwrap().catch(failed);
	return (
		<Box>
			<Text {...label}>Which email account do your campaigns come from?</Text>
			<Text {...help} mt={0} mb={2}>
				{accounts.length ? 'These are the ones in Project → Email. A new one you connect here shows there too.' : 'The email address your business sends from. It’s saved in Project → Email too.'}
			</Text>
			<Flex direction='column' gap={2} role='radiogroup' aria-label='Email account'>
				{accounts.map(a => (
					<Choice
						key={a._id}
						on={view.mail?.account === a._id}
						disabled={saving.isLoading}
						onPick={() => view.mail?.account !== a._id && pick(a._id)}
						title={
							<Flex align='center' gap={2} wrap='wrap'>
								{a.email}
								{a.bulk && (
									<Badge size='xs' variant='outline'>
										For big lists
									</Badge>
								)}
							</Flex>
						}
						text={
							<>
								{[a.name !== a.email && a.name, a.provider].filter(Boolean).join(', ')}. {limitsText(a.limits)}.
							</>
						}
					/>
				))}
			</Flex>
			{view.mayConnect ? (
				<Button mt={3} size='sm' px={3} variant={accounts.length ? 'outline' : 'solid'} onClick={() => setConnecting(true)}>
					<Plus size={14} />
					{accounts.length ? 'Connect another' : 'Connect an email account'}
				</Button>
			) : (
				!accounts.length && (
					<Box mt={3}>
						<Note>Someone who manages this project has to connect an email account first, in Project → Email.</Note>
					</Box>
				)
			)}
			<ConnectDialog open={connecting} account={null} ports={PORTS} projectName={project?.name || ''} onClose={() => setConnecting(false)} onSaved={a => pick(a._id)} />
		</Box>
	);
};

/** How many emails it may send: its provider's usual, or the owner's own numbers. */
export const MailLimitFields: FC<{ view: MarketingView }> = ({ view }) => {
	const l = view.mail?.limits;
	const [hour, setHour] = useState('');
	const [day, setDay] = useState('');
	const [error, setError] = useState('');
	const [save, saving] = useSaveMarketingMailMutation();
	const saved = [String(l?.perHour || ''), String(l?.perDay || '')];
	useEffect(() => {
		setHour(saved[0]);
		setDay(saved[1]);
		setError('');
	}, [view.mail?.account, saved[0], saved[1]]);
	if (!l || !view.mail?.account) return null;
	const put = async (perHour: number | null, perDay: number | null) => {
		setError('');
		try {
			await save({ account: view.mail!.account!, perHour, perDay }).unwrap();
		} catch (e) {
			setError(errorText(e));
		}
	};
	const field = (id: string, text: string, value: string, set: (v: string) => void) => (
		<Box>
			<Text as='label' {...label} display='block' {...({ htmlFor: id } as any)}>
				{text}
			</Text>
			<Input id={id} size='sm' inputMode='numeric' value={value} placeholder='No limit' onChange={e => set(e.target.value.replace(/\D/g, '').slice(0, 7))} />
		</Box>
	);
	return (
		<Box>
			<Grid templateColumns={{ base: '1fr 1fr' }} gap={4} maxW='420px'>
				{field('mail-hour', 'Most emails an hour', hour, setHour)}
				{field('mail-day', 'Most emails a day', day, setDay)}
			</Grid>
			<Text {...help}>
				{l.own ? 'Your own limits.' : `What ${view.mail.provider || 'your provider'} usually allows. Your plan may be different, so check it there.`} A big campaign is spread out to stay under them.
			</Text>
			{error && (
				<Box mt={3}>
					<Note tone='error'>{error}</Note>
				</Box>
			)}
			<Flex gap={2} mt={3}>
				<Button size='xs' px={3} variant='outline' loading={saving.isLoading} disabled={hour === saved[0] && day === saved[1]} onClick={() => put(Number(hour) || 0, Number(day) || 0)}>
					Save limits
				</Button>
				{l.own && (
					<Button size='xs' variant='ghost' onClick={() => put(null, null)}>
						Use the usual ones
					</Button>
				)}
			</Flex>
		</Box>
	);
};

/** The test email: passing it is what lets email be turned on. */
export const MailTest: FC<{ view: MarketingView }> = ({ view }) => {
	const { self } = useWorkspace();
	// The signed-in person's address until they type another (it can load after this does).
	const [typed, setTo] = useState<string | null>(null);
	const to = typed ?? (self?.email || '');
	const [test, testing] = useTestMarketingMailMutation();
	const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
	const mail = view.mail;
	useEffect(() => setResult(null), [mail?.account]);
	if (!mail) return null;
	const last = result || (mail.tested && mail.test ? { ok: true, message: `Tested. The last test went to ${mail.test.to}.` } : null);
	const go = async () => {
		setResult(null);
		try {
			const r = await test({ to: to.trim() }).unwrap();
			setResult({ ok: r.ok, message: r.message });
		} catch (e) {
			setResult({ ok: false, message: errorText(e) });
		}
	};
	return (
		<Box>
			<Text as='label' {...label} display='block' {...({ htmlFor: 'mail-test-to' } as any)}>
				Send yourself a test email
			</Text>
			<Flex gap={2} maxW='420px'>
				<Input id='mail-test-to' size='sm' type='email' value={to} placeholder='you@yourshop.com' onChange={e => setTo(e.target.value)} onKeyDown={e => e.key === 'Enter' && to.trim() && !testing.isLoading && go()} />
				<Button size='sm' px={4} variant={mail.tested ? 'outline' : 'solid'} loading={testing.isLoading} disabled={!to.trim()} onClick={go}>
					{mail.tested ? <RefreshCw size={14} /> : null}
					Send test
				</Button>
			</Flex>
			<Text {...help}>From {mail.email}, the way your customers will see it.</Text>
			{last && (
				<Box mt={3}>
					<Note tone={last.ok ? 'success' : 'error'}>{last.message}</Note>
					{result && <Reveal key={result.message}>{null}</Reveal>}
				</Box>
			)}
		</Box>
	);
};

/** Is its domain ready for sending to many people? */
export const MailDomainCheck: FC<{ view: MarketingView }> = ({ view }) => {
	const account = view.mail?.account || '';
	const { data, isFetching, isError, refetch } = useGetMarketingMailDomainQuery(account, { skip: !account });
	if (!account) return null;
	return (
		<Box>
			<Flex justify='space-between' align='center' gap={3} mb={2} wrap='wrap'>
				<Text {...label} mb={0}>
					Will your emails reach the inbox?
				</Text>
				<GuideLink section='email-domain' label='What are these?' />
			</Flex>
			<DomainReady data={data} busy={isFetching} error={isError} onAgain={refetch} />
		</Box>
	);
};

/** All of it, in order: the account, a test, the domain, the limits. */
const MailAccount: FC<{ view: MarketingView }> = ({ view }) => (
	<Flex direction='column' gap={6}>
		<MailConnect view={view} />
		{view.mail &&
			[<MailTest key='test' view={view} />, <MailDomainCheck key='domain' view={view} />, <MailLimitFields key='limits' view={view} />].map(part => (
				<Box key={part.key} borderTopWidth='1px' borderColor='border.muted' pt={5}>
					{part}
				</Box>
			))}
	</Flex>
);

export default MailAccount;
