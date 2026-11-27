(function(){
"use strict";
const T = Lab.subject({
  id:'types', title:'Type system', glyph:'types',
  blurb:'Getting the type checker on your side: modes, annotations, optionals, table shapes, unions, refinement, function types, generics and casts.'
});

T({
  id:'ty-modes', title:'Checking modes', short:'--!strict · --!nonstrict · --!nocheck', sig:'--!strict on line 1',
  ex:{code:`
--!strict
local function Heal(amount: number): number
    return math.min(100, 50 + amount)
end

print(Heal(30))
-- print(Heal("30"))  -- strict: TypeError: Type 'string' could not be converted into 'number'

local data = { coins = 10 }
-- print(data.coin)   -- strict: Key 'coin' not found in table '{ coins: number }'
print(data.coins)`,
  steps:[
    [1, 'The first line picks the mode. <b>strict</b> checks everything it can infer and requires types where it can\'t.'],
    [6, 'A correct call runs as normal.', null, '80'],
    [7, 'Passing a string would be underlined in Studio before you press Play, instead of failing (or silently working) at runtime.'],
    [10, 'Typos in field names are caught too: the checker knows <code>data</code> only has <code>coins</code>.'],
    [11, '', null, '10'],
  ]},
  body:`<p>Luau checks types <b>without changing how the code runs</b>. Types are erased at runtime, so they cost nothing in speed. Each file picks a mode on its first line:</p>
<ul><li><code>--!nocheck</code>: no checking.</li><li><code>--!nonstrict</code> (default): checks what it's sure about, and unknown things become <code>any</code>.</li><li><code>--!strict</code>: infers as much as possible and reports anything it can't prove safe.</li></ul>
<p>Strict mode turns a whole class of runtime bugs (typos, nil access, wrong argument order) into red underlines while you type.</p>`,
  uses:[`<b>Every new file</b>: start strict, it's easiest from day one.`,
        `<b>Shared modules and libraries</b> where callers rely on the API.`],
  gotchas:[`Type errors don't stop the game running. They're warnings in Script Analysis, so keep that window open or run <code>luau-lsp</code> in CI.`,
           `Roblox is rolling out a newer type solver. Some messages and edge cases differ between old and new.`]
});

T({
  id:'ty-annotate', title:'Annotations', short:'name: Type  ·  (): Return', sig:'local x: number = 0   ·   function F(a: string, b: number?): boolean',
  ex:{code:`
--!strict
local speed: number = 16
local title: string = "Knight"
local alive: boolean = true

local function Describe(name: string, level: number): string
    return \`{name} (lv {level})\`
end

local function Split(full: string): (string, string)
    local first, rest = full:match("^(%S+)%s*(.*)$")
    return first or "", rest or ""
end

print(Describe(title, 5))
print(Split("Sir Lancelot du Lac"))
print(speed, alive)`,
  steps:[
    [2, 'Annotate a local with <code>: Type</code>. Usually optional: Luau would infer <code>number</code> from 16 anyway.', {speed:'16', title:'"Knight"', alive:'true'}],
    [6, 'Parameters and return types are where annotations matter most. They\'re the contract callers rely on.'],
    [10, 'Multiple return values are written as a list in brackets.'],
    [15, '', null, 'Knight (lv 5)'],
    [16, '', null, 'Sir Lancelot du Lac'],
    [17, '', null, '16 true'],
  ]},
  body:`<p>Type annotations use <code>name: Type</code> for variables and parameters, and <code>): Type</code> after the parameter list for return values. Built-in types include <code>number</code>, <code>string</code>, <code>boolean</code>, <code>nil</code>, <code>any</code>, <code>unknown</code>, <code>never</code>, <code>thread</code>, <code>buffer</code>, and every Roblox class (<code>Part</code>, <code>Player</code>…).</p>
<p>Rule of thumb: annotate <b>function boundaries</b> (parameters and returns) and let inference handle locals.</p>`,
  uses:[`<b>Public module functions</b>: the annotation is the documentation.`,
        `<b>Empty tables and nil starts</b>, where inference has nothing to go on: <code>local target: Model? = nil</code>.`],
  gotchas:[`<code>Split</code> printing "Sir Lancelot du Lac" is two values: <code>"Sir"</code> and <code>"Lancelot du Lac"</code>, printed with a space between.`,
           `<code>any</code> switches checking off for that value, and it spreads. Prefer <code>unknown</code> and refine it (later topic).`]
});

T({
  id:'ty-optional', title:'Optional values and nil', short:'T? = T | nil', sig:'local target: Player? = FindTarget()',
  ex:{code:`
--!strict
local scores: { [string]: number } = { Ana = 12 }

local function Lookup(name: string): number?
    return scores[name]
end

local s = Lookup("Bo")
-- print(s + 1)            -- type error: Value of type 'number?' could be nil
if s then
    print(s + 1)
else
    print("no score")
end
print((Lookup("Ana") or 0) + 1)`,
  steps:[
    [4, '<code>number?</code> means "a number, or nil". The return type admits the key might be missing.'],
    [8, '', {s:'nil'}],
    [9, 'Using <code>s</code> straight away is an error: the checker knows it might be nil.'],
    [10, 'Inside <code>if s then</code>, the checker <b>narrows</b> <code>s</code> to plain <code>number</code>.'],
    [13, '', null, 'no score'],
    [15, '<code>or 0</code> gives a default and makes the type a plain number again.', null, '13'],
  ]},
  body:`<p>Most runtime errors in Luau are "attempt to … a nil value". Optional types make "might be nil" <b>part of the type</b> (<code>T?</code>), and strict mode won't let you use the value until you've handled the nil case.</p>
<p>Handle it with <code>if x then</code>, an early return, <code>x or default</code>, or <code>assert(x)</code> when nil really would be a bug.</p>`,
  uses:[`<b>FindFirstChild</b>, dictionary lookups, <code>GetPlayerFromCharacter</code>: everything that can come back empty.`,
        `<b>Fields that start unset</b>, such as a current target or an active tween.`],
  gotchas:[`<code>x or default</code> also replaces <code>false</code>. For an optional boolean use <code>if x == nil then x = default end</code>.`,
           `Refinement only lasts until something might change the value, such as a function call that could reassign a field.`]
});

T({
  id:'ty-tables', title:'Table shapes', short:'{ field: T } · { T } · { [K]: V }', sig:'type Item = { id: string, count: number }',
  ex:{code:`
--!strict
type Item = { id: string, count: number, tags: { string } }
type Inventory = { [string]: Item }

local bag: Inventory = {}
bag.sword = { id = "sword", count = 1, tags = { "melee", "iron" } }
-- bag.bow = { id = "bow" }   -- type error: missing 'count' and 'tags'

for key, item in bag do
    print(key, item.count, item.tags[1])
end`,
  steps:[
    [2, 'A <b>record</b> type: named fields with their own types. <code>{ string }</code> is an <b>array</b> of strings.'],
    [3, 'A <b>dictionary</b> type: any string key maps to an Item.'],
    [5, '', {bag:'{ }'}],
    [6, 'The value is checked field by field against <code>Item</code>.', {bag:'{ sword = { id, count = 1, tags = { "melee", "iron" } } }'}],
    [7, 'Leaving out required fields is caught.'],
    [9, 'The loop variables are typed too: <code>key: string</code>, <code>item: Item</code>.', {key:'"sword"'}],
    [10, '', null, 'sword 1 melee'],
  ]},
  body:`<p>Three table shapes cover almost everything:</p>
<ul><li><b>Records</b> <code>{ name: string, hp: number }</code>: known fields.</li><li><b>Arrays</b> <code>{ T }</code>: a list of one type.</li><li><b>Dictionaries</b> <code>{ [K]: V }</code>: keys of one type, values of another.</li></ul>
<p>Give shapes names with <code>type Name = …</code> and reuse them. They're documentation the checker enforces.</p>`,
  uses:[`<b>Save data schemas</b>, <b>remote payloads</b>, <b>config definitions</b>.`],
  gotchas:[`Records are <b>sealed</b> once declared. Adding an undeclared field later is an error in strict mode, so declare optional ones as <code>field: T?</code>.`,
           `Indexing an array (<code>tags[1]</code>) is typed as <code>string</code>, not <code>string?</code>, even though it could be out of range.`]
});

T({
  id:'ty-unions', title:'Unions and literal types', short:'"idle" | "run" · A | B', sig:'type State = "Idle" | "Chasing" | "Dead"',
  ex:{code:`
--!strict
type State = "Idle" | "Chasing" | "Dead"
type Reward = { kind: "coins", amount: number } | { kind: "item", id: string }

local state: State = "Idle"
-- state = "Runing"          -- type error: "Runing" is not a State

local function Describe(r: Reward): string
    if r.kind == "coins" then
        return \`{r.amount} coins\`
    else
        return \`item {r.id}\`
    end
end

print(state, Describe({ kind = "coins", amount = 50 }), Describe({ kind = "item", id = "hat" }))`,
  steps:[
    [2, '<b>Literal</b> (singleton) types: only these exact strings are allowed. It works like an enum.'],
    [3, 'A <b>tagged union</b>: each variant has a <code>kind</code> field with a different literal value.'],
    [5, '', {state:'"Idle"'}],
    [6, 'Misspellings become type errors, not silent bugs.'],
    [9, 'Checking the tag <b>narrows</b> the type. Here <code>r</code> is the coins variant, so <code>r.amount</code> is allowed.'],
    [12, 'In the <code>else</code> branch it must be the item variant, so <code>r.id</code> is allowed.'],
    [16, '', null, 'Idle 50 coins item hat'],
  ]},
  body:`<p>A <b>union</b> <code>A | B</code> means "either type". Combined with <b>literal types</b> (<code>"Idle"</code>, <code>true</code>), unions model states and variants precisely.</p>
<p><b>Tagged unions</b> are the most useful form: every variant has a shared tag field, and checking it tells the checker which variant you have. This is how to type messages, rewards, events and anything else that comes in several shapes.</p>`,
  uses:[`<b>State names</b> for state machines.`,
        `<b>Network messages</b>: <code>{ type: "Buy", item: string } | { type: "Sell", slot: number }</code>.`],
  gotchas:[`Unions of plain tables without a tag can't be told apart easily. Add a tag field.`,
           `Long string unions are worth keeping in a shared Types module so client and server agree.`]
});

T({
  id:'ty-refine', title:'Refinement: narrowing unknown', short:'typeof(x) == "string" · x:IsA()', sig:'if typeof(v) == "number" then ... v is number here ... end',
  ex:{code:`
--!strict
local function Clean(value: unknown): string
    if typeof(value) == "number" then
        return \`number {value * 2}\`
    elseif typeof(value) == "string" then
        return \`text "{value:upper()}"\`
    elseif typeof(value) == "table" then
        return "a table"
    end
    return "something else"
end

print(Clean(21))
print(Clean("hi"))
print(Clean(true))`,
  steps:[
    [2, '<code>unknown</code> means "could be anything, and you must check before using it". It\'s the safe opposite of <code>any</code>.'],
    [13, '', {value:'21'}],
    [3, 'After this check, inside the branch, <code>value</code> is a <code>number</code>, so <code>* 2</code> is allowed.'],
    [13, '', null, 'number 42'],
    [6, 'Here it\'s a <code>string</code>, so string methods are allowed.', {value:'"hi"'}],
    [14, '', null, 'text "HI"'],
    [15, 'Nothing matched.', {value:'true'}, 'something else'],
  ]},
  body:`<p>The checker <b>narrows</b> a value's type inside a branch that tests it. It understands:</p>
<ul><li><code>typeof(x) == "…"</code> and <code>type(x) == "…"</code></li><li><code>x ~= nil</code>, <code>if x then</code>, <code>assert(x)</code></li><li><code>x:IsA("BasePart")</code> for Instances</li><li>comparisons against literal values (<code>x.kind == "coins"</code>)</li></ul>
<p>Use <code>unknown</code> for data you don't control (remote arguments, decoded JSON) and refine it step by step. The type then <b>proves</b> you validated it.</p>`,
  uses:[`<b>Remote handlers</b>: parameters typed <code>unknown</code>, refined before use.`,
        `<b>Decoding saves</b> and HTTP JSON.`],
  gotchas:[`Use <code>typeof</code> rather than <code>type</code> for Roblox values: <code>type(part)</code> is <code>"userdata"</code>, <code>typeof(part)</code> is <code>"Instance"</code>.`]
});

T({
  id:'ty-functions', title:'Function types', short:'(number, string) -> boolean', sig:'type Callback = (player: Player, amount: number) -> ()',
  ex:{code:`
--!strict
type Validator = (value: number) -> (boolean, string?)

local rules: { Validator } = {
    function(v) return v >= 0, "must not be negative" end,
    function(v) return v % 1 == 0, "must be whole" end,
}

local function Check(value: number): string
    for _, rule in rules do
        local ok, reason = rule(value)
        if not ok then return reason or "invalid" end
    end
    return "ok"
end

print(Check(5), Check(-2), Check(1.5))`,
  steps:[
    [2, 'A <b>function type</b>: what it takes and what it returns. <code>()</code> would mean "returns nothing".'],
    [4, 'A list of functions that all match it. The checker infers <code>v: number</code> inside each one from the type.', {rules:'{ fn, fn }'}],
    [11, 'Calling a typed function: the results are typed <code>boolean</code> and <code>string?</code>.'],
    [17, '5 passes both rules. −2 fails the first. 1.5 fails the second.', null, 'ok must not be negative must be whole'],
  ]},
  body:`<p>Functions are values, so they have types: <code>(params) -&gt; returns</code>. Name parameters in the type for readability (<code>(player: Player) -&gt; ()</code>).</p>
<p>Function types are how you type callbacks, event handlers, strategies and middleware. When a function literal is passed where a function type is expected, its parameters are inferred, so there's no need to annotate them twice.</p>`,
  uses:[`<b>Signals</b>: <code>Connect: (self, handler: (T) -&gt; ()) -&gt; Connection</code>.`,
        `<b>Strategy tables</b>, validators and middleware chains.`],
  gotchas:[`<code>() -&gt; ()</code> and <code>(...any) -&gt; ...any</code> are very different. The second turns checking off for callers.`]
});

T({
  id:'ty-generics', title:'Generic functions', short:'function F<T>(x: T): T', sig:'local function First<T>(list: { T }): T?',
  ex:{code:`
--!strict
local function Filter<T>(list: { T }, keep: (T) -> boolean): { T }
    local out = {}
    for _, item in list do
        if keep(item) then table.insert(out, item) end
    end
    return out
end

local damages = Filter({ 4, 18, 9, 30 }, function(n) return n > 10 end)
local names = Filter({ "Ana", "Bo", "Cyd" }, function(s) return #s == 3 end)

print(#damages, damages[1], names[2])`,
  steps:[
    [2, '<code>&lt;T&gt;</code> declares a <b>type parameter</b>. Whatever T is for the list, it\'s the same for the callback and the result.'],
    [10, 'Here T is <code>number</code>. The checker knows <code>n</code> is a number and <code>damages</code> is <code>{ number }</code>.', {damages:'{ 18, 30 }'}],
    [11, 'Here T is <code>string</code>. Same function, fully typed.', {names:'{ "Ana", "Cyd" }'}],
    [13, '', null, '2 18 Cyd'],
  ]},
  body:`<p><b>Generics</b> let one function work for many types without losing type information. Without them you'd write <code>{ any }</code> and every caller would get <code>any</code> back.</p>
<p>Luau infers the type parameters from the arguments, so call sites stay clean.</p>`,
  uses:[`<b>Utility libraries</b>: Map, Filter, Find, Shuffle, Retry.`,
        `<b>Containers</b>: queues, pools and caches (see Advanced types for generic classes).`,
        `<b>Signals</b> typed by their payload.`],
  gotchas:[`Inside a generic function you can't do number things to a <code>T</code>. The checker only knows what every possible T has in common.`]
});

T({
  id:'ty-export', title:'Sharing types between modules', short:'export type · Module.Type', sig:'export type Item = {...}   ·   local Types = require(path) ; x: Types.Item',
  ex:{code:`
--!strict
-- Types.luau (shared)
export type ItemId = string
export type Item = { id: ItemId, name: string, price: number }

-- In another module you would write:
--   local Types = require(ReplicatedStorage.Shared.Types)
--   local function Price(item: Types.Item): number

local function Price(item: Item): number
    return item.price
end

local sword: Item = { id = "sword", name = "Iron Sword", price = 120 }
print(Price(sword))`,
  steps:[
    [3, '<code>export type</code> makes a type visible to modules that require this one.'],
    [6, 'Other files reach it through the module: <code>Types.Item</code>.'],
    [14, 'In this single-file demo it\'s used directly.', {sword:'{ id = "sword", name = "Iron Sword", price = 120 }'}],
    [15, '', null, '120'],
  ]},
  body:`<p>Put types that several systems agree on (items, save data, remote payloads) in a <b>shared Types module</b> and <code>export</code> them. The module can return an empty table; the types are what matters.</p>
<p>A class module usually exports its own instance type (<code>export type Enemy = …</code>), so callers can write <code>Enemy.Enemy</code>.</p>`,
  uses:[`<b>Client/server contracts</b>: both sides import the same payload types.`,
        `<b>Save schemas</b> in one place.`],
  gotchas:[`A types module that requires game modules creates cycles. Keep it dependency-free.`,
           `<code>typeof(require(path))</code> gives you the type of a whole module when you need it.`]
});

T({
  id:'ty-casts', title:'Casts, any and when to use them', short:'value :: Type', sig:'(x :: any) :: Part',
  ex:{code:`
--!strict
local config: { [string]: unknown } = { maxPlayers = 12, mode = "teams" }

-- local n: number = config.maxPlayers   -- type error: unknown is not number
local n = config.maxPlayers :: number
print(n + 1)

local maybe = config.mode
if typeof(maybe) == "string" then
    print(maybe:upper())
end`,
  steps:[
    [2, 'Values typed <code>unknown</code>, as if from a decoded save.', {config:'{ maxPlayers = 12, mode = "teams" }'}],
    [4, 'Assigning <code>unknown</code> to a <code>number</code> isn\'t allowed.'],
    [5, '<code>:: number</code> is a <b>cast</b>: "trust me, it\'s a number". The checker stops complaining. Nothing is checked at runtime.', {n:'12'}],
    [6, '', null, '13'],
    [9, 'The safer alternative: <b>refine</b> instead of cast. If it\'s wrong, the code just skips the branch.', {maybe:'"teams"'}],
    [10, '', null, 'TEAMS'],
  ]},
  body:`<p>A <b>cast</b> (<code>expr :: Type</code>) overrides what the checker believes. It's sometimes needed: <code>setmetatable</code> tricks, values from <code>FindFirstChild</code> you know the class of, or working around a checker limitation.</p>
<p>But a cast is a promise with no runtime check behind it. If it's wrong, you get the same crash you'd get without types. Prefer refinement (<code>if typeof…</code>, <code>:IsA</code>, <code>assert</code>) whenever the value could actually be wrong.</p>`,
  uses:[`<b>Typed class constructors</b>: <code>setmetatable({} :: Fields, Class)</code>.`,
        `<b>Escape hatch</b>: <code>(x :: any)</code> to silence a checker false positive, with a comment explaining why.`],
  gotchas:[`Casts only work between related types. Unrelated casts need to go through <code>any</code> first: <code>(x :: any) :: Part</code>, which is a red flag in review.`,
           `Grep for <code>:: any</code> now and then. Each one is a hole in your safety net.`]
});
})();
