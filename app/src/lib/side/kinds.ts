/**
 * One icon for each kind of reading (Lucide, ISC licence), always shown with
 * its word (`KIND_WORDS` in sentences.ts), and the icons of the three other
 * voices and of the bar's controls.
 */
import type { Component } from 'svelte';
import BadgeCheck from '@lucide/svelte/icons/badge-check';
import BookOpen from '@lucide/svelte/icons/book-open';
import FlaskConical from '@lucide/svelte/icons/flask-conical';
import Puzzle from '@lucide/svelte/icons/puzzle';
import Boxes from '@lucide/svelte/icons/boxes';
import Tag from '@lucide/svelte/icons/tag';
import Pin from '@lucide/svelte/icons/pin';
import Flag from '@lucide/svelte/icons/flag';
import Hand from '@lucide/svelte/icons/hand';
import CornerDownRight from '@lucide/svelte/icons/corner-down-right';
import PackageOpen from '@lucide/svelte/icons/package-open';
import Target from '@lucide/svelte/icons/target';
import Replace from '@lucide/svelte/icons/replace';
import KeyRound from '@lucide/svelte/icons/key-round';
import SquareCheckBig from '@lucide/svelte/icons/square-check-big';
import Contrast from '@lucide/svelte/icons/contrast';
import Zap from '@lucide/svelte/icons/zap';
import GitFork from '@lucide/svelte/icons/git-fork';
import Signpost from '@lucide/svelte/icons/signpost';
import GitBranch from '@lucide/svelte/icons/git-branch';
import Repeat from '@lucide/svelte/icons/repeat';
import Equal from '@lucide/svelte/icons/equal';
import Cpu from '@lucide/svelte/icons/cpu';
import Quote from '@lucide/svelte/icons/quote';
import Shrink from '@lucide/svelte/icons/shrink';
import CircleDashed from '@lucide/svelte/icons/circle-dashed';
import Footprints from '@lucide/svelte/icons/footprints';
import SquareTerminal from '@lucide/svelte/icons/square-terminal';
import MessageSquareText from '@lucide/svelte/icons/message-square-text';
import FileText from '@lucide/svelte/icons/file-text';
import Layers from '@lucide/svelte/icons/layers';
import Braces from '@lucide/svelte/icons/braces';
import Scale from '@lucide/svelte/icons/scale';
import Link from '@lucide/svelte/icons/link';
import type { ReadKind } from '#lib/reading/sentences.js';

export const KIND_ICONS: Record<ReadKind, Component> = {
	theorem: BadgeCheck,
	field: Braces,
	law: Scale,
	definition: BookOpen,
	alias: Link,
	example: FlaskConical,
	instance: Puzzle,
	type: Boxes,
	declaration: FileText,
	define: Tag,
	fact: Pin,
	claim: Flag,
	take: Hand,
	suppose: CornerDownRight,
	from: PackageOpen,
	choose: Target,
	rewrite: Replace,
	by: KeyRound,
	conclusion: SquareCheckBig,
	opposite: Contrast,
	contradiction: Zap,
	cases: GitFork,
	side: Signpost,
	part: GitBranch,
	induction: Repeat,
	calculation: Equal,
	checks: Cpu,
	restate: Quote,
	enough: Shrink,
	unproved: CircleDashed,
	step: Footprints,
	command: SquareTerminal,
	comment: MessageSquareText,
	moduleDoc: FileText,
	doc: MessageSquareText,
	unread: CircleDashed,
	other: Layers
};
