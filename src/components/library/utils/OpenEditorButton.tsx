'use client';

import { FC } from 'react';
import NextLink from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Button } from '@chakra-ui/react';
import { FilePenLine } from 'lucide-react';
import { writePath } from '../config/lib/constants/panel';
import { stackOf, withQuery } from '../functions/recordStack';

/** "Open editor" on a rich-text field's panel: the field in the full-page editor (RichTextEditorPage). */
const OpenEditorButton: FC<{ route: string; id?: string; field: string }> = ({ route, id, field }) => {
	const pathname = usePathname();
	const params = useSearchParams();
	if (!route || !id || !field) return null;
	// On the record's own page: the filters it was opened under, so the editor's way back keeps them.
	const stack = pathname?.endsWith(`/${id}`) ? stackOf(params) : '';
	return (
		<Button
			asChild
			size='xs'
			variant='ghost'
			color='fg.muted'>
			<NextLink href={withQuery(writePath(route, id, field), stack)}>
				<FilePenLine size={14} />
				Open editor
			</NextLink>
		</Button>
	);
};

export default OpenEditorButton;
