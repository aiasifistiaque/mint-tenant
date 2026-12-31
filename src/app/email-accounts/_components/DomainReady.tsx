'use client';

import { FC, useState } from 'react';
import { Box, Button, Flex, IconButton, Skeleton, Text } from '@chakra-ui/react';
import { Check, CircleAlert, CircleCheck, CircleHelp, Copy, RefreshCw } from 'lucide-react';
import type { MailDomain, MailDomainItem } from '@/components/library/store/services/tenantApi';

/**
 * Whether an address is ready for sending to many people (backend mailDomain.function.ts, docs/marketing ES-10): what
 * Gmail, Yahoo and Outlook ask of its domain, each with the line to add where the domain was bought. In Project → Email
 * and in Marketing's set-up and Settings.
 */

const LOOK = { good: { Icon: CircleCheck, color: 'green.fg', label: 'Good' }, fix: { Icon: CircleAlert, color: 'red.fg', label: 'To fix' }, look: { Icon: CircleHelp, color: 'orange.fg', label: 'Have a look' } } as const;

const Copyable: FC<{ name: string; value: string }> = ({ name, value }) => {
	const [done, setDone] = useState(false);
	const copy = async () => {
		await navigator.clipboard.writeText(value).catch(() => null);
		setDone(true);
		setTimeout(() => setDone(false), 1500);
	};
	return (
		<Flex align='center' gap={2} minW={0}>
			<Text fontSize='12px' color='fg.muted' w='44px' flexShrink={0}>
				{name}
			</Text>
			<Text fontFamily='mono' fontSize='12px' flex='1' minW={0} overflowWrap='anywhere'>
				{value}
			</Text>
			<IconButton size='2xs' variant='ghost' aria-label={`Copy the ${name.toLowerCase()}`} onClick={copy}>
				{done ? <Check size={13} /> : <Copy size={13} />}
			</IconButton>
		</Flex>
	);
};

const Item: FC<{ item: MailDomainItem }> = ({ item }) => {
	const { Icon, color, label } = LOOK[item.state];
	return (
		<Flex gap={3} align='flex-start' py={3} borderTopWidth='1px' borderColor='border.muted' data-state={item.state}>
			<Box color={color} pt='1px' flexShrink={0} role='img' aria-label={label}>
				<Icon size={16} />
			</Box>
			<Box flex='1' minW={0}>
				<Text fontSize='13px' fontWeight='600'>
					{item.title}
				</Text>
				<Text fontSize='12.5px' color='fg.muted' lineHeight='1.55'>
					{item.text}
				</Text>
				{item.record && (
					<Flex direction='column' gap={1} mt={2} px={3} py={2} bg='bg.subtle' borderRadius='md'>
						<Copyable name='Type' value={item.record.type} />
						<Copyable name='Name' value={item.record.name} />
						<Copyable name='Value' value={item.record.value} />
					</Flex>
				)}
			</Box>
		</Flex>
	);
};

const DomainReady: FC<{ data?: MailDomain; busy?: boolean; error?: boolean; onAgain: () => void }> = ({ data, busy, error, onAgain }) => {
	if (!data && busy) return <Skeleton h='120px' />;
	const fixes = !!data?.items.some(i => i.record);
	return (
		<Box data-testid='domain-ready'>
			<Flex justify='space-between' align='center' gap={3} mb={2} wrap='wrap'>
				<Text fontSize='13.5px' fontWeight='600'>
					{data ? data.summary : error ? 'The check didn’t work. Try again.' : ''}
				</Text>
				<Button size='xs' variant='outline' loading={busy} onClick={onAgain}>
					<RefreshCw size={13} />
					Check again
				</Button>
			</Flex>
			{data?.items.map(i => (
				<Item key={i.key} item={i} />
			))}
			{fixes && (
				<Text fontSize='12px' color='fg.muted' lineHeight='1.55' borderTopWidth='1px' borderColor='border.muted' pt={3}>
					Add these where you bought {data!.domain}, on its DNS page. They can take up to a day to be seen.
				</Text>
			)}
		</Box>
	);
};

export default DomainReady;
