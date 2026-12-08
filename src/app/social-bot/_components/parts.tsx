'use client';

import { FC, ReactNode } from 'react';
import { Box, Flex, Link, Switch, Text } from '@chakra-ui/react';
import { ExternalLink } from 'lucide-react';
import { CopyValue } from '@/components/library/cl';
import GuideLink from '@/components/library/tenant/GuideLink';

/** The small pieces the Social bot page's tabs share: numbered steps, values to paste into Meta, switches. */

export const label: any = { fontSize: '13px', fontWeight: '600', m: 0 };
export const help: any = { fontSize: '12px', color: 'fg.muted' };
export const META_APPS = 'https://developers.facebook.com/apps';

export const Ext: FC<{ href: string; children: ReactNode }> = ({ href, children }) => (
	<Link
		href={href}
		target='_blank'
		rel='noopener noreferrer'
		textDecoration='underline'
		textUnderlineOffset='2px'>
		{children}
		<ExternalLink size={11} />
	</Link>
);

export const Code: FC<{ children: ReactNode }> = ({ children }) => (
	<Box
		as='code'
		fontFamily='mono'
		fontSize='12px'
		bg='bg.muted'
		px={1}
		borderRadius='sm'>
		{children}
	</Box>
);

/** One numbered step: a title, what to do, and its guide link. */
export const Step: FC<{ n: number; title: string; done?: boolean; guide: string; children: ReactNode }> = ({ n, title, done, guide, children }) => (
	<Flex
		gap={3}
		py={4}
		borderTopWidth={n === 1 ? 0 : '1px'}
		borderColor='border'>
		<Flex
			flexShrink={0}
			w='26px'
			h='26px'
			borderRadius='full'
			align='center'
			justify='center'
			fontSize='12px'
			fontWeight='600'
			bg={done ? 'green.solid' : 'bg.muted'}
			color={done ? 'green.contrast' : 'fg'}>
			{done ? '✓' : n}
		</Flex>
		<Box
			flex={1}
			minW={0}>
			<Flex
				justify='space-between'
				align='baseline'
				gap={3}
				mb={1.5}>
				<Text
					fontSize='14px'
					fontWeight='600'>
					{title}
				</Text>
				<GuideLink section={guide} />
			</Flex>
			<Box
				fontSize='12.5px'
				color='fg.muted'
				css={{ '& ol': { paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }, '& b': { color: 'var(--chakra-colors-fg)', fontWeight: 600 } }}>
				{children}
			</Box>
		</Box>
	</Flex>
);

/** A value to paste into Meta, with a copy button. */
export const Paste: FC<{ title: string; value: string; action?: ReactNode }> = ({ title, value, action }) => (
	<Box
		borderWidth='1px'
		borderColor='border'
		borderRadius='8px'
		px={3}
		py={2}
		mt={2}>
		<Flex
			justify='space-between'
			align='center'
			gap={2}>
			<Text
				fontSize='11px'
				color='fg.subtle'
				textTransform='uppercase'
				letterSpacing='0.04em'>
				{title}
			</Text>
			{action}
		</Flex>
		<CopyValue value={value} />
	</Box>
);

export const Toggle: FC<{ checked: boolean; onChange: (v: boolean) => void; title: string; hint: string; disabled?: boolean }> = ({ checked, onChange, title, hint, disabled }) => (
	<Flex
		gap={3}
		align='flex-start'
		justify='space-between'>
		<Box>
			<Text {...label}>{title}</Text>
			<Text {...help}>{hint}</Text>
		</Box>
		<Switch.Root
			checked={checked}
			disabled={disabled}
			onCheckedChange={d => onChange(!!d.checked)}>
			<Switch.HiddenInput />
			<Switch.Control />
		</Switch.Root>
	</Flex>
);

export const when = (d?: string | null) => (d ? new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');
