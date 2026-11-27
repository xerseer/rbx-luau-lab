(function(){
"use strict";
const T = Lab.subject({
  id:'class', title:'Class structures', glyph:'class',
  blurb:'Building objects in Luau: the metatable class pattern, self, static members, privacy, typing, lifecycles and saving objects.'
});

T({
  id:'cs-basic', title:'The class pattern', short:'Class.__index = Class', sig:'local Class = {}; Class.__index = Class; function Class.new() return setmetatable({}, Class) end',
  ex:{code:`
local Enemy = {}
Enemy.__index = Enemy

function Enemy.new(name: string, hp: number)
    local self = setmetatable({}, Enemy)
    self.Name = name
    self.Health = hp
    return self
end

function Enemy:TakeDamage(amount: number)
    self.Health = math.max(0, self.Health - amount)
end

local goblin = Enemy.new("Goblin", 30)
goblin:TakeDamage(12)
print(goblin.Name, goblin.Health)
print(rawget(goblin, "TakeDamage"))`,
  steps:[
    [1, 'The <b>class table</b>. It holds the methods every enemy shares.', {Enemy:'{ }'}],
    [2, 'Pointing <code>__index</code> at itself means: when an instance is missing a key, look in <code>Enemy</code>.', {Enemy:'{ __index = Enemy }'}],
    [11, 'Methods are stored once, on the class.', {Enemy:'{ __index, new, TakeDamage }'}],
    [15, 'Call the constructor…'],
    [5, 'A new, empty table whose metatable is <code>Enemy</code>. This is the <b>instance</b>.', {self:'Enemy{ }'}],
    [7, 'Per-instance data lives on the instance.', {self:'Enemy{ Name = "Goblin", Health = 30 }'}],
    [15, '', {goblin:'Enemy{ Name = "Goblin", Health = 30 }', self:null}],
    [16, '<code>goblin.TakeDamage</code> isn\'t on the instance, so it\'s found on <code>Enemy</code> through <code>__index</code>. The colon passes <code>goblin</code> as <code>self</code>.'],
    [12, '', {goblin:'Enemy{ Name = "Goblin", Health = 18 }'}],
    [17, '', null, 'Goblin 18'],
    [18, 'Proof that the method isn\'t copied into each instance.', null, 'nil'],
  ]},
  body:`<p>Luau has no <code>class</code> keyword. The standard pattern uses one table as the class and a metatable to link instances to it:</p>
<ol><li><code>Class.__index = Class</code>, so missing keys on an instance are looked up on the class.</li>
<li>A constructor, <code>Class.new(...)</code>, that makes a table, sets its metatable to <code>Class</code> and fills in its data.</li>
<li>Methods written with <code>function Class:Method()</code>, stored once and shared by every instance.</li></ol>
<p><b>Data on the instance, behaviour on the class.</b> A thousand enemies share one copy of <code>TakeDamage</code>.</p>`,
  uses:[`<b>Anything you have many of</b>: enemies, projectiles, pets, NPCs, UI widgets, vehicles.`,
        `<b>Systems with state</b>: a round manager, an inventory, a quest tracker.`],
  gotchas:[`Forgetting <code>Class.__index = Class</code> gives "attempt to call a nil value (method 'X')" on every method call.`,
           `Using <code>.</code> instead of <code>:</code> on a call means <code>self</code> is the first argument you passed, or nil. See the next topic.`,
           `Don't put tables on the class as default data (<code>Enemy.Buffs = {}</code>). Every instance would share and mutate the same table.`],
  code:`
--!strict
local Enemy = {}
Enemy.__index = Enemy

export type Enemy = typeof(setmetatable({} :: {
    Name: string,
    Health: number,
    MaxHealth: number,
}, Enemy))

function Enemy.new(name: string, maxHealth: number): Enemy
    local self = setmetatable({}, Enemy)
    self.Name = name
    self.Health = maxHealth
    self.MaxHealth = maxHealth
    return self
end

function Enemy.TakeDamage(self: Enemy, amount: number)
    self.Health = math.max(0, self.Health - amount)
end

function Enemy.IsDead(self: Enemy): boolean
    return self.Health <= 0
end

return Enemy`
});

T({
  id:'cs-self', title:'Colon, dot and self', short:'obj:M(x) == obj.M(obj, x)', sig:'function T:M(x) end  ≡  function T.M(self, x) end',
  ex:{code:`
local Door = {}
Door.__index = Door

function Door.new() return setmetatable({ open = false }, Door) end
function Door:Toggle() self.open = not self.open; return self.open end

local front = Door.new()
print(front:Toggle())
print(front.Toggle(front))
print(pcall(front.Toggle))`,
  steps:[
    [5, '<code>function Door:Toggle()</code> is shorthand for <code>function Door.Toggle(self)</code>. A hidden first parameter called <code>self</code> is added.'],
    [7, '', {front:'Door{ open = false }'}],
    [8, '<code>front:Toggle()</code> is shorthand for <code>front.Toggle(front)</code>. The colon passes the object.', {front:'Door{ open = true }'}, 'true'],
    [9, 'Writing it out by hand does exactly the same.', {front:'Door{ open = false }'}, 'false'],
    [10, 'Dot call with no object: <code>self</code> is nil, so <code>self.open</code> errors.', null, "false ServerScriptService.Script:5: attempt to index nil with 'open'"],
  ]},
  body:`<p>The colon is pure syntax sugar, in two places:</p>
<ul><li><b>Defining</b>: <code>function T:M(a)</code> becomes <code>function T.M(self, a)</code>.</li><li><b>Calling</b>: <code>obj:M(a)</code> becomes <code>obj.M(obj, a)</code>.</li></ul>
<p>Use <code>:</code> for methods that work on one object, and <code>.</code> for functions that don't need one: constructors (<code>Enemy.new</code>) and helpers (<code>Enemy.FromSave</code>).</p>`,
  uses:[`<b>Reading error messages</b>: "attempt to index nil with …" inside a method nearly always means a <code>.</code> call where you wanted <code>:</code>.`,
        `<b>Passing methods as callbacks</b>, where you must supply <code>self</code> yourself.`],
  gotchas:[`<code>signal:Connect(obj.Method)</code> loses <code>obj</code>. Use <code>signal:Connect(function(...) obj:Method(...) end)</code>.`,
           `With typed classes, many teams write <code>function Class.Method(self: Class, ...)</code> to give <code>self</code> a type. It's still called with <code>:</code>.`]
});

T({
  id:'cs-static', title:'Static vs instance members', short:'shared on the class, own on the instance', sig:'Class.Count (static)  ·  self.Name (instance)',
  ex:{code:`
local Pet = {}
Pet.__index = Pet
Pet.MAX_LEVEL = 50
Pet.count = 0

function Pet.new(name: string)
    Pet.count += 1
    return setmetatable({ name = name, level = 1, id = Pet.count }, Pet)
end

function Pet:LevelUp()
    self.level = math.min(self.level + 1, self.MAX_LEVEL)
end

local a, b = Pet.new("Bun"), Pet.new("Mochi")
a:LevelUp()
print(a.level, b.level, a.MAX_LEVEL, Pet.count)`,
  steps:[
    [3, 'A <b>constant</b> on the class. Every pet reads it through <code>__index</code>.', {Pet:'{ __index, MAX_LEVEL = 50 }'}],
    [4, 'A <b>static</b> counter shared by all pets.', {Pet:'{ __index, MAX_LEVEL = 50, count = 0 }'}],
    [15, 'Each constructor call bumps the class counter and gives the new pet its own fields.', {a:'Pet{ name = "Bun", level = 1, id = 1 }', b:'Pet{ name = "Mochi", level = 1, id = 2 }', Pet:'{ …, count = 2 }'}],
    [16, 'Instance data changes only on <code>a</code>.', {a:'Pet{ name = "Bun", level = 2, id = 1 }'}],
    [17, '<code>a.MAX_LEVEL</code> isn\'t on <code>a</code>, so it comes from the class.', null, '2 1 50 2'],
  ]},
  body:`<p>Anything stored on the <b>class table</b> is shared. Instances can read it through <code>__index</code>. Anything stored on the <b>instance</b> belongs to that object only.</p>
<p>Write shared state through the class (<code>Pet.count += 1</code>). Writing <code>self.count += 1</code> would read the shared value but then create a <b>new field on the instance</b>, quietly splitting it off.</p>`,
  uses:[`<b>Constants</b> like max level or default speed.`,
        `<b>Registries</b>: <code>Pet.all</code> to look up every live pet.`,
        `<b>ID counters</b> for unique instance IDs.`],
  gotchas:[`<code>self.SharedTable[key] = v</code> <b>does</b> change the shared table, because you're writing into it, not assigning a field. Shared mutable tables on a class are a frequent source of "why do all my enemies have the same buffs?"`,
           `Static registries keep instances alive. Remove them in <code>Destroy</code>.`]
});

T({
  id:'cs-props', title:'Getters, setters and validation', short:'change state only through methods', sig:'function Class:SetHealth(v) ... clamp, notify ... end',
  ex:{code:`
local Character = {}
Character.__index = Character

function Character.new(maxHp: number)
    return setmetatable({ _hp = maxHp, _maxHp = maxHp, onChanged = nil }, Character)
end

function Character:GetHealth() return self._hp end

function Character:SetHealth(value: number)
    local clamped = math.clamp(value, 0, self._maxHp)
    if clamped == self._hp then return end
    self._hp = clamped
    if self.onChanged then self.onChanged(clamped) end
end

local hero = Character.new(100)
hero.onChanged = function(hp) print("hp is now", hp) end
hero:SetHealth(140)
hero:SetHealth(-20)
print(hero:GetHealth())`,
  steps:[
    [17, 'Fields starting with <code>_</code> are "please don\'t touch from outside" by convention.', {hero:'Character{ _hp = 100, _maxHp = 100 }'}],
    [18, 'Something wants to know when health changes (a health bar, say).', {hero:'Character{ _hp = 100, _maxHp = 100, onChanged = fn }'}],
    [19, 'Try to set 140. The setter clamps it to 100, which equals the current value, so nothing happens.', {value:'140', clamped:'100'}],
    [20, 'Try −20: clamped to 0, stored, and the listener is told.', {value:'-20', clamped:'0', hero:'Character{ _hp = 0, … }'}],
    [14, '', null, 'hp is now 0'],
    [21, '', {value:null, clamped:null}, '0'],
  ]},
  body:`<p>If any code can write <code>hero.Health = -999</code>, every rule about health (min, max, death, UI updates) has to be repeated everywhere. Instead, change state only through methods. The rules then live in one place, and you get a natural spot to fire "changed" events.</p>
<p>Luau has no real private fields. The <code>_name</code> prefix is a widely used convention meaning "internal". For real privacy, see the next topic.</p>`,
  uses:[`<b>Health, currency, XP</b>: values with limits and listeners.`,
        `<b>Replicated state</b>: the setter is where you mark data dirty for syncing.`],
  gotchas:[`Don't write getters and setters for every field. Use them where there's a rule or a side effect; plain fields are fine elsewhere.`,
           `Skipping the update when the value hasn't changed (line 12) stops pointless UI refreshes and network traffic.`]
});

T({
  id:'cs-private', title:'Truly private state', short:'per-object closures or a hidden table', sig:'local private = setmetatable({}, { __mode = "k" })',
  ex:{code:`
local secrets = setmetatable({}, { __mode = "k" })

local Account = {}
Account.__index = Account

function Account.new(pin: string)
    local self = setmetatable({}, Account)
    secrets[self] = { pin = pin, tries = 0 }
    return self
end

function Account:Unlock(pin: string): boolean
    local s = secrets[self]
    s.tries += 1
    return s.pin == pin
end

local acc = Account.new("4821")
print(acc.pin, acc:Unlock("0000"), acc:Unlock("4821"))
print(secrets[acc].tries)`,
  steps:[
    [1, 'A table that only this file can see, keyed by object. Weak keys, so it never keeps an account alive.', {secrets:'{ }  weak keys'}],
    [18, 'The account itself has no fields at all…', {acc:'Account{ }'}],
    [8, '…its private data lives in <code>secrets</code>, keyed by the object.', {secrets:'{ [acc] = { pin = "4821", tries = 0 } }'}],
    [19, 'Outside code can\'t see the PIN: <code>acc.pin</code> is nil. Methods look it up through <code>secrets[self]</code>.', {secrets:'{ [acc] = { pin = "4821", tries = 2 } }'}, 'nil false true'],
    [20, 'Only code in this module can read <code>secrets</code>.', null, '2'],
  ]},
  body:`<p>When privacy really matters (anti-tamper state, or library internals you don't want people relying on), keep the private data where outside code can't reach it:</p>
<ul><li>A <b>module-local table keyed by instance</b> (above). Make its keys weak so destroyed objects are cleaned up.</li>
<li><b>Closures</b>: build each object's methods inside the constructor so they capture locals. That's simple, but it costs one set of functions per object.</li></ul>`,
  uses:[`<b>Libraries</b> you share with other developers.`,
        `<b>Server-side anti-cheat state</b> that game code shouldn't be able to reset by accident.`],
  gotchas:[`Most game code doesn't need this. The <code>_field</code> convention plus code review is enough, and debugging is easier.`,
           `Keep the side table weak-keyed, or clear the entry in <code>Destroy</code>, so it doesn't leak.`]
});

T({
  id:'cs-typed', title:'Typing a class (--!strict)', short:'export type X = typeof(setmetatable(...))', sig:'type Self = typeof(setmetatable({} :: Fields, Class))',
  ex:{code:`
--!strict
local Timer = {}
Timer.__index = Timer

type Fields = { duration: number, elapsed: number }
export type Timer = typeof(setmetatable({} :: Fields, Timer))

function Timer.new(duration: number): Timer
    return setmetatable({ duration = duration, elapsed = 0 }, Timer)
end

function Timer.Tick(self: Timer, dt: number): boolean
    self.elapsed += dt
    return self.elapsed >= self.duration
end

local t = Timer.new(1)
print(t:Tick(0.6), t:Tick(0.6))`,
  steps:[
    [1, '<code>--!strict</code> makes the type checker report every mismatch.'],
    [5, 'Describe the <b>instance fields</b> as a table type.'],
    [6, '<code>typeof(setmetatable({} :: Fields, Timer))</code> asks the checker: "what\'s the type of a Fields table with Timer as its metatable?" That gives the fields <b>and</b> the methods.'],
    [8, 'The constructor promises to return a <code>Timer</code>.'],
    [12, 'Methods take <code>self: Timer</code> explicitly so <code>self</code> is typed. They\'re still called with <code>:</code>.'],
    [17, '', {t:'Timer{ duration = 1, elapsed = 0 }'}],
    [18, 'Hovering over <code>t</code> in Studio shows its fields and methods, and typos like <code>t:Tik()</code> are flagged before you press Play.', {t:'Timer{ duration = 1, elapsed = 1.2 }'}, 'false true'],
  ]},
  body:`<p>To type a metatable class, describe the instance fields, then let <code>typeof(setmetatable(...))</code> combine them with the class's methods into one type. Export that type so other modules can write <code>local t: Timer.Timer</code>.</p>
<p>Annotate <code>self</code> in each method. <code>function Timer:Tick()</code> works, but in many cases its <code>self</code> isn't checked as strictly.</p>`,
  uses:[`<b>Every class in a strict codebase</b>: autocomplete, rename safety and typo detection.`,
        `<b>Public module APIs</b> that other people call.`],
  gotchas:[`Fields added later (outside the <code>Fields</code> type) are type errors in strict mode. That's a feature: declare everything up front.`,
           `Luau's newer type solver understands more of these patterns. If something reports oddly, check which solver your Studio is using.`,
           `<code>typeof</code> here is the type-level <code>typeof</code>. It doesn't run any code.`]
});

T({
  id:'cs-lifecycle', title:'Constructor to Destroy', short:'own what you create, clean it up', sig:'new() acquires · Destroy() releases (safe to call twice)',
  ex:{code:`
local live = 0

local Projectile = {}
Projectile.__index = Projectile

function Projectile.new(speed: number)
    live += 1
    local self = setmetatable({ speed = speed, destroyed = false }, Projectile)
    self.cleanup = { function() live -= 1 end }
    return self
end

function Projectile:Destroy()
    if self.destroyed then return end
    self.destroyed = true
    for _, fn in self.cleanup do fn() end
    table.clear(self.cleanup)
end

local p = Projectile.new(80)
print(live)
p:Destroy()
p:Destroy()
print(live, p.destroyed)`,
  steps:[
    [1, 'Pretend this is the number of parts or connections in the game.', {live:'0'}],
    [20, 'Creating the projectile <b>acquires</b> a resource…', {live:'1'}],
    [9, '…and records how to give it back.', {p:'Projectile{ speed = 80, destroyed = false, cleanup = { fn } }'}],
    [21, '', null, '1'],
    [22, '<code>Destroy</code> runs every cleanup function once.', {live:'0', p:'Projectile{ destroyed = true, cleanup = { } }'}],
    [23, 'Second call: the <code>destroyed</code> flag makes it a harmless no-op. Without it, <code>live</code> would go to −1.'],
    [24, '', null, '0 true'],
  ]},
  body:`<p>Objects in games create things that outlive a plain table: Instances, event connections, threads, entries in registries. If the object doesn't release them, they leak.</p>
<p>The rule: <b>whatever an object creates, its <code>Destroy</code> removes</b>. Make <code>Destroy</code> <b>idempotent</b> (safe to call twice), because in real games it often gets called from more than one place.</p>
<p>A list of cleanup functions (or a Trove/Maid object; see Composition) keeps <code>Destroy</code> correct as the class grows.</p>`,
  uses:[`<b>Projectiles, effects and pets</b> that come and go constantly.`,
        `<b>Per-player objects</b> destroyed on <code>PlayerRemoving</code>.`,
        `<b>UI controllers</b> that disconnect input when closed.`],
  gotchas:[`Methods called after <code>Destroy</code> should fail loudly or do nothing. Decide which and be consistent.`,
           `Name it <code>Destroy</code> to match Roblox Instances. Cleanup helpers look for that name.`]
});

T({
  id:'cs-closures', title:'Closure objects vs metatable classes', short:'two ways to make objects', sig:'local obj = { Method = function() ... upvalue ... end }',
  ex:[{name:'closure object', code:`
local function NewCounter()
    local count = 0
    local obj = {}
    function obj.Add(n) count += n end
    function obj.Get() return count end
    return obj
end

local a, b = NewCounter(), NewCounter()
a.Add(5)
print(a.Get(), b.Get(), a.Add == b.Add)`,
  steps:[
    [9, 'Each call builds <b>its own</b> functions, closed over its own <code>count</code>.', {a:'{ Add, Get }  (count = 0)', b:'{ Add, Get }  (count = 0)'}],
    [10, 'Called with <code>.</code>. There is no <code>self</code>; the state is an upvalue.', {a:'{ Add, Get }  (count = 5)'}],
    [11, 'The two objects have <b>different</b> function values: two functions per object.', null, '5 0 false'],
  ]},
  {name:'metatable class', code:`
local Counter = {}
Counter.__index = Counter
function Counter.new() return setmetatable({ count = 0 }, Counter) end
function Counter:Add(n) self.count += n end
function Counter:Get() return self.count end

local a, b = Counter.new(), Counter.new()
a:Add(5)
print(a:Get(), b:Get(), a.Add == b.Add)`,
  steps:[
    [7, 'Each instance is just its data.', {a:'Counter{ count = 0 }', b:'Counter{ count = 0 }'}],
    [8, '', {a:'Counter{ count = 5 }'}],
    [9, 'Both share the <b>same</b> function from the class.', null, '5 0 true'],
  ]}],
  body:`<p>Both styles make objects. They trade different things:</p>
<ul><li><b>Closure objects</b>: real privacy, no <code>self</code>, no <code>:</code> versus <code>.</code> mistakes. But every object allocates its own functions, there's no inheritance through <code>__index</code>, and state is hard to inspect or save.</li>
<li><b>Metatable classes</b>: one copy of each method, cheap instances, easy to debug and serialise, work with inheritance and types. Privacy is by convention.</li></ul>
<p>Use metatable classes for things you have many of. Closure objects are fine for one-off controllers and small utilities.</p>`,
  uses:[`<b>Closure style</b>: a single UI controller, a module-level service, a quick one-off helper.`,
        `<b>Metatable style</b>: enemies, items and anything created in bulk.`],
  gotchas:[`Mixing both styles in one codebase confuses callers (<code>.</code> or <code>:</code>?). Pick one per kind of object.`]
});

T({
  id:'cs-ctors', title:'Alternative constructors', short:'new · fromSave · clone', sig:'Class.new(...)  Class.fromSave(data)  obj:Clone()',
  ex:{code:`
local Item = {}
Item.__index = Item

function Item.new(id: string, durability: number)
    return setmetatable({ id = id, durability = durability }, Item)
end

function Item.fromSave(data)
    return Item.new(data.id, data.dur or 100)
end

function Item:Clone()
    return Item.new(self.id, self.durability)
end

local sword = Item.fromSave({ id = "sword", dur = 64 })
local copy = sword:Clone()
copy.durability -= 10
print(sword.durability, copy.durability, getmetatable(copy) == Item)`,
  steps:[
    [16, '<code>fromSave</code> turns stored data (short keys, possibly missing fields) into a full object. Every path still goes through <code>new</code>.', {sword:'Item{ id = "sword", durability = 64 }'}],
    [17, '<code>Clone</code> makes an independent copy <b>with the same class</b>.', {copy:'Item{ id = "sword", durability = 64 }'}],
    [18, 'Changing the copy leaves the original alone.', {copy:'Item{ id = "sword", durability = 54 }'}],
    [19, '', null, '64 54 true'],
  ]},
  body:`<p>One <code>new</code> often isn't enough. Named constructors make call sites read clearly: <code>Item.fromSave(data)</code>, <code>Color.fromHex("#ff8800")</code>, <code>Vector3.fromNormalId(...)</code>, like Roblox's own types.</p>
<p>Keep a single <b>real</b> constructor that sets up every field, and have the others call it. Then a new field never gets forgotten in one of them.</p>`,
  uses:[`<b>Loading</b> objects from DataStores or from a server snapshot.`,
        `<b>Duplicating</b> items, units or blueprints.`,
        `<b>Presets</b>: <code>Enemy.boss()</code>, <code>Enemy.minion()</code>.`],
  gotchas:[`<code>table.clone(obj)</code> copies fields and keeps the metatable, but it's shallow. Nested tables are shared with the original.`,
           `Validate save data in <code>fromSave</code>. Old saves may be missing fields, or have the wrong types.`]
});

T({
  id:'cs-serialize', title:'Objects to plain data and back', short:'Serialize() / Deserialize()', sig:'obj:Serialize() -> plain table   ·   Class.Deserialize(t) -> obj',
  ex:{code:`
local Pet = {}
Pet.__index = Pet

function Pet.new(name: string, level: number)
    return setmetatable({ name = name, level = level, target = nil }, Pet)
end

function Pet:Serialize()
    return { v = 1, n = self.name, l = self.level }
end

function Pet.Deserialize(data)
    assert(data.v == 1, "unknown pet save version")
    return Pet.new(data.n, data.l)
end

local pet = Pet.new("Bun", 7)
pet.target = { name = "Player1" }
local saved = pet:Serialize()
local loaded = Pet.Deserialize(saved)
print(saved.n, saved.l, getmetatable(saved), loaded.level, getmetatable(loaded) == Pet)`,
  steps:[
    [17, '', {pet:'Pet{ name = "Bun", level = 7 }'}],
    [18, 'Runtime-only state, a reference to another object, mustn\'t be saved.', {pet:'Pet{ name = "Bun", level = 7, target = {…} }'}],
    [19, '<code>Serialize</code> picks exactly what to keep: plain values, short keys and a <b>version number</b>.', {saved:'{ v = 1, n = "Bun", l = 7 }'}],
    [20, '<code>Deserialize</code> checks the version and rebuilds a real object through the constructor.', {loaded:'Pet{ name = "Bun", level = 7 }'}],
    [21, 'The saved table has no metatable. The loaded one is a full Pet again.', null, 'Bun 7 nil 7 true'],
  ]},
  body:`<p>DataStores and remotes only carry <b>plain data</b>: strings, numbers, booleans and tables of them. Metatables, functions and Instances are lost or rejected. So objects need an explicit trip to and from plain tables.</p>
<ul><li>Save only what can't be rebuilt. Skip caches, connections and references.</li>
<li>Store a <b>version</b> so a future you can migrate old saves.</li>
<li>Always rebuild through the constructor so new fields get defaults.</li></ul>`,
  uses:[`<b>Player data</b>: inventories, pets, builds.`,
        `<b>Sending objects to clients</b> through RemoteEvents.`,
        `<b>Undo snapshots</b> and replays.`],
  gotchas:[`Mixed tables (array part plus string keys) and non-string keys don't survive DataStores and remotes well. Keep saved tables simple.`,
           `Short keys save space but hurt readability. Keep the mapping in one place (here, the two functions).`]
});
})();
