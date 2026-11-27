(function(){
"use strict";
const T = Lab.subject({
  id:'style', title:'Style guides', glyph:'style',
  blurb:'Writing Luau other people (and future you) can read: naming, file order, early returns, small functions, comments, tables, options and tooling.'
});

T({
  id:'sg-naming', title:'Naming conventions', short:'PascalCase · camelCase · UPPER_CASE', sig:'Module / Class / Method · localVariable · CONSTANT_VALUE',
  ex:{code:`
local Players = game:GetService("Players")      -- services: PascalCase, same as the service

local MAX_LIVES = 3                              -- constants: UPPER_SNAKE_CASE
local Lives = {}                                 -- module / class tables: PascalCase

function Lives.GetRemaining(player: Player): number   -- public functions: PascalCase
    local livesLost = player:GetAttribute("LivesLost") or 0   -- locals: camelCase
    return MAX_LIVES - livesLost
end

local function isOutOfLives(remaining: number): boolean  -- private helpers: camelCase
    return remaining <= 0
end

print(MAX_LIVES, isOutOfLives(0), typeof(Players))`,
  steps:[
    [1, 'Services are named exactly like the service, so search finds them.'],
    [3, 'Constants shout, so you notice when something "never changes".', {MAX_LIVES:'3'}],
    [4, 'Things you <b>require</b> or <b>construct</b> (modules, classes) are PascalCase.', {Lives:'{ }'}],
    [6, 'Public functions are PascalCase, like Roblox\'s own API (<code>GetChildren</code>). Locals are camelCase.'],
    [11, 'Private helpers are camelCase. Booleans read as questions: <code>isX</code>, <code>hasX</code>, <code>canX</code>.'],
    [15, '', null, '3 true Instance'],
  ]},
  body:`<p>The convention most Roblox teams use, close to the <b>Roblox Lua Style Guide</b>:</p>
<ul><li><b>PascalCase</b>: services, modules, classes, public methods, types, Instance names.</li>
<li><b>camelCase</b>: local variables, parameters, private functions.</li>
<li><b>UPPER_SNAKE_CASE</b>: constants.</li>
<li><code>_leadingUnderscore</code>: internal fields, and unused parameters (<code>_dt</code>).</li></ul>
<p>Which one you pick matters far less than everyone picking the same one. Write it down.</p>`,
  uses:[`<b>Team projects</b> and open-source modules.`,
        `<b>Reading Roblox APIs</b>: the same casing tells you what kind of thing a name is.`],
  gotchas:[`Avoid abbreviations nobody else knows (<code>plrDtMgr</code>). Autocomplete makes long names cheap.`,
           `Don't shadow globals or built-ins with locals (<code>local table = {}</code>, <code>local type = "fire"</code>).`]
});

T({
  id:'sg-order', title:'File order', short:'requires → constants → types → state → functions → return', sig:'a predictable top-to-bottom layout',
  ex:{code:`
--!strict
-- Shop: buying and selling items.

-- 1. Services and requires
local ReplicatedStorage = game:GetService("ReplicatedStorage")

-- 2. Constants
local SELL_RATE = 0.5

-- 3. Types
export type Offer = { itemId: string, price: number }

-- 4. Module table and private state
local Shop = {}
local offers: { [string]: Offer } = {}

-- 5. Private helpers, then public functions
local function sellPrice(offer: Offer): number
    return math.floor(offer.price * SELL_RATE)
end

function Shop.AddOffer(offer: Offer)
    offers[offer.itemId] = offer
end

function Shop.SellValue(itemId: string): number
    return sellPrice(offers[itemId])
end

-- 6. Return
Shop.AddOffer({ itemId = "sword", price = 99 })
print(Shop.SellValue("sword"), ReplicatedStorage.Name)
return Shop`,
  steps:[
    [1, 'Mode line and a one-line description of the file\'s job.'],
    [5, 'Everything this file depends on, visible at a glance.'],
    [8, 'Tunables near the top so they\'re easy to find.', {SELL_RATE:'0.5'}],
    [11, 'Types next, since functions below use them.'],
    [14, 'The module table and its private state.', {Shop:'{ }', offers:'{ }'}],
    [18, 'Helpers before the functions that call them.'],
    [31, 'Try it.', {offers:'{ sword = { itemId = "sword", price = 99 } }'}],
    [32, '', null, '49 ReplicatedStorage'],
    [33, 'The return is always the last line.'],
  ]},
  body:`<p>When every module is laid out the same way, you stop reading files and start <b>scanning</b> them. You know where dependencies, tunables and the public API are before you look.</p>
<p>A common order: mode line and description, services and requires, constants, types, module table and state, private helpers, public functions, return.</p>`,
  uses:[`<b>Every ModuleScript</b> in a project.`,
        `<b>Code review</b>: misplaced sections stand out immediately.`],
  gotchas:[`In real projects the demo lines (30–31) wouldn't be in the module. They're here so the example prints something.`]
});

T({
  id:'sg-early', title:'Early returns over nesting', short:'guard clauses keep code flat', sig:'if not ok then return end',
  ex:[{name:'before', code:`
local function TryOpenChest(player, chest)
    if player then
        if chest.locked == false then
            if player.keys > 0 then
                player.keys -= 1
                return "opened"
            else
                return "no key"
            end
        else
            return "locked"
        end
    end
    return "no player"
end

print(TryOpenChest({ keys = 1 }, { locked = false }))`,
  steps:[
    [2, 'Each condition pushes the real work one level deeper.'],
    [5, 'The actual action is buried four levels in…'],
    [8, '…and each <code>else</code> is far from the <code>if</code> it belongs to.'],
    [17, '', null, 'opened'],
  ]},
  {name:'after', code:`
local function TryOpenChest(player, chest)
    if not player then return "no player" end
    if chest.locked then return "locked" end
    if player.keys <= 0 then return "no key" end

    player.keys -= 1
    return "opened"
end

print(TryOpenChest({ keys = 1 }, { locked = false }))`,
  steps:[
    [2, 'Each problem is dealt with and dismissed at the top.'],
    [4, 'Each reason to stop sits right next to its message.'],
    [6, 'The happy path reads straight down, with no indentation.'],
    [10, 'Same behaviour, half the lines.', null, 'opened'],
  ]}],
  body:`<p>Deep nesting makes you hold every condition in your head to understand the line you're on. <b>Guard clauses</b> handle each failure case at the top and return. What's left is the main path, written flat.</p>
<p>Luau's <code>continue</code> does the same inside loops: <code>if not valid then continue end</code>.</p>`,
  uses:[`<b>Remote handlers</b>: validate and bail out, then act.`,
        `<b>Any function</b> with more than two levels of <code>if</code>.`],
  gotchas:[`Functions that must always clean up should use the pcall-and-cleanup pattern (Errors › cleanup) rather than many early returns.`]
});

T({
  id:'sg-small', title:'Small functions with one job', short:'name the steps', sig:'a function you can describe without "and"',
  ex:[{name:'before', code:`
local function EndRound(players)
    local best, bestScore = nil, -1
    for _, p in players do
        if p.score > bestScore then best, bestScore = p, p.score end
    end
    for _, p in players do
        p.coins += if p == best then 100 else 10
    end
    for _, p in players do p.score = 0 end
    return best.name
end

print(EndRound({ { name = "Ana", score = 5, coins = 0 }, { name = "Bo", score = 9, coins = 0 } }))`,
  steps:[
    [1, 'One function: find a winner <b>and</b> pay rewards <b>and</b> reset scores.'],
    [3, 'You have to read each loop to learn what it\'s for.'],
    [13, '', null, 'Bo'],
  ]},
  {name:'after', code:`
local function FindWinner(players)
    local best = players[1]
    for _, p in players do
        if p.score > best.score then best = p end
    end
    return best
end

local function PayRewards(players, winner)
    for _, p in players do p.coins += if p == winner then 100 else 10 end
end

local function ResetScores(players)
    for _, p in players do p.score = 0 end
end

local function EndRound(players)
    local winner = FindWinner(players)
    PayRewards(players, winner)
    ResetScores(players)
    return winner.name
end

print(EndRound({ { name = "Ana", score = 5, coins = 0 }, { name = "Bo", score = 9, coins = 0 } }))`,
  steps:[
    [1, 'Each step gets a name that says what it does.'],
    [17, 'The top-level function now reads like the design document.'],
    [18, '', {winner:'{ name = "Bo", score = 9 }'}],
    [24, 'Each piece can now be tested, reused and changed on its own.', null, 'Bo'],
  ]}],
  body:`<p>If you can't describe a function without the word "and", it's probably several functions. Splitting them gives each step a <b>name</b>, and names are the cheapest documentation there is.</p>
<p>Small functions are easier to test, easier to reuse, and easier to change without breaking something next to them.</p>`,
  uses:[`<b>Round logic, purchases, spawning</b>: any multi-step procedure.`],
  gotchas:[`Don't split so far that the reader has to jump through ten one-line functions. Split at steps that mean something.`]
});

T({
  id:'sg-comments', title:'Comments that explain why', short:'code says what, comments say why', sig:'-- Why this number / why this order / what would break',
  ex:[{name:'noisy', code:`
-- set x to 0.15
local x = 0.15
-- loop over parts
for i = 1, 3 do
    -- add x to i
    print(i + x)
end`,
  steps:[
    [1, 'This comment repeats the code. It adds nothing and goes stale when the value changes.'],
    [2, 'And <code>x</code> says nothing about <b>what</b> 0.15 is.', {x:'0.15'}],
    [6, '', null, ['1.15', '2.15', '3.15']],
  ]},
  {name:'useful', code:`
-- Characters snap to the floor if they're within this many studs.
-- Lower than 0.1 makes them jitter on slopes; higher than 0.2 lets them float.
local FLOOR_SNAP_DISTANCE = 0.15

for step = 1, 3 do
    print(step + FLOOR_SNAP_DISTANCE)
end`,
  steps:[
    [1, 'The name now carries the "what"…'],
    [2, '…so the comment can carry what the code can\'t: <b>why</b> this value, and what breaks if it changes.', {FLOOR_SNAP_DISTANCE:'0.15'}],
    [6, '', null, ['1.15', '2.15', '3.15']],
  ]}],
  body:`<p>Good names make most "what" comments unnecessary. Spend comments on what code <b>can't</b> say:</p>
<ul><li><b>Why</b> a value or approach was chosen.</li><li><b>What would break</b> if someone changed it.</li><li><b>Links</b> to the bug, the design note or the Roblox quirk you worked around.</li></ul>
<p>A short header comment at the top of each module saying what the module is for is always worth it.</p>`,
  uses:[`<b>Magic numbers</b>, workarounds, ordering requirements.`,
        `<b>Public APIs</b>: a line on what each function returns and when it can fail.`],
  gotchas:[`Commented-out code rots. Delete it; version control remembers.`,
           `<code>-- TODO</code> without a name or reason never gets done. Add who and why.`]
});

T({
  id:'sg-tables', title:'Formatting tables and calls', short:'one item per line, trailing commas', sig:'{\n    a = 1,\n    b = 2,\n}',
  ex:{code:`
local spawnSettings = {
    RespawnTime = 5,
    ForceField = true,
    StartingItems = { "Sword", "Bandage" },
    Teams = {
        Red = { Color = "Bright red", Max = 8 },
        Blue = { Color = "Bright blue", Max = 8 },
    },
}

print(spawnSettings.Teams.Red.Max, #spawnSettings.StartingItems)`,
  steps:[
    [1, 'Long tables: one entry per line, indented one level.'],
    [4, 'Short lists can stay on one line.'],
    [7, 'A <b>trailing comma</b> on every line means adding an entry later is a one-line diff, with no editing of the line above.'],
    [11, '', null, '8 2'],
  ]},
  body:`<p>Formatting arguments are a waste of everyone's time. Use a formatter (<b>StyLua</b>) and let it decide. The defaults most Roblox projects use:</p>
<ul><li>Tabs for indentation, a line width of about 120.</li><li>Tables and argument lists that don't fit go one item per line, with trailing commas.</li><li>Double quotes for strings.</li></ul>
<p>Commit a <code>stylua.toml</code> so every editor formats the same way.</p>`,
  uses:[`<b>Config tables, item definitions, UI layouts</b>: anything long and edited often.`],
  gotchas:[`Aligning <code>=</code> signs into columns looks nice until one long key forces you to re-align twenty lines. Formatters don't do it, and you shouldn't either.`]
});

T({
  id:'sg-options', title:'Options tables over boolean arguments', short:'Spawn(pos, { shielded = true })', sig:'function F(required, options: { flag: boolean? }?)',
  ex:[{name:'boolean soup', code:`
local function Spawn(name, shielded, silent, boss)
    return \`{name} shield={tostring(shielded)} silent={tostring(silent)} boss={tostring(boss)}\`
end

print(Spawn("Orc", true, false, true))`,
  steps:[
    [5, 'What do <code>true, false, true</code> mean? You have to open the function to find out, and swapping two is a silent bug.', null, 'Orc shield=true silent=false boss=true'],
  ]},
  {name:'options table', code:`
type SpawnOptions = { shielded: boolean?, silent: boolean?, boss: boolean? }

local function Spawn(name: string, options: SpawnOptions?)
    local o = options or {}
    return \`{name} shield={tostring(o.shielded == true)} boss={tostring(o.boss == true)}\`
end

print(Spawn("Orc", { boss = true, shielded = true }))
print(Spawn("Rat"))`,
  steps:[
    [1, 'Optional settings get names and types.'],
    [4, 'Missing options become an empty table, so every flag defaults to off.'],
    [8, 'The call site explains itself, order doesn\'t matter, and typos are type errors.', null, 'Orc shield=true boss=true'],
    [9, '', null, 'Rat shield=false boss=false'],
  ]}],
  body:`<p>Positional boolean arguments make call sites unreadable: <code>Spawn("Orc", true, false, true)</code>. Once a function has more than one optional flag, take an <b>options table</b> instead.</p>
<p>It also lets you add new options later without touching any existing call.</p>`,
  uses:[`<b>Spawning, tweening, UI creation</b>: anything with many optional settings.`],
  gotchas:[`Keep required arguments positional and first. Options are for things with sensible defaults.`]
});

T({
  id:'sg-strings', title:'Building strings', short:'`interpolation` · string.format · table.concat', sig:'`{name} has {coins} coins`',
  ex:{code:`
local name, coins, ratio = "Ana", 1250, 0.4567

print("Player " .. name .. " has " .. coins .. " coins")
print(\`Player {name} has {coins} coins\`)
print(string.format("%s: %d coins, %.1f%% done", name, coins, ratio * 100))

local parts = {}
for i = 1, 3 do table.insert(parts, "slot" .. i) end
print(table.concat(parts, ", "))`,
  steps:[
    [1, '', {name:'"Ana"', coins:'1250', ratio:'0.4567'}],
    [3, '<code>..</code> works but gets noisy, and errors if a value is nil or a boolean.', null, 'Player Ana has 1250 coins'],
    [4, '<b>Interpolation</b> with backticks reads like the result. Values go through <code>tostring</code> automatically.', null, 'Player Ana has 1250 coins'],
    [5, '<code>string.format</code> when you need control over number formatting.', null, 'Ana: 1250 coins, 45.7% done'],
    [8, 'Collect pieces in a table…', {parts:'{ "slot1", "slot2", "slot3" }'}],
    [9, '…and join once. Much cheaper than <code>..</code> in a loop.', null, 'slot1, slot2, slot3'],
  ]},
  body:`<p>Three tools, three jobs:</p>
<ul><li><b>Backtick interpolation</b> (<code>\`{x}\`</code>): the default for readable messages.</li>
<li><b><code>string.format</code></b>: fixed decimals, padding, percentages.</li>
<li><b><code>table.concat</code></b>: building a string from many pieces, especially in loops.</li></ul>`,
  uses:[`<b>UI text, logs, chat messages</b>.`,
        `<b>Leaderboards</b> with padded columns via <code>%-12s</code>.`],
  gotchas:[`Interpolation can't contain a backtick or <code>{</code> without escaping (<code>\\{</code>).`,
           `<code>s = s .. piece</code> in a long loop copies the whole string each time.`]
});

T({
  id:'sg-tooling', title:'Let tools enforce the style', short:'StyLua · Selene · --!strict', sig:'stylua src && selene src',
  ex:{code:`
--!strict
local function Total(prices: { number }): number
    local total = 0
    for _, price in prices do
        local total = total + price   -- selene: shadowing
    end
    return total
end

print(Total({ 5, 10 }))`,
  steps:[
    [2, 'A function that should add up prices.'],
    [5, 'Bug: <code>local total</code> makes a <b>new</b> variable inside the loop that hides the outer one. The outer <code>total</code> never changes.'],
    [10, 'It quietly returns 0. Selene flags this line as <code>shadowing</code> before you ever run it.', null, '0'],
  ]},
  body:`<p>Humans shouldn't argue about style or hunt for this class of bug. Three tools do it automatically:</p>
<ul><li><b>StyLua</b>: formats every file the same way.</li><li><b>Selene</b>: a linter that catches shadowing, unused variables, suspicious comparisons and deprecated APIs.</li><li><b>Luau's type checker</b> (<code>--!strict</code>): catches type errors, typos and nil mistakes.</li></ul>
<p>Run them in your editor on save, and in CI on every push so nothing unformatted or failing gets merged.</p>`,
  uses:[`<b>Every Rojo project</b>: add <code>stylua.toml</code> and <code>selene.toml</code> at the root.`,
        `<b>GitHub Actions</b> that fail the build on lint errors.`],
  gotchas:[`Shadowing is sometimes intentional. Selene lets you silence one line with <code>-- selene: allow(shadowing)</code>.`,
           `Turning on <code>--!strict</code> in an old project shows lots of errors at once. Enable it file by file.`]
});
})();
