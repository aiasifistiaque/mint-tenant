'use client';

import { FC, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge, Box, Button, Flex, Text } from '@chakra-ui/react';
import { EmptyState, Panel } from '@/components/library/cl';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import GuideLink from '@/components/library/tenant/GuideLink';
import { useGetMarketingBalanceQuery, useSaveMarketingMutation } from '@/components/library/store/services/marketingApi';
import type { MarketingView } from '@/components/library/store/services/marketingApi';
import { BusinessFields, BusinessValue, LimitFields } from '../_components/Business';
import { SmsConnect, SmsTest } from '../_components/SmsAccount';
import TurnOff, { OffAction } from '../_components/TurnOff';
import { MarketingPage, Note, failed, ok } from '../_components/ui';
import { money } from '../_lib/format';

/** Marketing → Settings (backend docs/marketing/EMAIL_SMS.md ES-02, ES-03): what set-up asked, to change later, and turning it off. */

const Settings: FC<{ view: MarketingView }> = ({ view }) => {
	const router = useRouter();
	const saved: BusinessValue = { business: view.business, rules: view.rules };
	const [value, setValue] = useState<BusinessValue>(saved);
	const [off, setOff] = useState<OffAction | null>(null);
	const [save, saving] = useSaveMarketingMutation();
	const { data: now } = useGetMarketingBalanceQuery();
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
				<Panel
					title={
						<Flex align='center' gap={2}>
							SMS account
							{view.sms?.tested ? (
								<Badge size='xs' colorPalette='green'>
									Working
								</Badge>
							) : (
								<Badge size='xs' colorPalette='orange'>
									Needs a test
								</Badge>
							)}
						</Flex>
					}
					subtitle={balance && !balance.error && balance.amount !== null ? `Balance: ${money(balance.amount, view.sms?.currency)}` : undefined}
					actions={<GuideLink section='marketing-bulksmsbd' />}>
					<Flex direction='column' gap={6}>
						{balance?.error && <Note tone='error'>{balance.error}</Note>}
						<SmsConnect view={view} />
						{view.sms && (
							<Box borderTopWidth='1px' borderColor='border.muted' pt={5}>
								<SmsTest view={view} />
							</Box>
						)}
					</Flex>
				</Panel>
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
