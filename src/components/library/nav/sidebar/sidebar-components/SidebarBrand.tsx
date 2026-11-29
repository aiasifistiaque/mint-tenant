import { FC } from 'react';
import { Flex, Stack, Text } from '@chakra-ui/react';
import { MintMark } from '../../../ui/AuthFrame';
import { CAPS } from '@/theme/tones';
import { useWorkspace } from '../../../tenant/useWorkspace';

/**
 * The top of the sidebar and the phone drawer, like the website's header: the
 * MINT mark and a name in small spaced capitals. Inside a project that's the
 * project's name with MINT smaller on the line under it; outside one, the
 * organization's name.
 */
const SidebarBrand: FC<{ title?: string }> = ({ title }) => {
	const { project } = useWorkspace();
	const projectName = project?.name;

	const color = {
		color: 'sidebar.headerText.light !important',
		_dark: { color: 'sidebar.headerText.dark !important' },
	};

	return (
		<Flex
			align='center'
			gap={2.5}
			minW={0}>
			<MintMark size={22} />
			{projectName ? (
				<Stack
					gap='1px'
					minW={0}>
					<Text
						as='span'
						{...CAPS}
						fontSize='12.5px !important'
						lineHeight='1.2'
						{...color}
						truncate>
						{projectName}
					</Text>
					<Text
						as='span'
						{...CAPS}
						fontSize='9px !important'
						lineHeight='1.2'
						opacity={0.6}
						{...color}>
						MINT
					</Text>
				</Stack>
			) : (
				<Text
					as='span'
					{...CAPS}
					fontSize='12.5px !important'
					{...color}
					truncate>
					{title}
				</Text>
			)}
		</Flex>
	);
};

export default SidebarBrand;
