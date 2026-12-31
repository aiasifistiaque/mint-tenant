'use client';

import { FC, ReactNode } from 'react';
import { Box, Flex, Text } from '@chakra-ui/react';
import EmailView from './EmailView';
import type { Brand, EmailDoc } from './types';

/** One design in a grid: what it looks like, its name, and what can be done with it. */
const EmailCard: FC<{ doc: EmailDoc; brand: Brand; name: string; note?: string; onOpen?: () => void; busy?: boolean; children?: ReactNode }> = ({ doc, brand, name, note, onOpen, busy, children }) => (
	<Flex direction='column' borderWidth='1px' borderColor='border' borderRadius='lg' overflow='hidden' bg='bg.panel' opacity={busy ? 0.6 : 1} _hover={onOpen ? { borderColor: 'fg.muted' } : undefined}>
		<Box {...(onOpen && { as: 'button', onClick: onOpen, 'aria-label': `Open ${name}`, cursor: 'pointer', disabled: busy } as any)} display='block' w='full' borderBottomWidth='1px' borderColor='border.muted'>
			<EmailView doc={doc} brand={brand} tall={250} label={name} />
		</Box>
		<Flex align='center' gap={2} p={3} justify='space-between'>
			<Box minW={0}>
				<Text fontSize='13.5px' fontWeight='600' lineClamp={1}>
					{name}
				</Text>
				{note && (
					<Text fontSize='12px' color='fg.muted' lineClamp={1}>
						{note}
					</Text>
				)}
			</Box>
			{children}
		</Flex>
	</Flex>
);

export const GRID = 'repeat(auto-fill, minmax(230px, 1fr))';
export default EmailCard;
