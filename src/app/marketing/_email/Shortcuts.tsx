'use client';

import { FC } from 'react';
import { Box, Button, Flex, Kbd, Text } from '@chakra-ui/react';
import { Keyboard } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogFooter, DialogHeader } from '@/components/library';
import { styles } from '@/components/library/config';

const Shortcuts: FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
	const cmd = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
	const alt = cmd === '⌘' ? '⌥' : 'Alt';
	const KEYS: [string[], string][] = [
		[['/'], 'On an empty line: add something here'],
		[[cmd, 'Z'], 'Undo'],
		[[cmd, '⇧', 'Z'], 'Redo'],
		[[cmd, 'C'], 'Copy the block or section'],
		[[cmd, 'X'], 'Cut it'],
		[[cmd, 'V'], 'Paste it, in another email too, or a picture'],
		[[cmd, 'D'], 'One more of it'],
		[[alt, '↑'], 'Move it up'],
		[[alt, '↓'], 'Move it down'],
		[['Delete'], 'Delete it'],
		[['Esc'], 'Out of the words, then out of the block'],
	];
	return (
		<Dialog isOpen={open} onClose={onClose} size='sm' forceModal>
			<DialogHeader divider icon={<Keyboard size={17} strokeWidth={1.75} />}>
				Keyboard shortcuts
			</DialogHeader>
			<DialogCloseButton />
			<DialogBody>
				<Flex direction='column' gap={2.5}>
					{KEYS.map(([keys, what]) => (
						<Flex key={what} justify='space-between' gap={4} align='center'>
							<Text fontSize='13px'>{what}</Text>
							<Box whiteSpace='nowrap'>
								{keys.map(k => (
									<Kbd key={k} size='sm' ml={1}>
										{k}
									</Kbd>
								))}
							</Box>
						</Flex>
					))}
				</Flex>
			</DialogBody>
			<DialogFooter>
				<Button {...(styles.MODAL_BUTTON as any)} onClick={onClose}>
					Close
				</Button>
			</DialogFooter>
		</Dialog>
	);
};

export default Shortcuts;
