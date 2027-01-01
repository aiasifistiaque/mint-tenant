'use client';

import { FC } from 'react';
import { Box, Flex, Grid, Input, Switch, Text } from '@chakra-ui/react';
import { Dropdown } from '@/components/library/cl';
import type { MarketingRules, MarketingView } from '@/components/library/store/services/marketingApi';
import { hour, zones } from '../_lib/format';
import { help, label } from './ui';

/** The business and when its messages may go out (backend docs/marketing/EMAIL_SMS.md E10, E11), in set-up and Settings. */

export type BusinessValue = { business: MarketingView['business']; rules: MarketingRules };

const HOURS = Array.from({ length: 25 }, (_, h) => ({ value: String(h), label: h === 24 ? 'midnight' : hour(h) }));

export const BusinessFields: FC<{ value: BusinessValue; onChange: (v: BusinessValue) => void }> = ({ value, onChange }) => {
	const { business, rules } = value;
	const set = (patch: Partial<MarketingView['business']>) => onChange({ business: { ...business, ...patch }, rules });
	const setRules = (patch: Partial<MarketingRules>) => onChange({ business, rules: { ...rules, ...patch } });
	return (
		<Flex direction='column' gap={5}>
			<Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap={4}>
				<Box>
					<Text as='label' {...label} display='block' {...({ htmlFor: 'm-name' } as any)}>
						Business name
					</Text>
					<Input id='m-name' size='sm' value={business.name} maxLength={80} onChange={e => set({ name: e.target.value })} />
					<Text {...help}>People see it on the page where they stop your messages.</Text>
				</Box>
				<Box>
					<Text {...label}>Time zone</Text>
					<Dropdown size='sm' value={business.timeZone} onChange={timeZone => set({ timeZone })} items={zones(business.timeZone)} />
					<Text {...help}>Scheduled times are in this time zone.</Text>
				</Box>
			</Grid>
			<Box>
				<Text {...label}>Only send between</Text>
				<Flex align='center' gap={2} maxW='340px'>
					<Dropdown size='sm' searchable={false} value={String(rules.from)} onChange={v => setRules({ from: Number(v) })} items={HOURS.filter(h => Number(h.value) < rules.to)} />
					<Text fontSize='13px' color='fg.muted'>
						and
					</Text>
					<Dropdown size='sm' searchable={false} value={String(rules.to)} onChange={v => setRules({ to: Number(v) })} items={HOURS.filter(h => Number(h.value) > rules.from)} />
				</Flex>
				<Text {...help}>So nobody gets an SMS at night. An SMS due outside these hours waits for the next morning. In another country, the hours count by the clock there. Emails go out at any hour: they wait in the inbox.</Text>
			</Box>
			<Flex justify='space-between' align='flex-start' gap={4}>
				<Box>
					<Text fontSize='13px' fontWeight='600'>
						Don’t send anyone more than one a day
					</Text>
					<Text {...help}>People who got an SMS in the last 24 hours are left out of the next one, and the same for emails. You can change this for one campaign.</Text>
				</Box>
				<Switch.Root size='sm' checked={rules.skipRecent} onCheckedChange={e => setRules({ skipRecent: !!e.checked })} aria-label='Don’t send anyone more than one a day'>
					<Switch.HiddenInput />
					<Switch.Control />
				</Switch.Root>
			</Flex>
		</Flex>
	);
};

/** Settings only: the monthly limit and the word before the stop link. */
export const LimitFields: FC<{ rules: MarketingRules; linkBase: string; onChange: (r: MarketingRules) => void }> = ({ rules, linkBase, onChange }) => (
	<Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap={4}>
		<Box>
			<Text as='label' {...label} display='block' {...({ htmlFor: 'm-limit' } as any)}>
				Most SMS in a month
			</Text>
			<Input id='m-limit' size='sm' inputMode='numeric' value={rules.monthlyLimit || ''} placeholder='No limit' onChange={e => onChange({ ...rules, monthlyLimit: Number(e.target.value.replace(/\D/g, '').slice(0, 8)) || 0 })} />
			<Text {...help}>A campaign that would go over it can’t be sent. Leave it empty for no limit.</Text>
		</Box>
		<Box>
			<Text as='label' {...label} display='block' {...({ htmlFor: 'm-stop' } as any)}>
				Word before the stop link
			</Text>
			<Input id='m-stop' size='sm' value={rules.stopWord} maxLength={20} onChange={e => onChange({ ...rules, stopWord: e.target.value })} />
			<Text {...help}>
				An SMS ends with “{rules.stopWord.trim() || 'Stop'}: {linkBase}/…”, except where people answer STOP instead, as in the US. A Bangla word makes every SMS count as a Bangla one, 70 characters instead of 160.
			</Text>
		</Box>
	</Grid>
);
