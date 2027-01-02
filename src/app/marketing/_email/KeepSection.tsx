'use client';

import { FC, useEffect, useState } from 'react';
import { Box, Button } from '@chakra-ui/react';
import { Bookmark } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogFooter, DialogHeader, DiscardButton } from '@/components/library';
import { styles } from '@/components/library/config';
import { useKeepEmailSectionMutation } from '@/components/library/store/services/marketingApi';
import { Note, ok } from '../_components/ui';
import { errorText } from '../_lib/format';
import { rowName } from './blocks';
import { Words } from './controls';
import type { Row } from './types';

/** A section kept to use again: in this project, by everyone who writes its emails. */
const KeepSection: FC<{ row: Row | null; onClose: () => void }> = ({ row, onClose }) => {
	const [name, setName] = useState('');
	const [keep, keeping] = useKeepEmailSectionMutation();
	const [error, setError] = useState('');
	useEffect(() => {
		setError('');
		if (row) setName(rowName(row));
	}, [row]);
	const save = async () => {
		setError('');
		try {
			await keep({ name: name.trim(), row: row! }).unwrap();
			ok('Saved', 'It’s under Sections, in every email.');
			onClose();
		} catch (e) {
			setError(errorText(e));
		}
	};
	return (
		<Dialog isOpen={!!row} onClose={onClose} size='sm' forceModal>
			<DialogHeader divider icon={<Bookmark size={17} strokeWidth={1.75} />} description='Use it again in any email. Changing it there doesn’t change the others.'>
				Save this section
			</DialogHeader>
			<DialogCloseButton />
			<DialogBody>
				<Words label='Name' value={name} max={80} placeholder='Eid offer' onChange={v => setName(v || '')} />
				{error && (
					<Box mt={3}>
						<Note tone='error'>{error}</Note>
					</Box>
				)}
			</DialogBody>
			<DialogFooter>
				<DiscardButton onClick={onClose}>Cancel</DiscardButton>
				<Button {...(styles.MODAL_BUTTON as any)} disabled={!name.trim()} loading={keeping.isLoading} onClick={save}>
					Save
				</Button>
			</DialogFooter>
		</Dialog>
	);
};

export default KeepSection;
