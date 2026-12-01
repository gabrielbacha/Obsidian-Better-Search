// A small, made-up vault for README and website screenshots. The notes are
// original text written for this fixture; none comes from a real vault.

const book = (author, sections) =>
	`---\ntags: [books]\nauthor: ${author}\n---\n` +
	sections.map(([heading, body]) => `## ${heading}\n\n${body}\n`).join('\n');

export const DEMO_VAULT = {
	'Books/Deep Work by Cal Newport.md': book('Cal Newport', [
		['Core idea', 'Deep work is focused, uninterrupted effort on a demanding task. It produces more value per hour than shallow work, and it is getting rarer as chat and email fill the day.'],
		['Rules', '- Work deeply: schedule blocks and protect them.\n- Embrace boredom: stop reaching for the phone in every pause.\n- Quit social media that does not serve a core goal.\n- Drain the shallows: batch email and meetings.'],
		['Rituals', 'Pick a place, a start time and a clear end. Decide in advance how you will measure the session, for example words written or problems solved.'],
		['My takeaways', 'Two deep work blocks of 90 minutes each morning beat a full day of half attention. Shut down at a fixed time and write tomorrow\'s plan before leaving.'],
	]),
	'Books/Atomic Habits by James Clear.md': book('James Clear', [
		['Core idea', 'Small habits compound. A one percent improvement each day matters more than one big change, because systems beat goals.'],
		['Four laws', '1. Make it obvious.\n2. Make it attractive.\n3. Make it easy.\n4. Make it satisfying.'],
		['Habit stacking', 'Attach a new habit to one you already do: "After I pour my coffee, I will write one sentence." Habit stacking turns an existing routine into a cue.'],
		['Identity', 'Every action is a vote for the person you want to become. Focus on who you want to be, not only on what you want to achieve.'],
	]),
	'Books/Thinking, Fast and Slow by Daniel Kahneman.md': book('Daniel Kahneman', [
		['Two systems', 'System 1 is fast, automatic and intuitive. System 2 is slow, effortful and deliberate. Most errors come from System 1 answering a question System 2 should handle.'],
		['Biases', '- Anchoring: the first number sticks.\n- Availability: vivid examples feel common.\n- Loss aversion: losses hurt about twice as much as equal gains.'],
		['Planning fallacy', 'We underestimate how long projects take. Use the outside view: how long did similar projects take?'],
	]),
	'Books/The Lean Startup by Eric Ries.md': book('Eric Ries', [
		['Build, measure, learn', 'Ship a minimum viable product, measure how real customers use it, and learn whether to persevere or pivot.'],
		['Validated learning', 'Progress is measured by what you learn about customers, not by features shipped.'],
		['Innovation accounting', 'Pick metrics that show cause and effect, such as cohort retention, instead of vanity metrics like total sign-ups.'],
	]),
	'Books/Never Split the Difference by Chris Voss.md': book('Chris Voss', [
		['Tactical empathy', 'Understand the other side\'s feelings and say them out loud. Labeling an emotion ("It seems like you are worried about the timeline") lowers its intensity.'],
		['Mirroring', 'Repeat the last three words the other person said, as a question. It keeps them talking and builds rapport.'],
		['Accusation audit', 'List every negative thing they could say about you, and say it first.'],
		['Calibrated questions', 'Ask "how" and "what" questions: "How am I supposed to do that?" makes the other side solve your problem.'],
	]),
	'Books/Antifragile by Nassim Taleb.md': book('Nassim Nicholas Taleb', [
		['Core idea', 'Some things gain from disorder. Fragile things break under stress, robust things resist it, antifragile things get stronger.'],
		['Via negativa', 'Improve by removing: fewer bad habits, fewer dependencies, less debt.'],
		['Barbell strategy', 'Combine extreme safety with small, high-upside bets, and avoid the fragile middle.'],
	]),
	'Books/The Psychology of Money by Morgan Housel.md': book('Morgan Housel', [
		['Core idea', 'Doing well with money depends more on behavior than on intelligence.'],
		['Room for error', 'Save more than the plan says. A margin of safety lets compounding run for decades.'],
		['Enough', 'The hardest financial skill is getting the goalpost to stop moving.'],
	]),
	'Projects/Website redesign/Website redesign - plan.md': '# Website redesign\n\n## Goals\n\n- Clearer homepage message\n- Faster pages: under one second on mobile\n- One sign-up form instead of three\n\n## Timeline\n\nDesign review on 3 November, copy by 17 November, launch in the first week of December.\n\n## Risks\n\nThe planning fallacy applies: similar redesigns took six weeks, not four.\n',
	'Projects/Website redesign/Homepage copy drafts.md': '# Homepage copy drafts\n\n## Version A\n\nTools that help you focus on deep work.\n\n## Version B\n\nSmall apps for calmer, more focused days.\n\n## Feedback\n\nVersion B tested better in customer interviews. People liked "calmer" more than "productive".\n',
	'Projects/Podcast launch/Podcast launch checklist.md': '# Podcast launch checklist\n\n- [x] Pick a name and cover art\n- [x] Record three episodes before launch\n- [ ] Write show notes for each episode\n- [ ] Submit the feed to the directories\n- [ ] Plan guest outreach for the first season\n',
	'Projects/Podcast launch/Guest outreach.md': '# Guest outreach\n\n## Template\n\nKeep the first email short: who you are, why this guest, one concrete topic, and a clear ask.\n\n## Calibrated questions for the call\n\n- What would make this conversation worth your time?\n- How do you usually prepare for interviews?\n',
	'Meetings/2026-11-03 Design review.md': '# Design review, 3 November\n\nAttendees: design, engineering, marketing.\n\n## Decisions\n\n- Keep the dark header.\n- Move pricing into its own page.\n\n## Action items\n\n- [ ] Draft homepage copy (see Homepage copy drafts)\n- [ ] Measure page speed on mobile\n',
	'Meetings/2026-11-10 Quarterly planning.md': '# Quarterly planning, 10 November\n\n## Priorities\n\n1. Website redesign\n2. Podcast launch\n3. Fewer meetings: protect two deep work blocks per person each day\n\n## Metrics\n\nCohort retention and weekly active users, not total sign-ups.\n',
	'Meetings/2026-11-17 Customer interviews.md': '# Customer interviews, 17 November\n\nFive interviews with existing customers.\n\n## What we heard\n\n- People want fewer notifications and more focus.\n- Pricing was unclear on the old site.\n- Two people mentioned habit tracking.\n\n## Next steps\n\nTest homepage Version B with a wider group.\n',
	'Research/Obsidian search alternatives research.md': '# Obsidian search alternatives research\n\n## Options\n\n- Core search: finds notes but sorts them by name.\n- Omnisearch: ranked full-text search.\n- Quick switchers: fast file name matching.\n\n## What good search needs\n\nTypo tolerance, matching scattered letters, ranking by relevance, and a preview of the match.\n',
	'Research/Spaced repetition research.md': '# Spaced repetition research\n\n## Summary\n\nReviewing just before you would forget strengthens memory more than cramming.\n\n## Tools\n\nFlashcard apps schedule reviews automatically. Plain notes need a review habit.\n',
	'Research/Note-taking methods compared.md': '# Note-taking methods compared\n\n## Zettelkasten\n\nShort, linked notes, each with one idea in your own words.\n\n## PARA\n\nProjects, Areas, Resources, Archive: organize by actionability.\n\n## Progressive summarization\n\nBold the key passages, then highlight the best of the bold.\n',
	'Areas/Health/Sleep routine.md': '# Sleep routine\n\n- Same wake-up time every day, also on weekends.\n- No screens in the last hour before bed.\n- Cool, dark room.\n\n## Notes\n\nShort sleep wrecks deep work the next day more than anything else.\n',
	'Areas/Health/Strength training log.md': '# Strength training log\n\n## Program\n\nThree full-body sessions per week. Add weight when all sets feel easy.\n\n## November\n\n- Squat 3x5 at 80 kg\n- Deadlift 1x5 at 110 kg\n- Bench press 3x5 at 62.5 kg\n',
	'Areas/Finance/Index fund strategy.md': '# Index fund strategy\n\n## Plan\n\nBuy a broad, low-cost index fund every month and do not try to time the market.\n\n## Why\n\nCompounding needs time, and room for error keeps you invested through bad years.\n',
	'Areas/Writing/Essay ideas.md': '# Essay ideas\n\n- Why calm software wins\n- Deep work for small teams\n- Habit stacking for writers\n- The case against productivity porn\n',
	'Areas/Writing/Writing habits.md': '# Writing habits\n\n## Daily target\n\n300 words before checking email. Habit stacking: after the first coffee, open the draft.\n\n## Editing\n\nWrite fast, edit slow. Cut every sentence that only sounds good.\n',
	'Daily/2026-11-28.md': '# 28 November\n\n- Two deep work blocks on the redesign plan.\n- Read the chapter on habit stacking again.\n',
	'Daily/2026-11-29.md': '# 29 November\n\n- Recorded podcast episode 3.\n- Customer call: they want calmer notifications.\n',
	'Daily/2026-11-30.md': '# 30 November\n\n- Researched Obsidian search alternatives.\n- Strength training: new squat record.\n',
	'Clippings/How to take smart notes.md': '# How to take smart notes\n\n## Main points\n\n- Write permanent notes in your own words.\n- Link each note to existing notes.\n- Let topics emerge from the links instead of planning them.\n',
	'Clippings/The case for boring technology.md': '# The case for boring technology\n\n## Main points\n\nEvery team has a few innovation tokens. Spend them on what makes the product different, and use proven tools for everything else.\n',
};
