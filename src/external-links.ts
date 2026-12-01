export const WEBSITE_URL = 'https://mindfulapps.xyz/better-search/?utm_source=obsidian_app&utm_medium=referral&utm_campaign=obsidian_assets&utm_content=better_search_settings';
export const FEATURE_REQUEST_URL = 'https://github.com/gabrielbacha/Obsidian-Better-Search/issues/new?template=feature_request.yml';
export const BUG_REPORT_URL = 'https://github.com/gabrielbacha/Obsidian-Better-Search/issues/new?template=bug_report.yml';
export const MORE_PLUGINS_URL = 'https://mindfulapps.xyz/obsidian/?utm_source=obsidian_app&utm_medium=referral&utm_campaign=obsidian_assets';
export const GITHUB_REPO_URL = 'https://github.com/gabrielbacha/Obsidian-Better-Search';

export const ABOUT_AND_FEEDBACK = {
	heading: 'About and feedback',
	name: 'Better Search by Mindful Apps',
	description: 'Explore more tools at mindfulapps.xyz.',
	websiteLabel: 'Visit website',
	morePluginsLabel: 'More plugins',
	featureRequestLabel: 'Request a feature',
	bugReportLabel: 'Report a bug',
	starLabel: 'Star on GitHub',
} as const;

export interface CompanionToolLink {
	readonly name: string;
	readonly description: string;
	readonly label: string;
	readonly url: string;
}

export const COMPANION_TOOLS: readonly CompanionToolLink[] = [
	{
		name: 'Folder Toolkit',
		description: 'Color, hide, and temporarily focus folders in the file explorer.',
		label: 'Open in Obsidian',
		url: 'obsidian://show-plugin?id=folder-toolkit',
	},
	{
		name: 'Prose Toolkit',
		description: 'Navigate, format, and extract sentences and highlights without leaving your note.',
		label: 'Open in Obsidian',
		url: 'obsidian://show-plugin?id=prose-toolkit',
	},
	{
		name: 'Bases Visuals',
		description: 'Add Notion-style pill colors and conditional formatting to Base tables.',
		label: 'Open in Obsidian',
		url: 'obsidian://show-plugin?id=bases-pill-colors',
	},
];
