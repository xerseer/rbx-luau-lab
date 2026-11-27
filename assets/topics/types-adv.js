(function(){
"use strict";
const T = Lab.subject({
  id:'typesadv', title:'Advanced types', glyph:'types', level:'Advanced',
  blurb:'Going further with the checker: generic classes, intersections and overloads, type packs, exhaustive matching, branded IDs, read-only fields and type functions.'
});

T({
  id:'ta-generic-class', title:'Generic classes', short:'Stack<T>', sig:'export type Stack<T> = typeof(setmetatable({} :: { items: { T } }, Stack))',
  ex:{code:`
--!strict
local Stack = {}
Stack.__index = Stack

type StackData<T> = { items: { T } }
export type Stack<T> = typeof(setmetatable({} :: StackData<T>, Stack))

function Stack.new<T>(): Stack<T>
    return setmetatable({ items = {} }, Stack) :: any
end

function Stack.Push<T>(self: Stack<T>, value: T)
    table.insert(self.items, value)
end

function Stack.Pop<T>(self: Stack<T>): T?
    return table.remove(self.items)
end

local undo: Stack<string> = Stack.new()
undo:Push("place wall")
undo:Push("paint red")
print(undo:Pop(), #undo.items)`,
  steps:[
    [5, 'The instance data is generic over <code>T</code>.'],
    [6, 'The exported class type carries <code>T</code> through, so <code>Stack&lt;string&gt;</code> and <code>Stack&lt;Part&gt;</code> are different types.'],
    [12, 'Each method declares its own <code>&lt;T&gt;</code> and takes <code>self: Stack&lt;T&gt;</code>.'],
    [20, 'Choose T at the point of use.', {undo:'Stack<string>{ items = { } }'}],
    [22, '<code>undo:Push(42)</code> would be a type error here.', {undo:'Stack<string>{ items = { "place wall", "paint red" } }'}],
    [23, '<code>Pop</code> returns <code>string?</code>, so callers must handle the empty case.', {undo:'Stack<string>{ items = { "place wall" } }'}, 'paint red 1'],
  ]},
  body:`<p>Containers (stacks, queues, pools, caches, signals) should keep track of what's inside them. A <b>generic class</b> threads a type parameter through the instance type and every method, so <code>Pop</code> on a <code>Stack&lt;Projectile&gt;</code> returns a <code>Projectile?</code>, not <code>any</code>.</p>
<p>The <code>:: any</code> cast in <code>new</code> is a common, contained workaround for the checker not connecting the generic metatable result to <code>Stack&lt;T&gt;</code> by itself.</p>`,
  uses:[`<b>Typed signals</b> (<code>Signal&lt;number&gt;</code>), queues, object pools, LRU caches.`],
  gotchas:[`Generic class typing has improved a lot with the newer solver. Some patterns that needed casts before now infer cleanly.`]
});

T({
  id:'ta-intersect', title:'Intersections and overloads', short:'A & B', sig:'type Overloaded = ((string) -> string) & ((number) -> number)',
  ex:{code:`
--!strict
type Named = { name: string }
type Scored = { score: number }
type Entry = Named & Scored

local function Show(e: Entry): string
    return \`{e.name}: {e.score}\`
end

type Double = ((number) -> number) & ((string) -> string)
local double: Double = function(x: any): any
    if typeof(x) == "number" then return x * 2 end
    return x .. x
end

print(Show({ name = "Ana", score = 40 }))
print(double(21), double("ha"))`,
  steps:[
    [4, '<code>&amp;</code> is an <b>intersection</b>: a value that is both Named and Scored, so it has every field of both.'],
    [16, '', null, 'Ana: 40'],
    [10, 'An intersection of function types describes an <b>overloaded</b> function: number in gives number out, string in gives string out.'],
    [17, 'The checker picks the matching overload, so <code>double(21)</code> is known to be a number.', null, '42 haha'],
  ]},
  body:`<p>Where a union says "one of these", an <b>intersection</b> says "all of these at once". For tables that means combining fields. It's handy for building types out of small reusable pieces.</p>
<p>For functions, an intersection lists several signatures: an <b>overload set</b>. Roblox's own APIs use this heavily.</p>`,
  uses:[`<b>Composing record types</b> from mixins: <code>Damageable &amp; Savable</code>.`,
        `<b>Typing functions</b> that behave differently by argument type.`],
  gotchas:[`Intersecting record types whose fields conflict (one says <code>number</code>, the other <code>string</code>) produces an impossible type.`,
           `Implementing an overload usually needs <code>any</code> inside. Keep that contained to the implementation.`]
});

T({
  id:'ta-packs', title:'Variadics and type packs', short:'...T · (A...) -> (R...)', sig:'local function Wrap<A..., R...>(fn: (A...) -> R...): (A...) -> R...',
  ex:{code:`
--!strict
local function Timed<A..., R...>(label: string, fn: (A...) -> R...): (A...) -> R...
    return function(...: A...): R...
        print("start " .. label)
        return fn(...)
    end
end

local function Add(a: number, b: number): number return a + b end
local function Greet(name: string): (string, number) return "hi " .. name, #name end

local timedAdd = Timed("add", Add)
local timedGreet = Timed("greet", Greet)
print(timedAdd(2, 3))
print(timedGreet("Bo"))`,
  steps:[
    [2, '<code>A...</code> and <code>R...</code> are <b>type packs</b>: "any number of argument types" and "any number of return types". The wrapper keeps them exactly.'],
    [12, '<code>timedAdd</code> is typed <code>(number, number) -&gt; number</code>, the same as Add.', {timedAdd:'(number, number) -> number'}],
    [13, '<code>timedGreet</code> keeps <code>(string) -&gt; (string, number)</code>.', {timedGreet:'(string) -> (string, number)'}],
    [14, '', null, ['start add', '5']],
    [15, '', null, ['start greet', 'hi Bo 2']],
  ]},
  body:`<p>Functions that wrap other functions (timing, logging, retry, memoise, bind) need to keep the wrapped function's <b>exact</b> signature. Type packs (<code>T...</code>) stand for a whole list of types, so the wrapper is as precisely typed as the original.</p>
<p><code>...: number</code> types every value in a plain variadic. <code>...: A...</code> uses a generic pack.</p>`,
  uses:[`<b>Higher-order utilities</b>: Retry, Throttle, Once, Profile.`,
        `<b>Signals</b>: <code>Signal&lt;T...&gt;</code> where Fire and Connect agree on the argument list.`],
  gotchas:[`Packs are matched as a whole. You can't easily say "the first argument, then the rest" except with a normal parameter followed by a pack.`]
});

T({
  id:'ta-exhaustive', title:'Exhaustive matching with never', short:'make forgotten cases a type error', sig:'local _: never = value  -- unreachable unless a case is missing',
  ex:{code:`
--!strict
type Shape =
    { kind: "circle", r: number }
    | { kind: "rect", w: number, h: number }
    | { kind: "tri", b: number, h: number }

local function Area(s: Shape): number
    if s.kind == "circle" then
        return math.pi * s.r ^ 2
    elseif s.kind == "rect" then
        return s.w * s.h
    elseif s.kind == "tri" then
        return s.b * s.h / 2
    else
        local unreachable: never = s
        error("unhandled shape " .. tostring(unreachable))
    end
end

print(Area({ kind = "rect", w = 3, h = 4 }), Area({ kind = "tri", b = 6, h = 2 }))`,
  steps:[
    [2, 'Three variants.'],
    [8, 'Each branch narrows <code>s</code> to one variant.'],
    [14, 'After all three are handled, <code>s</code> has type <code>never</code>: no value can get here.'],
    [15, 'Assigning to a <code>never</code> variable only type-checks if this branch is truly unreachable. Add a fourth shape and forget to handle it, and this line becomes a type error.'],
    [20, '', null, '12 6'],
  ]},
  body:`<p><code>never</code> is the type with no values. After you've narrowed away every variant of a union, what's left is <code>never</code>. Assigning the leftover to a <code>never</code> variable turns "I forgot a case" from a runtime surprise into a compile-time error the moment a new variant is added.</p>`,
  uses:[`<b>Message handlers</b> where new message types get added over time.`,
        `<b>State machines</b> keyed by state names.`],
  gotchas:[`This relies on precise refinement, which the newer type solver handles best.`,
           `Keep the runtime <code>error</code> too. Types don't protect you from bad data arriving at runtime.`]
});

T({
  id:'ta-branded', title:'Branded IDs', short:'UserId vs ItemId, both numbers', sig:'type UserId = number & { __brand: "UserId" }',
  ex:{code:`
--!strict
type UserId = number & { read __brand: "UserId" }
type ItemId = number & { read __brand: "ItemId" }

local function AsUserId(n: number): UserId return n :: any end
local function AsItemId(n: number): ItemId return n :: any end

local function GiveItem(user: UserId, item: ItemId)
    print(\`give item {item} to user {user}\`)
end

local ana = AsUserId(1001)
local sword = AsItemId(7)
GiveItem(ana, sword)
-- GiveItem(sword, ana)   -- type error: ItemId is not a UserId`,
  steps:[
    [2, 'Both IDs are numbers at runtime, but the <b>brand</b> makes them different types to the checker. No real <code>__brand</code> field exists.'],
    [5, 'The only way to make one is through a constructor. Put validation here if you have any.'],
    [12, '', {ana:'1001 (UserId)', sword:'7 (ItemId)'}],
    [14, '', null, 'give item 7 to user 1001'],
    [15, 'Swapping the arguments is now caught, even though both are numbers.'],
  ]},
  body:`<p>Lots of things in games are "just numbers" or "just strings": user IDs, item IDs, asset IDs, slot indexes. Mixing them up type-checks fine and fails at runtime. <b>Branding</b> intersects the base type with a fake tag field, so each kind of ID becomes its own type with zero runtime cost.</p>`,
  uses:[`<b>IDs and handles</b> passed between systems.`,
        `<b>Units</b>: Seconds vs Milliseconds, Studs vs Pixels.`],
  gotchas:[`Brands only exist in types. Values arriving from remotes or saves must be re-validated and re-branded.`,
           `<code>read</code> properties need the newer type solver. On the old solver, write <code>{ __brand: "UserId" }</code>.`]
});

T({
  id:'ta-readonly', title:'Read-only properties', short:'{ read name: T }', sig:'type Config = { read MaxPlayers: number }',
  ex:{code:`
--!strict
type Settings = {
    read MaxPlayers: number,
    read Modes: { string },
    Volume: number,
}

local settings: Settings = table.freeze({
    MaxPlayers = 12,
    Modes = table.freeze({ "teams", "ffa" }),
    Volume = 0.5,
}) :: any

-- settings.MaxPlayers = 30   -- type error: property is read-only
print(settings.MaxPlayers, #settings.Modes)`,
  steps:[
    [3, '<code>read</code> marks a property the type allows reading but not writing.'],
    [5, 'Fields without the modifier stay read-write as far as the checker knows.'],
    [8, '<code>table.freeze</code> enforces it at runtime. The type enforces it in the editor.', {settings:'{ MaxPlayers = 12, Modes = {…}, Volume = 0.5 }  frozen'}],
    [14, 'Writing a read-only field is flagged before it runs.'],
    [15, '', null, '12 2'],
  ]},
  body:`<p>The newer Luau type solver lets each table property be <code>read</code> (read-only) or <code>write</code> (write-only). Read-only properties document "don't touch" and make writes a type error.</p>
<p>Pair it with <code>table.freeze</code> for config and constants. The type stops mistakes at edit time and the freeze stops them at runtime.</p>`,
  uses:[`<b>Config modules</b>, item definitions, anything shared that callers must not edit.`,
        `<b>APIs</b> that hand out internal state for reading only.`],
  gotchas:[`Read/write modifiers need the new type solver. Older Studio builds treat the syntax as an error.`,
           `<code>table.freeze</code>'s own type doesn't make properties read-only automatically, hence the cast in the example.`]
});

T({
  id:'ta-typefn', title:'Type functions', short:'type function Name(t) ... end', sig:'type function Partial(t) ... return newTable end',
  ex:{code:`
--!strict
type function Partial(tbl)
    local result = types.newtable()
    for key, prop in tbl:properties() do
        result:setproperty(key, types.optional(prop.read))
    end
    return result
end

type Profile = { coins: number, level: number, title: string }
type ProfileUpdate = Partial<Profile>

local function Apply(profile: Profile, update: ProfileUpdate)
    for key, value in update :: any do
        (profile :: any)[key] = value
    end
end

local p: Profile = { coins = 10, level = 1, title = "Newbie" }
Apply(p, { coins = 50 })
print(p.coins, p.level, p.title)`,
  steps:[
    [2, 'A <b>type function</b> runs at check time. It receives types as values and builds a new type.'],
    [4, 'Walk every property of the input table type…'],
    [5, '…and copy it as <b>optional</b>.'],
    [11, '<code>Partial&lt;Profile&gt;</code> becomes <code>{ coins: number?, level: number?, title: string? }</code>, with nothing written by hand.'],
    [19, '', {p:'{ coins = 10, level = 1, title = "Newbie" }'}],
    [20, 'An update with only some fields type-checks. A misspelled field would not.', {p:'{ coins = 50, level = 1, title = "Newbie" }'}],
    [21, '', null, '50 1 Newbie'],
  ]},
  body:`<p><b>User-defined type functions</b> are Luau code that runs inside the type checker and computes types. They take types as arguments (through the <code>types</code> library: <code>newtable</code>, <code>optional</code>, <code>unionof</code>, <code>singleton</code>…) and return a new type.</p>
<p>They replace copy-pasted variations of the same type: Partial, Readonly, Getters, payload-from-schema. One source of truth, and the variations update automatically. The built-in <code>keyof&lt;T&gt;</code> and <code>index&lt;T, K&gt;</code> work the same way.</p>`,
  uses:[`<b>Update/patch types</b> derived from data types.`,
        `<b>Network schemas</b>: derive payload types from one definition table type.`],
  gotchas:[`Type functions need the new type solver and are a newer Luau feature. Check that your Studio supports them.`,
           `They can't see runtime values, only types. Keep them small and well named.`]
});

T({
  id:'ta-keyof', title:'keyof and index', short:'keyof<T> · index<T, K>', sig:'type Stat = keyof<Stats>   ·   type HpType = index<Stats, "hp">',
  ex:{code:`
--!strict
type Stats = { hp: number, speed: number, name: string }
type StatName = keyof<Stats>

local defaults: Stats = { hp = 100, speed = 16, name = "Guest" }

local function Get<K>(stats: Stats, key: K & StatName): index<Stats, K>
    return (stats :: any)[key]
end

local hp = Get(defaults, "hp")
print(hp + 1, Get(defaults, "name"))
-- Get(defaults, "mana")   -- type error: "mana" is not a key of Stats`,
  steps:[
    [3, '<code>keyof&lt;Stats&gt;</code> computes <code>"hp" | "speed" | "name"</code> from the table type.'],
    [7, '<code>index&lt;Stats, K&gt;</code> looks up the type of field K, so the return type follows the key.'],
    [11, 'With <code>"hp"</code> the result is typed <code>number</code>.', {hp:'100'}],
    [12, 'With <code>"name"</code> it\'s typed <code>string</code>.', null, '101 Guest'],
    [13, 'A key that isn\'t a field is rejected.'],
  ]},
  body:`<p><code>keyof&lt;T&gt;</code> turns a table type's field names into a union of string literals. <code>index&lt;T, K&gt;</code> gives the type of a field. Together they let a function take a field <b>name</b> and still return the right <b>type</b>, so string keys stay safe.</p>`,
  uses:[`<b>Generic stat and settings getters</b> and setters.`,
        `<b>Sort-by-field</b> and table-column utilities.`],
  gotchas:[`Like type functions, these are built into the new type solver. Older setups won't understand them.`]
});
})();
