<!--
	The bar above the page: each control is words, the choice remembered between visits.
	Below 720 pixels it is one row: the way back, and one button that shows the four
	groups in a panel under the bar.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import Columns2 from '@lucide/svelte/icons/columns-2';
	import BookOpenText from '@lucide/svelte/icons/book-open-text';
	import Code from '@lucide/svelte/icons/code';
	import Waypoints from '@lucide/svelte/icons/waypoints';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
	import { S } from '#lib/reading/sentences.js';
	import { prefs, type Level, type Theme, type View } from './prefs.svelte.js';

	const views: { v: View; word: string; icon: typeof Code }[] = [
		{ v: 'side', word: S.viewSide, icon: Columns2 },
		{ v: 'reading', word: S.viewReading, icon: BookOpenText },
		{ v: 'lean', word: S.viewLean, icon: Code },
		{ v: 'picture', word: S.viewPicture, icon: Waypoints }
	];
	const levels: { l: Level; word: string }[] = [
		{ l: 'steps', word: S.levelSteps },
		{ l: 'reasons', word: S.levelReasons },
		{ l: 'all', word: S.levelAll }
	];
	const themes: { t: Theme; word: string }[] = [
		{ t: 'system', word: S.themeSystem },
		{ t: 'light', word: S.themeLight },
		{ t: 'dark', word: S.themeDark }
	];

	/** The panel of settings on a narrow screen; on a wide one the groups are always in the bar. */
	let open = $state(false);
	let bar = $state<HTMLElement>();
	function outside(e: PointerEvent) {
		if (open && bar && !bar.contains(e.target as Node)) open = false;
	}
	function escape(e: KeyboardEvent) {
		if (open && e.key === 'Escape') {
			open = false;
			bar?.querySelector<HTMLElement>('.settings')?.focus();
		}
	}

	/** The bar's height, for the page: a block scrolled to stands below the bar, not under it. */
	function measure(node: HTMLElement) {
		const root = document.documentElement;
		const ro = new ResizeObserver(() =>
			root.style.setProperty('--bar-h', `${node.offsetHeight}px`)
		);
		ro.observe(node);
		return () => {
			ro.disconnect();
			root.style.removeProperty('--bar-h');
		};
	}
</script>

<svelte:window onpointerdown={outside} onkeydown={escape} />

<div class="bar" bind:this={bar} {@attach measure}>
	<a class="home" href={resolve('/')}>
		<ArrowLeft size={15} aria-hidden="true" /><span class="wide">{S.back}</span><span
			class="narrow"
		>
			{S.backShort}
		</span>
	</a>
	<button
		type="button"
		class="settings"
		aria-expanded={open}
		aria-controls="bar-groups"
		aria-label={open ? S.settingsOpen : S.settingsClosed}
		onclick={() => (open = !open)}
	>
		<SlidersHorizontal size={15} aria-hidden="true" />
		{S.settings}
	</button>
	<div class={['groups', open && 'open']} id="bar-groups">
		<div class="group" role="group" aria-label={S.view}>
			<span class="label">{S.view}</span>
			{#each views as x (x.v)}
				{@const I = x.icon}
				<button
					type="button"
					aria-pressed={prefs.view === x.v}
					onclick={() => prefs.chooseView(x.v)}
				>
					<I size={15} aria-hidden="true" />
					{x.word}
				</button>
			{/each}
		</div>
		<div class="group" role="group" aria-label={S.detail}>
			<span class="label">{S.detail}</span>
			{#each levels as x (x.l)}
				<button type="button" aria-pressed={prefs.level === x.l} onclick={() => prefs.choose(x.l)}>
					{x.word}
				</button>
			{/each}
		</div>
		<div class="group" role="group" aria-label={S.symbols}>
			<span class="label">{S.symbols}</span>
			<button type="button" aria-pressed={prefs.typeset} onclick={() => prefs.setTypeset(true)}>
				{S.typeset}
			</button>
			<button type="button" aria-pressed={!prefs.typeset} onclick={() => prefs.setTypeset(false)}>
				{S.asTyped}
			</button>
		</div>
		<div class="group" role="group" aria-label={S.theme}>
			<span class="label">{S.theme}</span>
			{#each themes as x (x.t)}
				<button
					type="button"
					aria-pressed={prefs.theme === x.t}
					onclick={() => prefs.setTheme(x.t)}
				>
					{x.word}
				</button>
			{/each}
		</div>
	</div>
</div>

<style>
	.bar {
		position: sticky;
		top: 0;
		z-index: 5;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1.4rem;
		padding: 0.55rem 1.25rem;
		background: var(--paper);
		border-bottom: var(--line, 1px) solid var(--hairline);
		font-size: 0.84rem;
	}
	.groups {
		display: contents;
	}
	.settings,
	.narrow {
		display: none;
	}
	.home {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		color: var(--ink-2);
		text-decoration: none;
	}
	.home:hover {
		color: var(--ink);
	}
	.group {
		display: inline-flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.25rem;
	}
	.label {
		color: var(--note-ink);
		margin-right: 0.25rem;
	}
	button {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		font: inherit;
		color: var(--ink-2);
		background: none;
		border: var(--line, 1px) solid var(--hairline);
		border-radius: var(--r-small, 4px);
		padding: 0.15rem 0.55rem;
		cursor: pointer;
	}
	button:hover {
		color: var(--ink);
		border-color: var(--hairline-strong);
	}
	button[aria-pressed='true'],
	.settings[aria-expanded='true'] {
		color: var(--ink);
		background: var(--paper-2);
		border-color: var(--hairline-strong);
		font-weight: 600;
	}
	/* a phone: one row of about 44 pixels; the groups in a panel under it, each on its line */
	@media (max-width: 719px) {
		.bar {
			flex-wrap: nowrap;
			justify-content: space-between;
			min-height: 2.75rem;
			box-sizing: border-box;
			padding: 0.4rem 1rem;
		}
		.wide {
			display: none;
		}
		.narrow {
			display: inline;
		}
		.settings {
			display: inline-flex;
			padding: 0.3rem 0.65rem;
		}
		.groups {
			display: none;
		}
		.groups.open {
			display: flex;
			flex-direction: column;
			align-items: flex-start;
			gap: 0.7rem;
			position: absolute;
			top: 100%;
			left: 0;
			right: 0;
			padding: 0.8rem 1rem 1rem;
			background: var(--paper);
			border-bottom: var(--line, 1px) solid var(--hairline-strong);
		}
		.groups.open .label {
			flex-basis: 100%;
		}
	}
</style>
