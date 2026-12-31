'use client';

import { FC, useDeferredValue, useEffect, useState } from 'react';
import { Box, Button, Checkbox, Flex, Image, Input, Skeleton, Text } from '@chakra-ui/react';
import { ShoppingBag } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogFooter, DialogHeader, DiscardButton } from '@/components/library';
import { styles } from '@/components/library/config';
import { ErrorState } from '@/components/library/cl';
import { useGetEmailProductsQuery } from '@/components/library/store/services/marketingApi';
import { errorText, plural } from '../_lib/format';
import { Note } from '../_components/ui';
import type { Product } from './types';

/** Products from the store for a products block, with their picture, price and page (backend docs/marketing/EMAIL_SMS.md ES-12). */
const ProductPicker: FC<{ open: boolean; room: number; onClose: () => void; onPick: (items: Product[]) => void }> = ({ open, room, onClose, onPick }) => {
	const [search, setSearch] = useState('');
	const [picked, setPicked] = useState<Product[]>([]);
	const { currentData: data, isFetching, error, refetch } = useGetEmailProductsQuery(useDeferredValue(search.trim()), { skip: !open });
	useEffect(() => {
		if (open) setPicked([]);
	}, [open]);
	const has = (p: Product) => picked.some(x => x.record === p.record);
	return (
		<Dialog isOpen={open} onClose={onClose} size='md' forceModal>
			<DialogHeader divider icon={<ShoppingBag size={17} strokeWidth={1.75} />} description='Their picture, name and price come along as they are today.'>
				Choose products
			</DialogHeader>
			<DialogCloseButton />
			<DialogBody>
				<Flex direction='column' gap={3} minH='300px'>
					<Input size='sm' aria-label='Search products' placeholder='Search by name or SKU' value={search} onChange={e => setSearch(e.target.value)} />
					{data && !data.address && <Note>People can’t open these products from the email yet. Add your product page’s address in Templates, Brand, and new ones will link to it.</Note>}
					{error ? (
						<ErrorState error={error} message={errorText(error)} onRetry={refetch} />
					) : !data ? (
						<Skeleton h='200px' />
					) : !data.doc.length ? (
						<Text fontSize='13px' color='fg.muted' py={8} textAlign='center'>
							{search ? 'No product on sale has this name.' : 'There are no products on sale yet.'}
						</Text>
					) : (
						<Flex direction='column' opacity={isFetching ? 0.6 : 1}>
							{data.doc.map(p => (
								<Checkbox.Root key={p.record} checked={has(p)} disabled={!has(p) && picked.length >= room} onCheckedChange={() => setPicked(was => (has(p) ? was.filter(x => x.record !== p.record) : [...was, p]))} py={2} borderBottomWidth='1px' borderColor='border.muted' alignItems='center' gap={3}>
									<Checkbox.HiddenInput />
									<Checkbox.Control />
									{p.image ? <Image src={p.image} alt='' boxSize='40px' objectFit='cover' borderRadius='md' /> : <Box boxSize='40px' bg='bg.muted' borderRadius='md' flexShrink={0} />}
									<Checkbox.Label flex={1} minW={0}>
										<Text fontSize='13px' lineClamp={1}>
											{p.title}
										</Text>
										<Text fontSize='12px' color='fg.muted'>
											{p.price}{' '}
											{p.was && (
												<Text as='s' color='fg.muted'>
													{p.was}
												</Text>
											)}
										</Text>
									</Checkbox.Label>
								</Checkbox.Root>
							))}
						</Flex>
					)}
				</Flex>
			</DialogBody>
			<DialogFooter>
				<DiscardButton onClick={onClose}>Cancel</DiscardButton>
				<Button
					{...(styles.MODAL_BUTTON as any)}
					disabled={!picked.length}
					onClick={() => {
						onPick(picked);
						onClose();
					}}>
					{picked.length ? `Add ${plural(picked.length, 'product')}` : 'Add'}
				</Button>
			</DialogFooter>
		</Dialog>
	);
};

export default ProductPicker;
