(function(){
"use strict";
const T = Lab.subject({
  id:'meta', title:'Metatables', glyph:'meta',
  blurb:'Give tables extra rules: fallbacks for missing keys, write guards, operators, printing, iteration and weak references.'
});

T({
  id:'mt-what', title:'What a metatable is', short:'setmetatable(t, mt)', sig:'setmetatable(t, mt) -> t   ·   getmetatable(t) -> mt',
  ex:{code:`
local defaults = { speed = 16, jump = 50 }
local player = { speed = 24 }

print(player.speed)
print(player.jump)

setmetatable(player, { __index = defaults })

print(player.jump)
print(rawget(player, "jump"))
print(getmetatable(player).__index == defaults)`,
  steps:[
    [1, 'A plain table of default stats.', {defaults:'{ speed = 16, jump = 50 }'}],
    [2, 'The player only sets <code>speed</code>. It has no <code>jump</code> key at all.', {player:'{ speed = 24 }'}],
    [4, '<code>speed</code> is in the table, so Luau returns it straight away.', null, '24'],
    [5, '<code>jump</code> is missing and the table has no metatable, so the answer is <code>nil</code>.', null, 'nil'],
    [7, '<code>setmetatable</code> attaches a second table, the <b>metatable</b>. Its <code>__index</code> field says where to look when a key is missing.', {player:'{ speed = 24 }  meta: { __index = defaults }'}],
    [9, '<code>jump</code> is still missing from <code>player</code>, so Luau follows <code>__index</code> to <code>defaults</code> and finds 50.', null, '50'],
    [10, '<code>rawget</code> reads the table itself and ignores the metatable. The key really isn\'t there.', null, 'nil'],
    [11, '<code>getmetatable</code> hands back the rules table, so you can inspect it.', null, 'true'],
  ]},
  body:`<p>A <b>metatable</b> is an ordinary table that you attach to another table to change how it behaves. Its keys are special names that start with two underscores, called <b>metamethods</b>: <code>__index</code>, <code>__newindex</code>, <code>__add</code>, <code>__tostring</code> and so on.</p>
<p>Luau only checks the metatable when the normal rule fails or doesn't exist. Reading a key that is present never touches <code>__index</code>. Adding two tables has no normal rule, so Luau looks for <code>__add</code>.</p>
<p>Almost every structure on this site (classes, inheritance, proxies, read-only configs) is built from this one idea.</p>`,
  uses:[`<b>Default values</b>: settings tables that fall back to a shared defaults table.`,
        `<b>Classes</b>: every object shares its methods through one metatable (see <b>Class structures</b>).`,
        `<b>Value types</b> like Money or Vector2 that support <code>+</code> and <code>==</code>.`],
  gotchas:[`<code>setmetatable</code> returns the table you passed in, which is why <code>local obj = setmetatable({}, Class)</code> works.`,
           `A table has at most one metatable. Calling <code>setmetatable</code> again replaces it.`,
           `Metatables only apply to the table you set them on. Copying the table's keys with a loop doesn't copy the metatable.`]
});

T({
  id:'mt-index-table', title:'__index as a fallback table', short:'__index = other', sig:'setmetatable(t, { __index = fallback })',
  ex:{code:`
local base = { hp = 100, armor = 0 }
local knight = setmetatable({ armor = 25 }, { __index = base })
local elite = setmetatable({ hp = 250 }, { __index = knight })

print(elite.hp)
print(elite.armor)

base.armor = 5
knight.armor = nil
print(elite.armor)`,
  steps:[
    [1, 'The bottom of the chain: base stats.', {base:'{ hp = 100, armor = 0 }'}],
    [2, '<code>knight</code> overrides <code>armor</code> and falls back to <code>base</code> for everything else.', {knight:'{ armor = 25 } → base'}],
    [3, '<code>elite</code> overrides <code>hp</code> and falls back to <code>knight</code>. That gives a chain of three tables.', {elite:'{ hp = 250 } → knight → base'}],
    [5, '<code>hp</code> is in <code>elite</code> itself: 250. The chain is never touched.', null, '250'],
    [6, '<code>armor</code> is missing from <code>elite</code>, so Luau checks <code>knight</code> and finds 25.', null, '25'],
    [8, 'Changing the base table changes what every table further down the chain sees. Nothing is copied.', {base:'{ hp = 100, armor = 5 }'}],
    [9, 'Setting a key to <code>nil</code> removes it, so <code>knight</code> no longer has its own armor.', {knight:'{ } → base'}],
    [10, 'Now <code>elite → knight → base</code> is walked all the way to the bottom: 5.', null, '5'],
  ]},
  body:`<p>When <code>__index</code> is a <b>table</b>, a missing key is looked up in that table. If that table also has an <code>__index</code>, the lookup keeps going. That is a <b>chain</b>.</p>
<p>Nothing is copied. Every table further down the chain reads the live value, so changing the table at the bottom changes what everything above it sees.</p>
<p>This is the fastest form of <code>__index</code>. Luau has special fast paths for a table fallback, and it's how methods are shared between objects.</p>`,
  uses:[`<b>Shared methods</b> on every instance of a class.`,
        `<b>Layered config</b>: map settings → mode settings → global defaults.`,
        `<b>Prototypes</b>: spawn variants of an enemy that only list what differs.`],
  gotchas:[`Writing <code>elite.armor = 10</code> puts a new key on <code>elite</code>. It never writes into the fallback table. Reads go down the chain but writes stay on the table you wrote to.`,
           `A key whose value is <code>nil</code> doesn't exist, so it always falls through to the chain. You can't "override with nil".`,
           `Very long chains make every missed lookup slower. Two or three levels is normal. Ten is a smell.`]
});

T({
  id:'mt-index-fn', title:'__index as a function', short:'__index = function(t, key)', sig:'__index = function(t, key): any',
  ex:{code:`
local calls = 0
local squares = setmetatable({}, {
    __index = function(t, n)
        calls += 1
        local value = n * n
        rawset(t, n, value)
        return value
    end,
})

print(squares[12])
print(squares[12])
print(calls)`,
  steps:[
    [1, 'Counts how often the function runs.', {calls:'0'}],
    [2, 'An empty table whose <code>__index</code> is a <b>function</b>. It runs on every missing key.', {squares:'{ }'}],
    [11, 'Key 12 is missing, so Luau calls <code>__index(squares, 12)</code>.'],
    [4, 'Inside the function: count the call.', {calls:'1', n:'12'}],
    [5, 'Work out the value.', {value:'144'}],
    [6, '<code>rawset</code> stores it in the table directly. Next time the key is present and the function is skipped.', {squares:'{ [12] = 144 }'}],
    [7, 'The return value is what <code>squares[12]</code> evaluates to.', {n:null, value:null}, '144'],
    [12, 'Now 12 is a real key, so the read is a normal table read. No function call.', null, '144'],
    [13, 'The function ran only once. That is <b>lazy caching</b>.', null, '1'],
  ]},
  body:`<p>When <code>__index</code> is a <b>function</b>, Luau calls it with the table and the missing key, and uses whatever it returns. That lets you compute values on demand.</p>
<p>A common trick is to store the result with <code>rawset</code> so the key exists next time. The function then runs once per key, which makes a lazy cache in a few lines.</p>
<p>Use <code>rawset</code>, not <code>t[n] = value</code>. If the table also had a <code>__newindex</code>, a normal assignment would trigger it.</p>`,
  uses:[`<b>Lazy loading</b>: build an expensive lookup (item data, a path) the first time it's asked for.`,
        `<b>Strict tables</b> that <code>error</code> on a typo'd key instead of quietly returning nil.`,
        `<b>Computed fields</b> such as <code>obj.Health</code> that read from somewhere else.`],
  gotchas:[`Function <code>__index</code> is noticeably slower than table <code>__index</code>. Don't use it for class methods. Use a table.`,
           `Reading <code>t[key]</code> inside your own <code>__index</code> for a key that's still missing calls the function again, forever. Use <code>rawget</code>.`,
           `<code>pairs</code> doesn't see keys that only exist through <code>__index</code>. They aren't really in the table.`],
  code:`
--!strict
-- A table that errors on unknown keys. Typos in config names fail loudly instead of returning nil.
local function Strict<T>(source: T & {}, name: string): T
    return setmetatable(source :: any, {
        __index = function(_, key)
            error(\`{name} has no key "{tostring(key)}"\`, 2)
        end,
    })
end

local Settings = Strict({
    MaxPlayers = 12,
    RoundLength = 180,
}, "Settings")

print(Settings.MaxPlayers)                -- 12
print(pcall(function()
    return (Settings :: any).RoundLenght  -- typo
end))                                     -- false  ...: Settings has no key "RoundLenght"`
});

T({
  id:'mt-newindex', title:'__newindex: guarding writes', short:'__newindex = function(t, k, v)', sig:'__newindex = function(t, key, value)',
  ex:{code:`
local stats = setmetatable({ hp = 100 }, {
    __newindex = function(t, key, value)
        print(\`new key {key} = {value}\`)
        rawset(t, key, value)
    end,
})

stats.hp = 90
stats.mana = 40
stats.mana = 35
print(stats.hp, stats.mana)`,
  steps:[
    [1, 'A table that already has <code>hp</code>, with a <code>__newindex</code> rule.', {stats:'{ hp = 100 }'}],
    [8, '<code>hp</code> <b>already exists</b>, so this is a normal write. <code>__newindex</code> is not called.', {stats:'{ hp = 90 }'}],
    [9, '<code>mana</code> doesn\'t exist yet, so Luau calls <code>__newindex(stats, "mana", 40)</code> instead of writing.', {key:'"mana"', value:'40'}],
    [3, 'The function sees the write and logs it.', null, 'new key mana = 40'],
    [4, '<code>rawset</code> does the real write. Without it the key would never be stored.', {stats:'{ hp = 90, mana = 40 }', key:null, value:null}],
    [10, 'Now <code>mana</code> exists, so this write skips <code>__newindex</code> completely.', {stats:'{ hp = 90, mana = 35 }'}],
    [11, 'Only the first write to each new key was caught.', null, '90 35'],
  ]},
  body:`<p><code>__newindex</code> runs when you assign to a key that <b>is not already in the table</b>. Luau hands you the table, key and value and does nothing else. If you want the value stored, you store it yourself with <code>rawset</code>.</p>
<p>It does <b>not</b> run for keys that already exist. If you want to see every write, the table must stay empty and keep the real data somewhere else. That is a <b>proxy</b>, covered a few topics on.</p>
<p>Like <code>__index</code>, it can also be a table. Then new keys are written into that other table instead.</p>`,
  uses:[`<b>Catching typos</b>: error when code writes to a field that was never declared.`,
        `<b>Read-only tables</b> (combined with an empty proxy, or just use <code>table.freeze</code>).`,
        `<b>Registries</b> that log or validate every new entry.`],
  gotchas:[`Forgetting <code>rawset</code> silently drops the write.`,
           `<code>t[key] = value</code> inside <code>__newindex</code> calls <code>__newindex</code> again: a stack overflow.`,
           `For a simple "nobody may change this" table, <code>table.freeze(t)</code> is clearer and faster than a metatable.`]
});

T({
  id:'mt-ops', title:'Operators: __add, __eq, __lt…', short:'__add  __sub  __mul  __eq  __lt  __le', sig:'__add(a, b)  __sub  __mul  __div  __idiv  __mod  __pow  __unm  __eq  __lt  __le',
  ex:{code:`
local Money = {}
Money.__index = Money

local function new(cents: number)
    return setmetatable({ cents = cents }, Money)
end

Money.__add = function(a, b) return new(a.cents + b.cents) end
Money.__eq = function(a, b) return a.cents == b.cents end
Money.__lt = function(a, b) return a.cents < b.cents end

local price = new(250)
local tax = new(20)
local total = price + tax

print(total.cents)
print(total == new(270))
print(tax < price)`,
  steps:[
    [1, 'One table holds the rules for every Money value.', {Money:'{ __index = Money }'}],
    [4, '<code>new</code> wraps a number of cents and attaches the Money rules.'],
    [8, '<code>__add</code> says what <code>a + b</code> means: a new Money with the cents added.', {Money:'{ __index, __add }'}],
    [9, '<code>__eq</code> says what <code>==</code> means for two Money tables.', {Money:'{ __index, __add, __eq }'}],
    [10, '<code>__lt</code> gives you <code>&lt;</code>, and Luau also uses it for <code>&gt;</code> by swapping the sides.', {Money:'{ __index, __add, __eq, __lt }'}],
    [12, 'Two Money values.', {price:'Money{ cents = 250 }'}],
    [13, '', {tax:'Money{ cents = 20 }'}],
    [14, 'Tables can\'t be added, so Luau calls <code>Money.__add(price, tax)</code>.', {total:'Money{ cents = 270 }'}],
    [16, '', null, '270'],
    [17, 'Two <b>different</b> tables. Without <code>__eq</code> this would be false. With it, the cents are compared.', null, 'true'],
    [18, '<code>__lt(tax, price)</code>: 20 &lt; 250.', null, 'true'],
  ]},
  body:`<p>Arithmetic and comparison operators look for a metamethod when an operand is a table: <code>__add</code>, <code>__sub</code>, <code>__mul</code>, <code>__div</code>, <code>__idiv</code> (<code>//</code>), <code>__mod</code>, <code>__pow</code>, <code>__unm</code> (unary minus), <code>__eq</code>, <code>__lt</code> and <code>__le</code>.</p>
<p>For arithmetic Luau checks the left operand first, then the right. That's how <code>2 * vec</code> can still reach the vector's <code>__mul</code>. Your function then has to handle a number on either side.</p>
<p><code>a &gt; b</code> is run as <code>b &lt; a</code>, and <code>a ~= b</code> as <code>not (a == b)</code>. You never write those yourself.</p>`,
  uses:[`<b>Value types</b>: Money, a 2D vector, a fraction, a big number for idle games.`,
        `<b>Sorting</b> custom objects with <code>table.sort</code>, which uses <code>&lt;</code>.`,
        `<b>Comparing versions</b> or ranks with plain operators.`],
  gotchas:[`<code>__eq</code> only runs when both sides are tables (or both userdata) and they aren't the same table. <code>money == 270</code> is always false.`,
           `Operators should return a <b>new</b> value, not change one of the inputs. <code>a + b</code> quietly changing <code>a</code> causes confusing bugs.`,
           `Without <code>__le</code>, <code>a &lt;= b</code> errors. Define it too if you need it.`]
});

T({
  id:'mt-tostring', title:'__tostring, __call, __len, __concat', short:'print-friendly, callable tables', sig:'__tostring(t)  __call(t, ...)  __len(t)  __concat(a, b)',
  ex:{code:`
local Deck = {}
Deck.__index = Deck
Deck.__tostring = function(d) return \`Deck({#d.cards} cards)\` end
Deck.__len = function(d) return #d.cards end
Deck.__call = function(d) return table.remove(d.cards) end
Deck.__concat = function(a, b) return \`{tostring(a)}{tostring(b)}\` end

local deck = setmetatable({ cards = { "A", "K", "Q" } }, Deck)

print(deck)
print(#deck)
local card = deck()
print(card, #deck)
print("Now: " .. deck)`,
  steps:[
    [3, '<code>__tostring</code> controls what <code>print</code> and <code>tostring</code> show.', {Deck:'{ __index, __tostring }'}],
    [4, '<code>__len</code> controls the <code>#</code> operator.', {Deck:'{ __index, __tostring, __len }'}],
    [5, '<code>__call</code> lets you call the table like a function.', {Deck:'{ __index, __tostring, __len, __call }'}],
    [6, '<code>__concat</code> handles <code>..</code> when one side is a table.', {Deck:'{ __index, __tostring, __len, __call, __concat }'}],
    [8, 'A deck of three cards.', {deck:'Deck{ cards = { "A", "K", "Q" } }'}],
    [10, 'Instead of <code>table: 0x…</code>, print uses <code>__tostring</code>.', null, 'Deck(3 cards)'],
    [11, '<code>#deck</code> would be 0 (no array part). <code>__len</code> returns the card count instead.', null, '3'],
    [12, '<code>deck()</code> runs <code>__call(deck)</code>, which pops the last card.', {card:'"Q"', deck:'Deck{ cards = { "A", "K" } }'}],
    [13, '', null, 'Q 2'],
    [14, '<code>"Now: " .. deck</code>: the right side is a table, so Luau calls <code>__concat("Now: ", deck)</code>.', null, 'Now: Deck(2 cards)'],
  ]},
  body:`<p>These metamethods make a table behave like a built-in value.</p>
<ul><li><code>__tostring</code>: what <code>print</code>, <code>tostring</code> and string interpolation show. A big help when debugging.</li>
<li><code>__call</code>: lets <code>obj(...)</code> run a function. The table itself comes first, then the arguments.</li>
<li><code>__len</code>: what <code>#obj</code> returns.</li>
<li><code>__concat</code>: what <code>a .. b</code> does when either side isn't a string or number.</li></ul>`,
  uses:[`<b>Readable debug output</b>: <code>print(enemy)</code> shows <code>Enemy(Goblin, 30 hp)</code>.`,
        `<b>Callable classes</b>: <code>Vector2(1, 2)</code> instead of <code>Vector2.new(1, 2)</code>.`,
        `<b>Collections</b> whose <code>#</code> means "how many items" even when they aren't stored as an array.`],
  gotchas:[`<code>__tostring</code> must return a string, or <code>tostring</code> errors.`,
           `Hiding a function call behind <code>obj()</code> can make code harder to read. Use <code>__call</code> where the meaning is obvious.`,
           `<code>__concat</code> gets the operands in the order they were written. Either one can be the table.`]
});

T({
  id:'mt-proxy', title:'Proxies: watching every change', short:'empty table + __index + __newindex', sig:'proxy = setmetatable({}, { __index = real, __newindex = watcher })',
  ex:{code:`
local function Watch(real, onChange)
    return setmetatable({}, {
        __index = real,
        __newindex = function(_, key, value)
            local old = real[key]
            real[key] = value
            onChange(key, old, value)
        end,
    })
end

local data = Watch({ coins = 0 }, function(key, old, new)
    print(\`{key}: {old} -> {new}\`)
end)

data.coins = 10
data.coins = 25
print(data.coins)`,
  steps:[
    [1, 'Builds a <b>proxy</b>: an empty table that stands in front of the real data.'],
    [12, 'The real data is <code>{ coins = 0 }</code>. Callers only ever get the empty proxy.', {data:'{ }  (proxy)', real:'{ coins = 0 }'}],
    [16, '<code>coins</code> is not a key of the empty proxy, so this write goes to <code>__newindex</code>.'],
    [5, 'Remember the old value from the real table.', {key:'"coins"', old:'0'}],
    [6, 'Write into the real table, never the proxy. The proxy stays empty.', {real:'{ coins = 10 }'}],
    [7, 'Tell whoever is listening.', null, 'coins: 0 -> 10'],
    [17, 'The proxy is still empty, so <b>every</b> write is caught, not just the first one.', {real:'{ coins = 25 }', old:'10'}, 'coins: 10 -> 25'],
    [18, 'Reads fall through <code>__index</code> to the real table.', {key:null, old:null}, '25'],
  ]},
  body:`<p><code>__newindex</code> only fires for keys that don't exist. To see <b>every</b> write, give callers an <b>empty</b> table and keep the real values in a second table. Because the proxy never gets any keys, every read goes to <code>__index</code> and every write goes to <code>__newindex</code>.</p>
<p>This is how change-tracking, replication and "reactive" data libraries work underneath.</p>`,
  uses:[`<b>Syncing player data</b>: send only the keys that changed to the client.`,
        `<b>Debugging</b>: find out what code is overwriting a value.`,
        `<b>Validation</b>: reject a negative coin count at the moment it's written.`],
  gotchas:[`<code>pairs(proxy)</code> and <code>#proxy</code> see an empty table. Add <code>__iter</code> and <code>__len</code> that read the real table.`,
           `Nested tables aren't watched. <code>data.inventory.sword = 1</code> reads <code>inventory</code> and writes into it directly.`,
           `Every access costs a function call. Don't proxy data that's read thousands of times per frame.`]
});

T({
  id:'mt-weak', title:'Weak tables: __mode', short:'__mode = "k" | "v" | "kv"', sig:'setmetatable({}, { __mode = "k" })',
  ex:{code:`
local extra = setmetatable({}, { __mode = "k" })

local sword = { name = "Sword" }
extra[sword] = { kills = 3 }
print(extra[sword].kills)

sword = nil
-- after the next garbage collection the entry is gone
local count = 0
for _ in extra do count += 1 end
print(count)`,
  steps:[
    [1, '<code>__mode = "k"</code> makes the <b>keys</b> weak: this table alone won\'t keep a key alive.', {extra:'{ }  weak keys'}],
    [3, 'An object we want to attach extra data to.', {sword:'{ name = "Sword" }'}],
    [4, 'Use the object itself as the key.', {extra:'{ [sword] = { kills = 3 } }  weak keys'}],
    [5, '', null, '3'],
    [7, 'Drop the last strong reference to the sword. Only the weak key still points at it.', {sword:'nil'}],
    [8, 'Garbage collection runs on its own schedule. Once it does, the sword and its entry are removed together.', {extra:'{ }  weak keys'}],
    [11, 'Once a collection has run, the entry is gone and this prints 0. Run it straight away and you may still see 1. A normal table would keep the sword alive forever.', {count:'0'}, '0'],
  ]},
  body:`<p>A <b>weak</b> table doesn't stop its contents from being garbage collected. <code>__mode = "k"</code> makes keys weak, <code>"v"</code> makes values weak, <code>"kv"</code> makes both weak.</p>
<p>Weak keys are perfect for attaching extra data to an object you don't own. When the object goes away, its entry goes too, with no cleanup code.</p>
<p>Weak values suit caches. An entry lives only while something else still uses the value.</p>`,
  uses:[`<b>Per-object side data</b> keyed by a table you don't control.`,
        `<b>Caches</b> of expensive results that should go away when unused.`,
        `<b>Leak detection</b>: keep weak references to objects that should be gone, then check if they still are.`],
  gotchas:[`Collection isn't instant. In the example the count only reaches 0 after a collection has run, which you don't control.`,
           `Strings, numbers and booleans are never removed from weak tables. Only tables, functions, threads and userdata are.`,
           `Roblox Instances are userdata and work as weak keys. But a Script or connection often still holds them, so they won't be collected.`,
           `Set <code>__mode</code> before you store anything, and don't change it afterwards.`]
});

T({
  id:'mt-raw', title:'rawget, rawset, rawequal, rawlen', short:'bypass the metatable', sig:'rawget(t, k)  rawset(t, k, v)  rawequal(a, b)  rawlen(t)',
  ex:{code:`
local logged = setmetatable({}, {
    __index = function() return "default" end,
    __newindex = function(t, k, v) print("caught", k) rawset(t, k, v) end,
    __len = function() return 99 end,
    __eq = function() return true end,
})

print(logged.x, rawget(logged, "x"))
rawset(logged, "y", 1)
logged.z = 2
print(#logged, rawlen(logged))
print(logged == setmetatable({}, getmetatable(logged)), rawequal(logged, {}))`,
  steps:[
    [1, 'A table where every metamethod lies a little.', {logged:'{ }'}],
    [8, '<code>logged.x</code> goes through <code>__index</code> and gets "default". <code>rawget</code> looks at the table itself: nil.', null, 'default nil'],
    [9, '<code>rawset</code> writes without calling <code>__newindex</code>. Nothing is printed.', {logged:'{ y = 1 }'}],
    [10, 'A normal write to a new key calls <code>__newindex</code>.', {logged:'{ y = 1, z = 2 }'}, 'caught z'],
    [11, '<code>#</code> asks <code>__len</code> (99). <code>rawlen</code> counts the real array part (0).', null, '99 0'],
    [12, '<code>==</code> asks <code>__eq</code> (always true). <code>rawequal</code> only checks "is this the same table?"', null, 'true false'],
  ]},
  body:`<p>The <code>raw</code> functions do the plain table operation and skip the metatable. You need them in two places:</p>
<ul><li><b>Inside metamethods</b>, so <code>__index</code> and <code>__newindex</code> don't call themselves forever.</li>
<li><b>When you need the truth</b>, for example "does this object really have its own <code>Name</code> field, or is it inherited?"</li></ul>`,
  uses:[`<b>Own vs inherited fields</b>: <code>rawget(obj, "Speed") ~= nil</code>.`,
        `<b>Identity checks</b> when a class overrides <code>__eq</code>.`,
        `<b>Writing caches</b> from inside <code>__index</code>.`],
  gotchas:[`Overusing raw access defeats the point of the metatable. Keep it inside the code that owns the metatable.`,
           `<code>rawset</code> doesn't work on a frozen table. Freezing beats metatables.`]
});

T({
  id:'mt-iter', title:'__iter: custom for-loops', short:'for k, v in obj do', sig:'__iter = function(t) return nextFn, state, start end',
  ex:{code:`
local Bag = {}
Bag.__index = Bag
Bag.__iter = function(bag)
    return next, bag.items
end

local bag = setmetatable({ items = { gem = 2, key = 1 }, owner = "Ana" }, Bag)

for name, count in bag do
    print(name, count)
end`,
  steps:[
    [3, '<code>__iter</code> decides what <code>for … in bag do</code> loops over.', {Bag:'{ __index, __iter }'}],
    [7, 'The bag has an <code>owner</code> field you don\'t want a loop to show.', {bag:'Bag{ items = {…}, owner = "Ana" }'}],
    [9, 'Luau sees a table with <code>__iter</code> and calls it. It returns <code>next, bag.items</code>, so the loop walks the items table instead.'],
    [10, 'First pair. Table order isn\'t guaranteed. You may see <code>key</code> first.', {name:'"gem"', count:'2'}, 'gem 2'],
    [10, 'Second pair. <code>owner</code> never shows up.', {name:'"key"', count:'1'}, 'key 1'],
  ]},
  body:`<p>Luau lets you write <code>for k, v in t do</code> with no <code>pairs</code> or <code>ipairs</code>. That is <b>generalized iteration</b>. If the table has an <code>__iter</code> metamethod, Luau calls it and loops over whatever iterator it returns.</p>
<p>That lets a collection class hide its internal fields and loop over just its contents.</p>`,
  uses:[`<b>Inventories, sets and queues</b> that loop over their items, not their bookkeeping.`,
        `<b>Proxies</b>: loop over the real table behind an empty proxy.`,
        `<b>Sorted views</b>: return an iterator that yields entries in a fixed order.`],
  gotchas:[`<code>pairs(bag)</code> doesn't use <code>__iter</code>. Only the bare <code>for … in bag</code> form does.`,
           `Without <code>__iter</code>, a bare loop over a table acts like <code>pairs</code>, but it still walks the array part in order first.`,
           `Changing the table while you loop over it (except setting existing keys to nil) is undefined. Collect changes and apply them afterwards.`],
  code:`
--!strict
-- A list that loops in insertion order and hides its bookkeeping.
local OrderedSet = {}
OrderedSet.__index = OrderedSet

function OrderedSet.new()
    return setmetatable({ order = {} :: {string}, has = {} :: {[string]: boolean} }, OrderedSet)
end

function OrderedSet.Add(self: any, value: string)
    if self.has[value] then return end
    self.has[value] = true
    table.insert(self.order, value)
end

OrderedSet.__iter = function(self: any)
    return ipairs(self.order)
end

local seen = OrderedSet.new()
seen:Add("spawn")
seen:Add("shop")
seen:Add("spawn")
for index, value in seen do
    print(index, value) -- 1 spawn, 2 shop
end`
});

T({
  id:'mt-lock', title:'Locking: __metatable and table.freeze', short:'__metatable = "locked"  ·  table.freeze', sig:'mt.__metatable = value   ·   table.freeze(t)',
  ex:{code:`
local config = setmetatable({}, {
    __index = { maxPlayers = 12 },
    __metatable = "locked",
})

print(getmetatable(config))
print(pcall(setmetatable, config, {}))

local frozen = table.freeze({ gravity = 196.2 })
print(table.isfrozen(frozen))
print(pcall(function() frozen.gravity = 0 end))`,
  steps:[
    [1, 'A table whose metatable sets <code>__metatable</code>.', {config:'{ }  meta: locked'}],
    [6, '<code>getmetatable</code> now returns the <code>__metatable</code> value instead of the real metatable.', null, 'locked'],
    [7, '<code>setmetatable</code> refuses to replace a protected metatable. <code>pcall</code> catches the error.', null, 'false cannot change a protected metatable'],
    [9, '<code>table.freeze</code> makes a table read-only and returns it.', {frozen:'{ gravity = 196.2 }  frozen'}],
    [10, '', null, 'true'],
    [11, 'Any write to a frozen table errors. Runtime errors start with the script name and line.', null, 'false ServerScriptService.Script:11: attempt to modify a readonly table'],
  ]},
  body:`<p>Two ways to stop other code from tampering:</p>
<ul><li><code>__metatable</code>: <code>getmetatable</code> returns this value instead of the real metatable, and <code>setmetatable</code> errors. Good for objects whose internals should stay hidden.</li>
<li><code>table.freeze</code>: the table can't be changed at all. No new keys, no changes, no new metatable. It's <b>shallow</b>, so tables inside it can still change unless you freeze those too.</li></ul>`,
  uses:[`<b>Constants and config modules</b>: <code>return table.freeze({...})</code>.`,
        `<b>Shared enums</b> that no script should be able to edit.`,
        `<b>Library objects</b> whose metatable callers shouldn't replace.`],
  gotchas:[`Freezing is shallow. Freeze nested tables too, or write a small <code>DeepFreeze</code>.`,
           `You can't unfreeze. Use <code>table.clone(frozen)</code> to get an editable copy.`,
           `The exact error text can vary between Luau versions. Don't match on it.`]
});
})();
