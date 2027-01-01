'use client';

import { FC, ReactNode, useEffect, useRef } from 'react';
import NextLink from 'next/link';
import { Badge, Box, Button, Flex, FlexProps, Skeleton, Text } from '@chakra-ui/react';
import { Check, Mail, MessageSquareText } from 'lucide-react';
import { Layout } from '@/components/library';
import { EmptyState, ErrorState } from '@/components/library/cl';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import GuideLink from '@/components/library/tenant/GuideLink';
import { toaster } from '@/components/ui/toaster';
import { useGetMarketingQuery } from '@/components/library/store/services/marketingApi';
import type { CampaignStatus, Channel, MailConsent, MarketingView, RecipientState } from '@/components/library/store/services/marketingApi';
import { errorText } from '../_lib/format';

/** What the Marketing pages share: the page's frame (shown only while the widget is on), headings, fields, statuses. */

export const label = { fontSize: '13px', fontWeight: '600', mb: 1.5 } as const;
export const help = { fontSize: '12px', color: 'fg.muted', mt: 1, lineHeight: '1.5' } as const;

export const ok = (title: string, description?: string) => toaster.create({ type: 'success', title, description });
export const failed = (e: any) => toaster.create({ type: 'error', title: errorText(e) });

/** A button that goes to one of the project's pages. */
export const LinkButton: FC<{ href: string; children: ReactNode; [k: string]: any }> = ({ href, children, ...props }) => (
	<Button asChild size='sm' px={3} {...props}>
		<NextLink href={projectHref(href)}>{children}</NextLink>
	</Button>
);

type PageProps = {
	title: string;
	path: string;
	/** Left out where the page's own parts link to their sections. */
	guide?: string;
	/** One line under the title. */
	intro?: ReactNode;
	actions?: (view: MarketingView) => ReactNode;
	children: (view: MarketingView) => ReactNode;
};

export const MarketingPage: FC<PageProps> = ({ title, path, guide, intro, actions, children }) => {
	const { data: view, isLoading, error, refetch } = useGetMarketingQuery();
	const on = view?.status === 'on' && view.can.view;
	return (
		<Layout title={title} path={path}>
			<Flex direction='column' gap={4} pb={6} minW={0}>
				<Flex justify='space-between' align='flex-start' gap={3} wrap='wrap'>
					<Box minW={0}>
						<Flex align='center' gap={3} wrap='wrap'>
							<Text as='h1' fontSize='20px' fontWeight='600' lineHeight='1.3'>
								{title}
							</Text>
							{guide && <GuideLink section={guide} />}
						</Flex>
						{intro && (
							<Text fontSize='13px' color='fg.muted' mt={0.5}>
								{intro}
							</Text>
						)}
					</Box>
					{on && actions && (
						<Flex gap={2} wrap='wrap' align='center'>
							{actions(view)}
						</Flex>
					)}
				</Flex>
				{isLoading ? (
					<Skeleton h='260px' />
				) : !view ? (
					<ErrorState error={error} message={errorText(error)} onRetry={refetch} />
				) : !on ? (
					<EmptyState
						title={view.status === 'on' ? 'Your role doesn’t include marketing' : 'Marketing isn’t turned on'}
						description={view.can.setup ? 'Set it up in Widgets. It takes about five minutes.' : 'Someone who manages this project can turn it on in Widgets.'}
						action={view.can.setup && view.status !== 'on' ? <LinkButton href='/widgets?setup=marketing'>Open Widgets</LinkButton> : undefined}
					/>
				) : (
					children(view)
				)}
			</Flex>
		</Layout>
	);
};

/** The steps of something done in steps; a finished one can be gone back to. */
export const Steps: FC<{ steps: string[]; step: number; onPick?: (i: number) => void } & Omit<FlexProps, 'onPick'>> = ({ steps, step, onPick, ...props }) => (
	<Flex gap={2} align='center' wrap='wrap' {...props}>
		{steps.map((s, i) => (
			<Flex key={s} align='center' gap={2}>
				<Flex
					as={onPick ? 'button' : 'div'}
					align='center'
					gap={1.5}
					color={i <= step ? 'fg' : 'fg.muted'}
					cursor={onPick ? 'pointer' : 'default'}
					aria-current={i === step ? 'step' : undefined}
					onClick={onPick ? () => onPick(i) : undefined}>
					<Flex
						align='center'
						justify='center'
						boxSize='20px'
						borderRadius='full'
						borderWidth='1px'
						borderColor={i <= step ? 'fg' : 'border.emphasized'}
						bg={i < step ? 'fg' : 'transparent'}
						color={i < step ? 'bg' : 'inherit'}
						fontSize='11px'
						fontFamily='mono'>
						{i < step ? <Check size={11} /> : i + 1}
					</Flex>
					<Text fontSize='13px' fontWeight={i === step ? '600' : '400'} display={{ base: i === step ? 'block' : 'none', sm: 'block' }}>
						{s}
					</Text>
				</Flex>
				{i < steps.length - 1 && <Box w='16px' h='1px' bg='border.emphasized' />}
			</Flex>
		))}
	</Flex>
);

/** One choice of a few, as a card. */
export const Choice: FC<{ on: boolean; onPick: () => void; title: ReactNode; text?: ReactNode; aside?: ReactNode; disabled?: boolean; icon?: ReactNode; role?: 'radio' | 'checkbox' }> = ({ on, onPick, title, text, aside, disabled, icon, role = 'radio' }) => (
	<Flex
		as='button'
		role={role}
		aria-checked={on}
		aria-disabled={disabled}
		{...({ disabled } as any)}
		onClick={onPick}
		align='flex-start'
		gap={3}
		p={3}
		w='full'
		textAlign='left'
		borderWidth='1px'
		borderStyle={disabled ? 'dashed' : 'solid'}
		borderRadius='lg'
		borderColor={on ? 'fg.muted' : 'border'}
		bg={on ? 'bg.subtle' : 'transparent'}
		cursor={disabled ? 'default' : 'pointer'}
		_hover={disabled ? undefined : { borderColor: 'fg.muted' }}>
		{icon && (
			<Box color='fg.muted' mt='2px' flexShrink={0}>
				{icon}
			</Box>
		)}
		<Box flex={1} minW={0}>
			<Text as='div' fontSize='13.5px' fontWeight='500'>
				{title}
			</Text>
			{text && (
				<Text as='div' fontSize='12px' color='fg.muted' lineHeight='1.5'>
					{text}
				</Text>
			)}
		</Box>
		{aside}
		<Flex
			align='center'
			justify='center'
			boxSize='18px'
			mt='1px'
			flexShrink={0}
			visibility={disabled ? 'hidden' : 'visible'}
			borderRadius={role === 'radio' ? 'full' : '4px'}
			borderWidth='1px'
			borderColor={on ? 'fg' : 'border.emphasized'}
			bg={on ? 'fg' : 'transparent'}
			color='bg'>
			{on && <Check size={12} />}
		</Flex>
	</Flex>
);

/** A coloured note: something to know, or something in the way. */
export const Note: FC<{ tone?: 'info' | 'warning' | 'error' | 'success'; children: ReactNode; action?: ReactNode }> = ({ tone = 'info', children, action }) => {
	const palette = { info: 'blue', warning: 'orange', error: 'red', success: 'green' }[tone];
	return (
		<Flex colorPalette={palette} role={tone === 'error' ? 'alert' : undefined} bg='colorPalette.subtle' color='colorPalette.fg' borderRadius='md' px={3} py={2.5} gap={3} align='center' justify='space-between' wrap='wrap'>
			<Text as='div' fontSize='13px' lineHeight='1.5' flex='1' minW='200px'>
				{children}
			</Text>
			{action}
		</Flex>
	);
};

/** An answer that may land below the fold of a window: brought into view when it appears. */
export const Reveal: FC<{ children: ReactNode; [k: string]: any }> = ({ children, ...props }) => {
	const box = useRef<HTMLDivElement>(null);
	useEffect(() => {
		// In braces: newer Chrome returns a promise from scrollIntoView, which an effect mustn't.
		box.current?.scrollIntoView({ block: 'nearest' });
	}, []);
	return (
		<Box ref={box} {...props}>
			{children}
		</Box>
	);
};

export const STATUS: Record<CampaignStatus, { label: string; color: string }> = {
	draft: { label: 'Draft', color: 'gray' },
	scheduled: { label: 'Scheduled', color: 'blue' },
	sending: { label: 'Sending', color: 'purple' },
	paused: { label: 'Paused', color: 'orange' },
	sent: { label: 'Sent', color: 'green' },
	stopped: { label: 'Stopped', color: 'red' },
};

export const StatusBadge: FC<{ status: CampaignStatus }> = ({ status }) => (
	<Badge size='sm' colorPalette={STATUS[status].color}>
		{STATUS[status].label}
	</Badge>
);

export const PERSON: Record<RecipientState, { label: string; color: string }> = {
	pending: { label: 'Waiting', color: 'gray' },
	sending: { label: 'Sending', color: 'purple' },
	sent: { label: 'Sent', color: 'green' },
	failed: { label: 'Failed', color: 'red' },
	unsure: { label: 'Not sure', color: 'orange' },
	skipped: { label: 'Left out', color: 'gray' },
};

/** What the gateway said afterwards, where it does. */
export const DELIVERY = { delivered: { label: 'Delivered', color: 'green' }, undelivered: { label: 'Not delivered', color: 'red' } } as const;

export const CAN: Record<'yes' | 'off' | 'none', { label: string; color: string }> = {
	yes: { label: 'Gets SMS', color: 'green' },
	off: { label: 'Stopped', color: 'red' },
	none: { label: 'Hasn’t agreed', color: 'orange' },
};

/** The same for email. */
export const CAN_MAIL: Record<MailConsent['can'], { label: string; color: string }> = {
	yes: { label: 'Gets email', color: 'green' },
	off: { label: 'Unsubscribed', color: 'red' },
	none: { label: 'Hasn’t agreed', color: 'orange' },
	bounced: { label: 'Wrong address', color: 'red' },
};

/** Signed up on the website, and the email with the button isn't answered yet. */
export const WAITING = 'Waiting to confirm';

export const ChannelIcon: FC<{ channel: Channel; size?: number }> = ({ channel, size = 14 }) => {
	const Icon = channel === 'email' ? Mail : MessageSquareText;
	return <Icon size={size} strokeWidth={1.75} aria-label={channel === 'email' ? 'Email' : 'SMS'} style={{ flexShrink: 0 }} />;
};

/** Previous and next, under a list. */
export const Pager: FC<{ page: number; limit: number; total: number; onPage: (p: number) => void }> = ({ page, limit, total, onPage }) =>
	total > limit ? (
		<Flex justify='space-between' align='center' px={4} py={3} borderTopWidth='1px' borderColor='border.muted'>
			<Text fontSize='12px' color='fg.muted'>
				{((page - 1) * limit + 1).toLocaleString()} to {Math.min(page * limit, total).toLocaleString()} of {total.toLocaleString()}
			</Text>
			<Flex gap={2}>
				<Button size='xs' variant='outline' disabled={page <= 1} onClick={() => onPage(page - 1)}>
					Previous
				</Button>
				<Button size='xs' variant='outline' disabled={page * limit >= total} onClick={() => onPage(page + 1)}>
					Next
				</Button>
			</Flex>
		</Flex>
	) : null;
