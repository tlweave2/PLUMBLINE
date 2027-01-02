# Reference: what a complete game plan covers

This is cut down from a real plan that was judged complete (a castle siege game where the player attacks). The plan checker compares a game plan with it for depth, not for subject: a puzzle game or a racing game needs the same level of detail about its own loop, content and look.

## Core loop and why it's fun
One level: scout the castle (tap any tower, wall or gate to see what it does), muster (spend the level's gold on units and drag them into up to 3 waves with an entry point each), siege in real time (call waves, aim the catapult, use 2 or 3 commander powers on cooldowns), take the keep (hold the banner spot for 5 seconds), then camp (spend stars on upgrades). Why it's fun: reading the castle is the game and every castle has a weak side; counters are clear so a loss shows why; timing a ram right after the ballista fires is the skill; breaches are big and loud; a level takes 2 to 4 minutes so one more try is easy.

## Controls
A table of every input by phase: before the battle (tap to scout, buy units, assign waves and entry points) and during it (call next wave, change a wave's target, aim the catapult, use a power, pause, 1x or 2x speed), each with the decision it is for. Works with a mouse or a thumb.

## Content
8 units in a table with cost, job, weakness and the level that unlocks them (Footman 30 gold, cheap bodies, weak to everything in bulk, from the start). 8 defenses with what each does, how you beat it and the level it first appears. 12 named castles in 3 regions, each adding one new idea, with gold and timer per level, and a commander fight at levels 4, 8 and 12 with one trick each. Starting numbers are marked as tuning values.

## Difficulty and tuning
How hard each band of levels should feel (levels 1 to 3 won on the first or second try, 9 to 12 need 3 or more). Easy and Hard with their exact effects. A tuning test in code: every level ships a smart army that must win on Normal and a lazy army (gold spread evenly, one wave at the gate) that must lose from level 4 on; a level that breaks either isn't done.

## Progression and saving
Stars are earned (win, keep half the army, a level goal) and spent on 16 unit upgrades and power slots; the full list costs more than can be earned, so the player picks a style; a free reset. What is saved in the browser, and that bad save data starts fresh without a crash.

## Options
Difficulty, default speed, music and effects volume, screen shake, colourblind team colours, damage numbers, reset progress (asks twice). Each saved and applied after a reload.

## Look and style
The art direction in words: chunky hand-painted storybook, tilted top-down at about 35 degrees, warm palette, thick outlines so units read at phone size, team colours, a silhouette per unit that reads at 32 pixels, a look per region, 3 damage stages on every building, a hit reaction on every hit and a slow-motion beat when a gate breaks. A step right after the greybox fun check where the person picks from 3 style samples (same moment painted 3 ways, HUD included) and then approves finished mockups of the main screens; nothing else is built until they do. How AI art stays in one style: one image tool and version, the approved mockups as style references, a fixed prompt recipe, a palette of 24 to 32 colours that a script snaps every image to, one clean-up script for every asset, a size chart, families made in one batch and checked side by side, animation from cut-out parts in code, a style check script, and an asset log.

## Screens and UI
Every screen in a table with what is on it (title, campaign map, briefing, muster, battle, pause, result, camp, options, how to play, credits). A UI kit in the style sheet: panels in 3 sizes, primary, secondary and danger buttons with normal, pressed, disabled and locked states at 44 px or more on a phone, unit and defense cards, an icon set in the game's style, one display font and one number font with set sizes, a fixed HUD layout that keeps the middle clear, and short motion. Every screen after the look is approved is built only from the kit.

## Sound
Music per part (camp march, a battle track that swells when a wave is called, win and lose stings), an effect per event (marching, arrows, ram thuds that get louder as the gate weakens, oil, crumbling stone), volume sliders, nothing before the first tap, and every source listed in the credits.

## Words and tone
Light and a little funny: each castle commander has a one-line taunt and a defeat line, the battles play straight, tips are short and point at the thing. English, with all text in one file.

## Devices and layout
1280 by 720 on desktop and a phone held sideways at 844 by 390; held upright it asks you to turn the phone; touch and mouse; buttons at least 44 px.

## First use
Level 1 teaches by doing: short pop-up tips point at the wave button and the gate, and at the oil on level 2. A how-to-play page of 4 picture cards, shown once and reachable from Pause. No wall of text.

## Scope
Not building: playing the defender, online play, accounts, anything bought with real money. Region 1 (levels 1 to 4 with menus) is a complete game on its own if it needs to ship sooner.

## Launch
Built as a static page and served from the person's own server at a named address, with the launch step's check hitting the live address.

## How the checker grades
A separate session that never wrote the code plays the built game in a real browser with clicks and taps only, saves screenshots at both sizes and writes a grade file per milestone. Grades from 1 to 10 with pass marks that rise once the look is approved: Functionality (pass 8), Challenge (pass 6, 7 at the end), Game feel (pass 7), Design quality (pass 8), Originality (pass 8), Craft (pass 8), UI (pass 8), Matches mockup (pass 8). It must list at least 3 real problems before it passes anything, a control that does nothing fails Functionality outright, and it checks numbers: 55 fps on desktop, zero console errors in a full level.

## Milestones
25 milestones in 6 phases: prove it's fun with plain shapes (setup, a deterministic battle engine, greybox level 1, a fun check on greybox levels 1 to 3 that the person plays), lock the look (style samples, finished mockups and the style sheet, level 1 in final art), the full rules in the real style, feel and sound, content region by region, and finish (phone pass, speed, a full playthrough). Each has a Done line for the tests and a Tester line for what the checker must see in the running game, and the steps where the person picks or approves say so.
