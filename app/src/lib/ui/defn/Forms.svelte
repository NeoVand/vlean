<!--
	A type and its forms (design/not-a-proof.md): one line per constructor, its
	name as Lean has it, its arguments as slots with their types (a name only
	where Lean has one). A slot of the type itself carries the dot: where
	induction on the type gets its claims and a function on it may call itself.
	A type that is a proposition shows each form as what it states. Forms
	without arguments flow as one list.
-->
<script lang="ts">
	import { WORDS, type Form, type Forms } from '#lib/derive/index.js';
	import Formula from '../Formula.svelte';
	import Name from '../Name.svelte';
	import Shape from '../Shape.svelte';

	interface Props {
		forms: Forms;
		/** The type's name, as the page shows it. */
		name: string;
		small?: boolean;
		cap?: number;
		/** A form's page, when it has one: its name leads there. */
		href?: (full: string) => string | null;
	}

	let { forms, name, small = false, cap = small ? 8 : 16, href = () => null }: Props = $props();

	let all = $state(false);
	const shown = $derived(
		all || forms.forms.length <= cap + 2 ? forms.forms : forms.forms.slice(0, cap)
	);
	/** No form takes anything: the forms are names, one list. */
	const bare = $derived(!forms.prop && forms.forms.every((f) => f.slots.length === 0));
	/** How one is written: Lean's print, exactly when it differs from the plain application (round 9b). */
	const written = (f: Form): boolean => !!f.written;
</script>

{#snippet ctor(full: string, short: string)}
	{@const h = href(full)}
	{#if h}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the caller -->
		<a class="ctor-link" href={h}>
			<code data-box="chip" class="ctor"><Name name={short} /></code>
		</a>
	{:else}
		<code data-box="chip" class="ctor"><Name name={short} /></code>
	{/if}
{/snippet}

<div class={['forms', small && 'small']}>
	{#if bare}
		<ul class="bare" aria-label={WORDS.defn.formsLabel(name)}>
			{#each shown as f (f.name)}
				<li>{@render ctor(f.name, f.short)}</li>
			{/each}
		</ul>
	{:else}
		<ul class="list" aria-label={WORDS.defn.formsLabel(name)}>
			{#each shown as f (f.name)}
				<li class="form line">
					{@render ctor(f.name, f.short)}
					{#if forms.prop && f.statement}
						<span class="stmt">
							<Shape statement={f.statement.text} skeleton={f.statement.skeleton} bare small />
						</span>
					{:else}
						<span class="slots">
							{#each f.slots as s, i (i)}
								<span
									class={['slot', s.implicit && 'implicit', s.condition && 'condition']}
									data-box="tag"
									title={s.recursive ? WORDS.defn.ofItself(name) : undefined}
								>
									<Formula
										f={s.name ? { text: `${s.name} : ${s.type.text}` } : s.type}
									/>{#if s.recursive}<span class="dot" aria-hidden="true"></span><span class="sr">
											({WORDS.defn.ofItself(name)})
										</span>{/if}
								</span>
							{/each}
						</span>
						{#if !small && written(f)}
							<span class="written">
								<span class="w">{WORDS.defn.writtenAs}</span>
								<Formula f={f.written!} />
							</span>
						{/if}
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if shown.length < forms.forms.length}
		<button class="more" onclick={() => (all = true)}>{WORDS.showAll(forms.forms.length)}</button>
	{/if}
</div>

<style>
	.forms {
		font-family: var(--serif);
		font-size: 1.05rem;
		line-height: 28px;
	}
	.small {
		font-size: 0.95rem;
		line-height: 24px;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.bare {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-8);
	}
	.list {
		display: grid;
		gap: var(--s-12);
	}
	.small .list {
		gap: var(--s-8);
	}
	.form {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-6) var(--s-12);
	}
	.ctor {
		background: var(--surface);
		border-color: var(--hairline-strong);
		color: var(--ink);
	}
	.ctor-link {
		text-decoration: none;
	}
	.ctor-link:hover .ctor {
		border-color: var(--ink-3);
	}
	.ctor-link:focus-visible {
		outline: 2px solid var(--violet);
		outline-offset: 2px;
		border-radius: 3px;
	}
	.stmt {
		flex: 1;
		min-width: 12rem;
	}
	.slots {
		display: inline-flex;
		flex-wrap: wrap;
		gap: var(--s-6);
	}
	/* a slot: a tag (app.css, data-box); its dot under its middle, as a call's */
	.slot {
		position: relative;
		background: var(--surface);
		border-color: var(--hairline-strong);
		color: var(--ink);
	}
	.slot.implicit {
		color: var(--ink-3);
		border-style: dashed;
	}
	.slot.condition {
		background: var(--coral-bg);
		border-color: var(--coral);
	}
	.dot {
		position: absolute;
		left: calc(50% - 3px);
		bottom: -4px;
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--violet);
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.written {
		display: inline-flex;
		align-items: baseline;
		gap: var(--s-6);
		font-size: 0.9em;
		color: var(--ink-2);
	}
	.w {
		font-style: italic;
		color: var(--ink-3);
	}
	.more {
		margin-top: var(--s-8);
		border: 0;
		background: none;
		padding: 0;
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-3);
		text-decoration: underline dotted;
		text-underline-offset: 3px;
		cursor: pointer;
	}
	.more:hover {
		color: var(--ink);
		text-decoration-style: solid;
	}
</style>
