'use client';

import { FC, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge, Box, Button, Flex, Text } from '@chakra-ui/react';
import { PromptDialog } from '@/components/library';
import { EmptyState, Panel } from '@/components/library/cl';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import GuideLink from '@/components/library/tenant/GuideLink';
import { useGetMarketingBalanceQuery, useSaveMarketingMutation } from '@/components/library/store/services/marketingApi';
import type { MarketingBalance, MarketingView } from '@/components/library/store/services/marketingApi';
import { BusinessFields, BusinessValue, LimitFields } from '../_components/Business';
import MailAccount from '../_components/MailAccount';
import { SmsConnect, SmsTest } from '../_components/SmsAccount';
import TurnOff, { OffAction } from '../_components/TurnOff';
import { MarketingPage, Note, failed, ok } from '../_components/ui';
import { money } from '../_lib/format';

/** Marketing → Settings (backend docs/marketing/EMAIL_SMS.md ES-02, ES-03, ES-10): what set-up asked, to change later, and turning it off. */

/**
 * SMS or email: its account and test. The one that isn't used is one line and a button; it joins once its test has
 * passed, and the last one can't be left (that's turning Marketing off).
 */
const ChannelPanel: FC<{ channel: 'sms' | 'email'; view: MarketingView; balance?: MarketingBalance | null }> = ({ channel, view, balance }) => {
	const sms = channel === 'sms';
	const on = view.channels[channel];
	const both = view.channels.sms && view.channels.email;
	const tested = !!(sms ? view.sms : view.mail)?.tested;
	const word = sms ? 'SMS' : 'email';
	const [adding, setAdding] = useState(false);
	const [leaving, setLeaving] = useState(false);
	const [save, saving] = useSaveMarketingMutation();
	if (!sms && !view.emailReady && !on) return null;
	const turn = async (to: boolean) => {
		try {
			await save({ channels: { [channel]: to } }).unwrap();
			ok(to ? `You can send ${sms ? 'SMS' : 'emails'} now` : `Marketing doesn’t use ${word} any more`);
			setAdding(false);
			setLeaving(false);
		} catch (e) {
			setLeaving(false);
			failed(e);
		}
	};
	const open = on || adding;
	return (
		<Panel
			data-testid={`channel-${channel}`}
			title={
				<Flex align='center' gap={2}>
					{sms ? 'SMS account' : 'Email account'}
					<Badge size='xs' colorPalette={!on ? 'gray' : tested ? 'green' : 'orange'} variant={on ? undefined : 'outline'}>
						{!on ? 'Not used' : tested ? 'Working' : 'Needs a test'}
					</Badge>
				</Flex>
			}
			subtitle={open && sms && balance && !balance.error && balance.amount !== null ? `Balance: ${money(balance.amount, view.sms?.currency)}` : undefined}
			actions={
				<Flex align='center' gap={3}>
					<GuideLink section={sms ? 'marketing-bulksmsbd' : 'marketing-email-account'} />
					{!open && (
						<Button size='xs' px={3} onClick={() => setAdding(true)}>
							Add {word}
						</Button>
					)}
				</Flex>
			}>
			{!open && (
				<Text fontSize='13px' color='fg.muted'>
					Marketing doesn’t send {sms ? 'SMS' : 'emails'} yet. Add it when you want to.
				</Text>
			)}
			{open && (
				<Flex direction='column' gap={6}>
					{sms ? (
						<>
							{balance?.error && <Note tone='error'>{balance.error}</Note>}
							<SmsConnect view={view} />
							{view.sms && (
								<Box borderTopWidth='1px' borderColor='border.muted' pt={5}>
									<SmsTest view={view} />
								</Box>
							)}
						</>
					) : (
						<MailAccount view={view} />
					)}
					{(!on || both) && (
						<Flex borderTopWidth='1px' borderColor='border.muted' pt={5} gap={2} align='center' wrap='wrap'>
							{on ? (
								<Button size='sm' px={3} variant='outline' onClick={() => setLeaving(true)}>
									Stop using {word}
								</Button>
							) : (
								<>
									<Button size='sm' px={4} disabled={!tested} loading={saving.isLoading} onClick={() => turn(true)}>
										Start using {word}
									</Button>
									<Button size='sm' px={3} variant='ghost' onClick={() => setAdding(false)}>
										Not now
									</Button>
									{!tested && (
										<Text fontSize='12px' color='fg.muted'>
											Send yourself a test first.
										</Text>
									)}
								</>
							)}
						</Flex>
					)}
				</Flex>
			)}
			<PromptDialog
				open={leaving}
				onClose={() => setLeaving(false)}
				title={`Stop using ${word}?`}
				description={`You can’t write new ${sms ? 'SMS' : 'email'} campaigns until you add it again. Past campaigns, contacts and the account itself are kept.`}
				confirmLabel={`Stop using ${word}`}
				loading={saving.isLoading}
				onConfirm={() => turn(false)}
			/>
		</Panel>
	);
};

const Settings: FC<{ view: MarketingView }> = ({ view }) => {
	const router = useRouter();
	const saved: BusinessValue = { business: view.business, rules: view.rules };
	const [value, setValue] = useState<BusinessValue>(saved);
	const [off, setOff] = useState<OffAction | null>(null);
	const [save, saving] = useSaveMarketingMutation();
	const { data: now } = useGetMarketingBalanceQuery(undefined, { skip: !view.sms });
	const balance = now?.balance || view.sms?.balance;
	const changed = JSON.stringify(value) !== JSON.stringify(saved);
	const submit = async () => {
		try {
			const { name, address, timeZone } = value.business;
			const v = await save({ business: { name, address, timeZone }, rules: value.rules }).unwrap();
			setValue({ business: v.business, rules: v.rules });
			ok('Settings saved');
		} catch (e) {
			failed(e);
		}
	};
	return (
		<Box maxW='860px'>
			<Flex direction='column' gap={4}>
				{(['sms', 'email'] as const).map(channel => (
					<ChannelPanel key={channel} channel={channel} view={view} balance={balance} />
				))}
				<Panel title='Your business and sending hours' actions={<GuideLink section='marketing-settings' />}>
					<Flex direction='column' gap={5}>
						<BusinessFields value={value} onChange={setValue} />
						<LimitFields rules={value.rules} linkBase={view.linkBase} onChange={rules => setValue({ ...value, rules })} />
						<Flex gap={2}>
							<Button size='sm' px={4} disabled={!changed} loading={saving.isLoading} onClick={submit}>
								Save
							</Button>
							{changed && (
								<Button size='sm' px={4} variant='outline' onClick={() => setValue(saved)}>
									Discard
								</Button>
							)}
						</Flex>
					</Flex>
				</Panel>
				<Panel title='Turn Marketing off' actions={<GuideLink section='marketing-remove' />}>
					<Flex direction='column' gap={4}>
						{(
							[
								['off', 'Turn off for now', 'Nothing is sent and the section goes from the sidebar. Everything is kept.', 'Turn off'],
								['remove', 'Remove it from this project', 'Scheduled campaigns are cancelled. Your contacts and past campaigns are kept in case you add it again.', 'Remove'],
							] as [OffAction, string, string, string][]
						).map(([action, title, text, confirm]) => (
							<Flex key={action} justify='space-between' align='center' gap={4} wrap='wrap'>
								<Box flex='1' minW='220px'>
									<Text fontSize='13px' fontWeight='600'>
										{title}
									</Text>
									<Text fontSize='12px' color='fg.muted'>
										{text}
									</Text>
								</Box>
								<Button size='sm' px={3} variant='outline' colorPalette={action === 'remove' ? 'red' : undefined} onClick={() => setOff(action)}>
									{confirm}
								</Button>
							</Flex>
						))}
					</Flex>
				</Panel>
			</Flex>
			<TurnOff action={off} onClose={() => setOff(null)} onDone={() => router.push(projectHref('/widgets'))} />
		</Box>
	);
};

export default function SettingsPage() {
	return (
		<MarketingPage title='Marketing settings' path='marketing-settings' guide='marketing-settings'>
			{view => (view.can.setup ? <Settings view={view} /> : <EmptyState title='Your role can’t change these' description='Ask someone who manages this project.' />)}
		</MarketingPage>
	);
}
