(function(){
"use strict";
const T = Lab.subject({
  id:'compose', title:'Composition structures', glyph:'compose',
  blurb:'Building objects from parts: has-a, delegation, component bags, injected behaviour, cleanup owners, decorators and data-driven assembly.'
});

T({
  id:'cp-hasa', title:'Has-a instead of is-a', short:'objects that own parts', sig:'self.Health = Health.new(100)',
  ex:{code:`
local Health = {}
Health.__index = Health
function Health.new(max) return setmetatable({ current = max, max = max }, Health) end
function Health:Damage(n) self.current = math.max(0, self.current - n) end

local Inventory = {}
Inventory.__index = Inventory
function Inventory.new() return setmetatable({ items = {} }, Inventory) end
function Inventory:Add(id) table.insert(self.items, id) end

local player = { name = "Ana", health = Health.new(100), inventory = Inventory.new() }
local crate = { name = "Crate", health = Health.new(20) }

player.health:Damage(30)
crate.health:Damage(30)
player.inventory:Add("rope")
print(player.health.current, crate.health.current, #player.inventory.items)`,
  steps:[
    [1, 'Each <b>part</b> is a small class that does one job.', {Health:'class', Inventory:'class'}],
    [11, 'A player <b>has</b> health and <b>has</b> an inventory.', {player:'{ name, health = Health(100), inventory = Inventory }'}],
    [12, 'A crate has health but no inventory. No class tree had to allow for that.', {crate:'{ name, health = Health(20) }'}],
    [14, 'The same Health code serves both.', {player:'{ name, health = Health(70), inventory }'}],
    [15, '', {crate:'{ name, health = Health(0) }'}],
    [16, '', {player:'{ name, health = Health(70), inventory = { "rope" } }'}],
    [17, '', null, '70 0 1'],
  ]},
  body:`<p><b>Composition</b> builds an object out of smaller objects it owns, rather than inheriting from a parent. Each part has one job and knows nothing about the object holding it.</p>
<p>New kinds of thing become a new combination of existing parts. There's no new branch in a class tree. A destructible crate, a talking NPC and a player all reuse the same Health part.</p>`,
  uses:[`<b>Characters</b> made of Health, Movement, Inventory and Abilities parts.`,
        `<b>Vehicles</b> made of Engine, Seats and Fuel parts.`,
        `<b>UI</b> panels made of reusable widgets.`],
  gotchas:[`Callers now reach through parts (<code>player.health:Damage</code>). If that gets noisy, add forwarding methods (next topic).`,
           `The owner must destroy its parts when it's destroyed.`]
});

T({
  id:'cp-delegate', title:'Delegation and forwarding', short:'owner passes calls to its parts', sig:'function Player:Damage(n) self._health:Damage(n) end',
  ex:{code:`
local Health = {}
Health.__index = Health
function Health.new(max) return setmetatable({ hp = max }, Health) end
function Health:Damage(n) self.hp -= n return self.hp end

local Shield = {}
Shield.__index = Shield
function Shield.new(amount) return setmetatable({ amount = amount }, Shield) end
function Shield:Absorb(n)
    local blocked = math.min(self.amount, n)
    self.amount -= blocked
    return n - blocked
end

local Player = {}
Player.__index = Player
function Player.new() return setmetatable({ _health = Health.new(100), _shield = Shield.new(25) }, Player) end
function Player:Damage(n)
    local leftover = self._shield:Absorb(n)
    return self._health:Damage(leftover)
end

local p = Player.new()
print(p:Damage(40), p:Damage(10))`,
  steps:[
    [23, '', {p:'Player{ _health = { hp = 100 }, _shield = { amount = 25 } }'}],
    [24, 'Callers just say <code>p:Damage(40)</code>. They don\'t know shields exist.'],
    [19, 'The Player <b>delegates</b>: the shield absorbs 25 of the 40…', {n:'40', leftover:'15', p:'Player{ _health = { hp = 100 }, _shield = { amount = 0 } }'}],
    [20, '…and health takes the rest.', {p:'Player{ _health = { hp = 85 }, _shield = { amount = 0 } }'}],
    [24, 'Second hit: the shield is empty, so all 10 goes through.', {n:'10', leftover:'10', p:'Player{ _health = { hp = 75 }, … }'}, '85 75'],
  ]},
  body:`<p>The owner exposes a small, friendly API and <b>forwards</b> each call to the part that does the work, adding any rules about how the parts work together (shield first, then health).</p>
<p>Callers depend on the owner's API, not its insides. You can swap Shield for an ArmorSet later and nothing outside changes.</p>`,
  uses:[`<b>Hiding internal structure</b> behind a stable API.`,
        `<b>Coordinating parts</b>: damage → shield → health → death effects.`],
  gotchas:[`Don't forward every method of every part. Expose what callers actually need.`]
});

T({
  id:'cp-bag', title:'A component bag', short:'AddComponent / GetComponent', sig:'entity:Add(Component, ...)   ·   entity:Get(Component)',
  ex:{code:`
local Entity = {}
Entity.__index = Entity
function Entity.new(name) return setmetatable({ name = name, parts = {} }, Entity) end
function Entity:Add(class, ...)
    local part = class.new(self, ...)
    self.parts[class] = part
    return part
end
function Entity:Get(class) return self.parts[class] end

local Glow = {}
Glow.__index = Glow
function Glow.new(owner, color) return setmetatable({ owner = owner, color = color }, Glow) end
function Glow:Describe() return \`{self.owner.name} glows {self.color}\` end

local orb = Entity.new("Orb")
orb:Add(Glow, "blue")
print(orb:Get(Glow):Describe())
print(Entity.new("Rock"):Get(Glow))`,
  steps:[
    [16, 'An entity starts with no parts.', {orb:'Entity{ name = "Orb", parts = { } }'}],
    [17, '<code>Add</code> builds the part, passing the owner in so it can reach back…', {orb:'Entity{ name = "Orb", parts = { [Glow] = Glow{ color = "blue" } } }'}],
    [18, '…and stores it keyed by its class, so lookups are one table read.', null, 'Orb glows blue'],
    [19, 'Entities without a part simply return nil. Systems check before acting.', null, 'nil'],
  ]},
  body:`<p>Instead of fixed fields, keep a <b>bag of components keyed by their class</b>. Parts can be added and removed at runtime: an item becomes <code>Burning</code> for five seconds, or a player gains <code>Flying</code>.</p>
<p>This is the halfway step to a full Entity Component System, where components hold only data and separate systems hold the logic (see the ECS subject).</p>`,
  uses:[`<b>Status effects</b> as components added and removed on the fly.`,
        `<b>Map objects</b> assembled from Interactable, Breakable and Lootable parts.`],
  gotchas:[`Using the class table as a key keeps lookups fast and typo-proof compared with string names.`,
           `Components that reach into other components through the owner create hidden coupling. Keep those calls few and obvious.`]
});

T({
  id:'cp-inject', title:'Injecting behaviour', short:'pass the strategy in', sig:'Enemy.new({ movement = Patrol, attack = Ranged })',
  ex:{code:`
local Movement = {
    patrol = function(state) state.x += 1 return "patrols to " .. state.x end,
    chase = function(state) state.x += 3 return "chases to " .. state.x end,
}

local function NewEnemy(name, move)
    local state = { x = 0 }
    return {
        Step = function() return name .. " " .. move(state) end,
        SetMove = function(newMove) move = newMove end,
    }
end

local guard = NewEnemy("Guard", Movement.patrol)
print(guard.Step())
guard.SetMove(Movement.chase)
print(guard.Step())`,
  steps:[
    [1, 'Behaviours are just functions in a table.', {Movement:'{ patrol, chase }'}],
    [14, 'The enemy gets its movement <b>passed in</b> when it\'s made, instead of hard-coding it or picking a subclass.', {guard:'{ Step, SetMove }  (move = patrol, x = 0)'}],
    [15, '', {guard:'{ Step, SetMove }  (move = patrol, x = 1)'}, 'Guard patrols to 1'],
    [16, 'And it can be swapped at runtime, for example when the guard spots the player.', {guard:'{ Step, SetMove }  (move = chase, x = 1)'}],
    [17, '', {guard:'{ Step, SetMove }  (move = chase, x = 4)'}, 'Guard chases to 4'],
  ]},
  body:`<p><b>Dependency injection</b> means an object is handed the things it relies on instead of reaching out for them. Here, the movement rule is a parameter. A subclass per movement type would multiply quickly (PatrolMeleeEnemy, ChaseRangedEnemy…). Injection gives every combination for free.</p>
<p>It's also what makes code testable. Pass in a fake DataStore or a fixed clock, and the object can't tell the difference.</p>`,
  uses:[`<b>AI behaviours</b> that change with state.`,
        `<b>Services</b> given their dependencies at startup (see Game architecture).`,
        `<b>Tests</b> with mock stores, mock time and mock random.`],
  gotchas:[`Too many injected parameters make construction painful. Group them in a config table with defaults.`]
});

T({
  id:'cp-trove', title:'Cleanup owners (Trove / Maid)', short:'one object owns everything to clean up', sig:'trove:Add(thing) ... trove:Clean()',
  ex:{code:`
local Trove = {}
Trove.__index = Trove
function Trove.new() return setmetatable({ items = {} }, Trove) end
function Trove:Add(item)
    table.insert(self.items, item)
    return item
end
function Trove:Clean()
    for i = #self.items, 1, -1 do
        local item = self.items[i]
        if type(item) == "function" then item()
        elseif type(item) == "table" and item.Destroy then item:Destroy() end
        self.items[i] = nil
    end
end

local trove = Trove.new()
trove:Add(function() print("disconnect input") end)
trove:Add({ Destroy = function() print("destroy effect") end })
trove:Add(function() print("stop music") end)
trove:Clean()
print(#trove.items)`,
  steps:[
    [17, 'One object whose only job is to remember what needs cleaning up.', {trove:'Trove{ items = { } }'}],
    [18, 'Anything with a cleanup action gets added the moment it\'s created.', {trove:'Trove{ items = { fn } }'}],
    [19, '', {trove:'Trove{ items = { fn, effect } }'}],
    [20, '', {trove:'Trove{ items = { fn, effect, fn } }'}],
    [21, '<code>Clean</code> undoes everything in <b>reverse</b> order, like unwinding a stack.', {trove:'Trove{ items = { } }'}, ['stop music', 'destroy effect', 'disconnect input']],
    [22, '', null, '0'],
  ]},
  body:`<p>Instead of every class remembering each connection, part and thread by hand, it <b>composes</b> one cleanup object. Things are added as they're made, and one <code>Clean()</code> in <code>Destroy</code> releases them all.</p>
<p>The community libraries <b>Trove</b> and <b>Maid</b> are polished versions of this. Real ones also handle <code>RBXScriptConnection</code> (<code>:Disconnect()</code>), Instances (<code>:Destroy()</code>) and threads (<code>task.cancel</code>).</p>`,
  uses:[`<b>Every object with connections</b>: characters, tools, UI screens.`,
        `<b>Round cleanup</b>: one trove per round, cleaned when the round ends.`,
        `<b>Nested lifetimes</b>: a trove can hold child troves.`],
  gotchas:[`Add things <b>immediately</b> after creating them, before any code that could error or yield.`,
           `Cleaning in reverse order matters when later things depend on earlier ones.`]
});

T({
  id:'cp-events', title:'Parts that talk through events', short:'owner relays, parts stay independent', sig:'health.Died → owner → loot:Drop()',
  ex:{code:`
local function Signal()
    local handlers = {}
    return {
        Connect = function(fn) table.insert(handlers, fn) end,
        Fire = function(...) for _, fn in handlers do fn(...) end end,
    }
end

local function NewHealth(max)
    local hp, died = max, Signal()
    return { Died = died, Damage = function(n)
        if hp <= 0 then return end
        hp -= n
        if hp <= 0 then died.Fire() end
    end }
end

local function NewLoot(item) return { Drop = function() print("dropped " .. item) end } end

local health, loot = NewHealth(10), NewLoot("gem")
health.Died.Connect(loot.Drop)
health.Died.Connect(function() print("play death sound") end)
health.Damage(4)
health.Damage(8)`,
  steps:[
    [20, 'Two parts that know nothing about each other.', {health:'{ Died, Damage }  (hp = 10)', loot:'{ Drop }'}],
    [21, 'The <b>owner</b> wires them together: when health dies, loot drops.'],
    [22, 'Any number of listeners can join.'],
    [23, 'Not dead yet.', {health:'{ Died, Damage }  (hp = 6)'}],
    [24, 'hp goes to −2, so Health fires <code>Died</code>. It has no idea who\'s listening.', {health:'{ Died, Damage }  (hp = -2)'}, ['dropped gem', 'play death sound']],
  ]},
  body:`<p>When parts need to react to each other, don't let them call each other directly. Each part <b>announces</b> what happened through a signal, and the owner (or setup code) connects announcements to reactions.</p>
<p>Health stays reusable. It works the same on a crate with no loot, or a boss with five reactions.</p>`,
  uses:[`<b>Death → loot, score, sound, respawn</b> without Health knowing about any of them.`,
        `<b>UI binding</b>: a stat part fires Changed, and the HUD listens.`],
  gotchas:[`Wiring spread across many files is hard to follow. Keep it in the constructor that assembles the parts.`,
           `Disconnect when the owner is destroyed (put the connections in its Trove).`]
});

T({
  id:'cp-decorator', title:'Decorators: wrapping an object', short:'same API, extra behaviour', sig:'Logged(store) -> object with the same methods',
  ex:{code:`
local store = {
    data = {},
    Get = function(self, key) return self.data[key] end,
    Set = function(self, key, value) self.data[key] = value end,
}

local function Logged(inner)
    return {
        Get = function(_, key)
            local value = inner:Get(key)
            print(\`get {key} -> {value}\`)
            return value
        end,
        Set = function(_, key, value)
            print(\`set {key} = {value}\`)
            inner:Set(key, value)
        end,
    }
end

local db = Logged(store)
db:Set("coins", 5)
db:Get("coins")`,
  steps:[
    [1, 'Something with a <code>Get</code>/<code>Set</code> API.', {store:'{ data = { }, Get, Set }'}],
    [21, '<code>Logged</code> returns a new object with the <b>same methods</b> that wraps the original.', {db:'{ Get, Set } → store'}],
    [22, 'The wrapper adds its behaviour, then passes the call on.', {store:'{ data = { coins = 5 }, Get, Set }'}, 'set coins = 5'],
    [23, '', null, 'get coins -> 5'],
  ]},
  body:`<p>A <b>decorator</b> wraps an object and offers the <b>same interface</b>, adding behaviour before or after passing each call on. Callers can't tell whether they hold the real thing or a wrapped one.</p>
<p>Decorators stack: <code>Cached(Retrying(Logged(store)))</code>. Each layer does one job.</p>`,
  uses:[`<b>Logging, caching, retrying and rate limiting</b> around DataStores or remotes.`,
        `<b>Debug builds</b> that wrap services with timing checks.`],
  gotchas:[`The wrapper must provide <b>every</b> method callers use. With <code>--!strict</code>, type it as the same interface so a missing one is caught.`]
});

T({
  id:'cp-data', title:'Assembling objects from data', short:'definitions → parts', sig:'Build(Defs.Goblin) -> entity with the listed parts',
  ex:{code:`
local Parts = {
    health = function(e, n) e.hp = n end,
    melee = function(e, dmg) e.attack = function() return e.name .. " hits " .. dmg end end,
    loot = function(e, item) e.drop = item end,
}

local Defs = {
    Goblin = { health = 30, melee = 5, loot = "coin" },
    Barrel = { health = 10, loot = "potion" },
}

local function Build(name)
    local e = { name = name }
    for part, arg in Defs[name] do
        Parts[part](e, arg)
    end
    return e
end

local g, b = Build("Goblin"), Build("Barrel")
print(g.attack(), g.drop, b.hp, b.attack)`,
  steps:[
    [1, 'Code knows how to add each <b>kind</b> of part.', {Parts:'{ health, melee, loot }'}],
    [7, 'Data says which parts each <b>thing</b> has. Designers can edit this without touching code.', {Defs:'{ Goblin = {…}, Barrel = {…} }'}],
    [20, 'Build a Goblin: each listed part\'s builder runs with its value.', {g:'{ name = "Goblin", hp = 30, attack = fn, drop = "coin" }'}],
    [20, 'The Barrel gets only health and loot.', {b:'{ name = "Barrel", hp = 10, drop = "potion" }'}],
    [21, '', null, 'Goblin hits 5 coin 10 nil'],
  ]},
  body:`<p>Once objects are made of parts, a <b>definition table</b> can describe them. Adding a new enemy means adding a few lines of data, not writing a class. This is how most large games handle hundreds of items and units.</p>
<p>Keep definitions in their own ModuleScripts, freeze them, and validate them at startup so a typo'd part name fails right away.</p>`,
  uses:[`<b>Items, enemies, abilities, quests</b> defined as data.`,
        `<b>Balancing</b>: tweak numbers in one place.`,
        `<b>Modding or admin tools</b> that create things from data.`],
  gotchas:[`An unknown part name crashes in <code>Build</code>. Check <code>Parts[part]</code> exists and report which definition is wrong.`,
           `Loop order over a dictionary isn't guaranteed. If parts depend on each other, give them an explicit order.`]
});

T({
  id:'cp-interface', title:'Interfaces and duck typing', short:'anything with the right methods fits', sig:'type Damageable = { TakeDamage: (self: any, n: number) -> () }',
  ex:{code:`
--!strict
type Damageable = { TakeDamage: (self: any, amount: number) -> () }

local function Explode(targets: { Damageable }, power: number)
    for _, target in targets do
        target:TakeDamage(power)
    end
end

local player = { hp = 100, TakeDamage = function(self, n) self.hp -= n end }
local wall = { cracks = 0, TakeDamage = function(self, _n) self.cracks += 1 end }

Explode({ player, wall }, 25)
print(player.hp, wall.cracks)`,
  steps:[
    [2, 'An <b>interface</b>: the shape something must have, not what it is.'],
    [4, '<code>Explode</code> accepts anything that has <code>TakeDamage</code>.'],
    [10, 'A player and a wall are unrelated, with no shared base class…', {player:'{ hp = 100, TakeDamage }', wall:'{ cracks = 0, TakeDamage }'}],
    [13, '…but both fit the shape, so both work. The type checker verifies it.', {player:'{ hp = 75, TakeDamage }', wall:'{ cracks = 1, TakeDamage }'}],
    [14, '', null, '75 1'],
  ]},
  body:`<p>Luau is <b>duck typed</b>: if it has a <code>TakeDamage</code> method, you can damage it. Table types in strict mode turn that into a checked contract, a <b>structural interface</b>. Anything with matching fields fits, no declaration needed.</p>
<p>Code written against small interfaces (Damageable, Interactable, Savable) works with every object, present and future, that provides them.</p>`,
  uses:[`<b>Explosions, AoE, traps</b> that hit players, NPCs and props alike.`,
        `<b>Save systems</b> that accept anything with <code>Serialize</code>.`],
  gotchas:[`Keep interfaces small. One or two methods is ideal. Big interfaces are hard to satisfy and hard to fake in tests.`]
});
})();
