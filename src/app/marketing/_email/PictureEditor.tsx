'use client';

import { FC, KeyboardEvent, PointerEvent, useEffect, useRef, useState } from 'react';
import { Box, Button, Flex, Skeleton, Text } from '@chakra-ui/react';
import { Crop, FlipHorizontal2, RotateCw } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogFooter, DialogHeader, DiscardButton } from '@/components/library';
import { styles } from '@/components/library/config';
import GuideLink from '@/components/library/tenant/GuideLink';
import { Note } from '../_components/ui';
import { errorText } from '../_lib/format';
import { usePictures } from './pictures';

/** Cut, turn and flip a picture (backend docs/marketing/EMAIL_SMS.md §23). The cut is made on the server, as a new picture; the one it came from stays. */

type Rect = { x: number; y: number; width: number; height: number };
const WHOLE: Rect = { x: 0, y: 0, width: 1, height: 1 };
const SHAPES: [string, number][] = [
	['Any shape', 0],
	['Square', 1],
	['Photo 4:3', 4 / 3],
	['Wide 16:9', 16 / 9],
	['Banner 3:1', 3],
	['Tall 4:5', 4 / 5],
];
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const LEAST = 0.05;

/** The largest part of that shape, in the middle. `of`: the picture's own width ÷ height. */
const fitting = (shape: number, of: number): Rect => {
	if (!shape) return WHOLE;
	const width = Math.min(1, shape / of);
	const height = Math.min(1, of / shape);
	return { x: (1 - width) / 2, y: (1 - height) / 2, width, height };
};

const PictureEditor: FC<{ src: string | null; onClose: () => void; onDone: (url: string) => void }> = ({ src, onClose, onDone }) => {
	const canvas = useRef<HTMLCanvasElement>(null);
	const [image, setImage] = useState<HTMLImageElement | null>(null);
	const [broken, setBroken] = useState(false);
	const [turn, setTurn] = useState(0);
	const [flip, setFlip] = useState(false);
	const [shape, setShape] = useState(0);
	const [crop, setCrop] = useState<Rect>(WHOLE);
	const [error, setError] = useState('');
	const { busy, changed } = usePictures();
	const held = useRef<{ x: number; y: number; from: Rect; corner: string } | null>(null);

	useEffect(() => {
		setImage(null);
		setBroken(false);
		setTurn(0);
		setFlip(false);
		setShape(0);
		setCrop(WHOLE);
		setError('');
		if (!src) return;
		const img = new Image();
		let here = true;
		img.onload = () => here && setImage(img);
		img.onerror = () => here && setBroken(true);
		img.src = src;
		return () => {
			here = false;
		};
	}, [src]);

	const side = turn % 180 !== 0;
	const w = image ? (side ? image.naturalHeight : image.naturalWidth) : 1;
	const h = image ? (side ? image.naturalWidth : image.naturalHeight) : 1;
	const scale = Math.min(1, 560 / w, 360 / h);
	const size = { width: Math.round(w * scale), height: Math.round(h * scale) };

	useEffect(() => {
		const ctx = canvas.current?.getContext('2d');
		if (!ctx || !image) return;
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.clearRect(0, 0, w, h);
		// Turned, then flipped, as the server does it: the last one done is the first one said.
		if (flip) ctx.transform(-1, 0, 0, 1, w, 0);
		ctx.translate(w / 2, h / 2);
		ctx.rotate((turn * Math.PI) / 180);
		ctx.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);
	}, [image, turn, flip, w, h]);

	const shaped = (next: number, width = w, height = h) => {
		setShape(next);
		setCrop(fitting(next, width / height));
	};
	const down = (corner: string) => (e: PointerEvent<HTMLElement>) => {
		e.preventDefault();
		e.stopPropagation();
		e.currentTarget.setPointerCapture(e.pointerId);
		held.current = { x: e.clientX, y: e.clientY, from: crop, corner };
	};
	const drag = (e: PointerEvent) => {
		const at = held.current;
		const box = canvas.current?.getBoundingClientRect();
		if (!at || !box) return;
		setCrop(changedBy(at.from, at.corner, (e.clientX - at.x) / box.width, (e.clientY - at.y) / box.height));
	};
	const changedBy = (from: Rect, corner: string, dx: number, dy: number): Rect => {
		if (!corner) return { ...from, x: clamp(from.x + dx, 0, 1 - from.width), y: clamp(from.y + dy, 0, 1 - from.height) };
		const west = corner.includes('w');
		const north = corner.includes('n');
		const right = from.x + from.width;
		const bottom = from.y + from.height;
		let width = clamp(from.width + (west ? -dx : dx), LEAST, west ? right : 1 - from.x);
		let height = clamp(from.height + (north ? -dy : dy), LEAST, north ? bottom : 1 - from.y);
		if (shape) {
			// The shape in shares of this picture.
			const k = shape / (w / h);
			if (width / height > k) width = height * k;
			else height = width / k;
		}
		return { x: west ? right - width : from.x, y: north ? bottom - height : from.y, width, height };
	};
	const key = (e: KeyboardEvent) => {
		const by = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key];
		if (!by) return;
		e.preventDefault();
		setCrop(c => changedBy(c, e.shiftKey ? 'se' : '', by[0], by[1]));
	};
	const same = !turn && !flip && crop.width > 0.995 && crop.height > 0.995;
	const save = async () => {
		if (!src || same) return onClose();
		setError('');
		try {
			onDone(await changed(src, { turn, flip, ...(crop.width < 0.995 || crop.height < 0.995 ? { crop } : {}) }));
			onClose();
		} catch (e) {
			setError(errorText(e));
		}
	};
	return (
		<Dialog isOpen={!!src} onClose={onClose} size='lg' forceModal>
			<DialogHeader divider icon={<Crop size={17} strokeWidth={1.75} />} description='Drag the corners to what should show. Your picture stays as it was in the media library.'>
				Edit the picture
			</DialogHeader>
			<DialogCloseButton />
			<DialogBody>
				<Flex gap={1.5} wrap='wrap' align='center' mb={4}>
					{SHAPES.map(([name, value]) => (
						<Button key={name} size='xs' px={2.5} variant={shape === value ? 'solid' : 'outline'} aria-pressed={shape === value} disabled={!image} onClick={() => shaped(value)}>
							{name}
						</Button>
					))}
					<Box flex={1} />
					<Button
						size='xs'
						px={2.5}
						variant='outline'
						disabled={!image}
						onClick={() => {
							// Clockwise as it's seen, flipped or not.
							setTurn(t => (t + (flip ? 270 : 90)) % 360);
							shaped(shape, h, w);
						}}>
						<RotateCw size={13} />
						Turn
					</Button>
					<Button
						size='xs'
						px={2.5}
						variant='outline'
						disabled={!image}
						onClick={() => {
							setFlip(f => !f);
							setCrop(c => ({ ...c, x: 1 - c.x - c.width }));
						}}>
						<FlipHorizontal2 size={13} />
						Flip
					</Button>
				</Flex>
				<Flex justify='center' bg='bg.muted' borderRadius='md' p={4}>
					{broken ? (
						<Text fontSize='13px' py={10}>
							This picture couldn’t be opened.
						</Text>
					) : !image ? (
						<Skeleton h='300px' w='full' />
					) : (
						<Box position='relative' overflow='hidden' maxW='100%' style={{ width: size.width, aspectRatio: `${w} / ${h}` }}>
							<canvas ref={canvas} width={w} height={h} style={{ display: 'block', width: '100%', height: '100%' }} />
							<Box
								position='absolute'
								tabIndex={0}
								role='group'
								aria-label='The part that shows. Arrow keys move it, with Shift they make it bigger or smaller.'
								cursor='move'
								outline='2px solid white'
								boxShadow='0 0 0 9999px rgba(0,0,0,.55)'
								_focusVisible={{ outlineColor: 'blue.400' }}
								style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.width * 100}%`, height: `${crop.height * 100}%`, touchAction: 'none' }}
								onPointerDown={down('')}
								onPointerMove={drag}
								onPointerUp={() => (held.current = null)}
								onKeyDown={key}>
								{['nw', 'ne', 'sw', 'se'].map(c => (
									<Box
										key={c}
										data-corner={c}
										position='absolute'
										boxSize='18px'
										bg='white'
										borderWidth='2px'
										borderColor='blue.500'
										borderRadius='full'
										cursor={c === 'nw' || c === 'se' ? 'nwse-resize' : 'nesw-resize'}
										style={{ [c[0] === 'n' ? 'top' : 'bottom']: -2, [c[1] === 'w' ? 'left' : 'right']: -2, touchAction: 'none' }}
										onPointerDown={down(c)}
										onPointerMove={drag}
										onPointerUp={() => (held.current = null)}
									/>
								))}
							</Box>
						</Box>
					)}
				</Flex>
				<Flex justify='space-between' align='center' mt={2} gap={3}>
					<Text fontSize='12px' color='fg.muted'>
						{image ? `${Math.round(crop.width * w)} × ${Math.round(crop.height * h)} px` : ''}
						{image && crop.width * w < 600 ? '. Small for an email: it may look soft when it’s wide.' : ''}
					</Text>
					<GuideLink section='marketing-designer-pictures' />
				</Flex>
				{error && (
					<Box mt={3}>
						<Note tone='error'>{error}</Note>
					</Box>
				)}
			</DialogBody>
			<DialogFooter>
				<DiscardButton onClick={onClose}>Cancel</DiscardButton>
				<Button {...(styles.MODAL_BUTTON as any)} loading={busy} disabled={!image} onClick={save}>
					Use this
				</Button>
			</DialogFooter>
		</Dialog>
	);
};

export default PictureEditor;
