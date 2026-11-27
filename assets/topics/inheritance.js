(function(){
"use strict";
const T = Lab.subject({
  id:'inherit', title:'Inheritance structures', glyph:'inherit',
  blurb:'Building class hierarchies: subclasses, calling the parent, overrides, IsA checks, abstract bases, mixins and when to stop.'
});

T({
  id:'ih-basic', title:'A subclass', short:'setmetatable(Sub, { __index = Base })', sig:'local Sub = setmetatable({}, { __index = Base }); Sub.__index = Sub',
  ex:{code:`
local Animal = {}
Animal.__index = Animal
function Animal.new(name) return setmetatable({ name = name }, Animal) end
function Animal:Speak() return self.name .. " makes a sound" end
function Animal:Eat() return self.name .. " eats" end

local Dog = setmetatable({}, { __index = Animal })
Dog.__index = Dog
function Dog:Speak() return self.name .. " barks" end

local rex = setmetatable({ name = "Rex" }, Dog)
print(rex:Speak())
print(rex:Eat())`,
  steps:[
    [1, 'The <b>base class</b>, built the usual way.', {Animal:'{ __index, new, Speak, Eat }'}],
    [7, '<code>Dog</code> is a class whose own missing keys fall back to <code>Animal</code>.', {Dog:'{ } → Animal'}],
    [8, 'Instances of Dog look things up in Dog.', {Dog:'{ __index = Dog } → Animal'}],
    [9, 'Dog <b>overrides</b> <code>Speak</code>.', {Dog:'{ __index, Speak } → Animal'}],
    [11, 'An instance of Dog.', {rex:'Dog{ name = "Rex" }'}],
    [12, 'Lookup: <code>rex</code> → Dog. Dog has <code>Speak</code>, so it\'s used.', null, 'Rex barks'],
    [13, 'Lookup: <code>rex</code> → Dog (no <code>Eat</code>) → Animal. That\'s <b>inherited</b> behaviour.', null, 'Rex eats'],
  ]},
  body:`<p>Inheritance in Luau is just a longer <code>__index</code> chain: <b>instance → subclass → base class</b>. The subclass table gets its own metatable pointing at the base, and still sets <code>Sub.__index = Sub</code> for its instances.</p>
<p>A method on the subclass hides the base version (an <b>override</b>). Anything the subclass doesn't define is found further down the chain.</p>`,
  uses:[`<b>Families of similar things</b> that share most behaviour: weapons, enemies, UI buttons.`,
        `<b>Framework base classes</b> like Component or State that your classes extend.`],
  gotchas:[`Set the metatable on the <b>class</b> (<code>setmetatable(Dog, …)</code>) <b>and</b> set <code>Dog.__index = Dog</code>. Missing either breaks the chain.`,
           `Every level adds a lookup step for missed keys. Deep chains are slower and harder to follow.`]
});

T({
  id:'ih-super', title:'Calling the parent', short:'Base.new(...) then re-tag · Base.Method(self)', sig:'local self = Base.new(...); setmetatable(self, Sub)   ·   Base.Method(self, ...)',
  ex:{code:`
local Weapon = {}
Weapon.__index = Weapon
function Weapon.new(name, damage)
    return setmetatable({ name = name, damage = damage }, Weapon)
end
function Weapon:Describe() return \`{self.name} ({self.damage} dmg)\` end

local Bow = setmetatable({}, { __index = Weapon })
Bow.__index = Bow
function Bow.new(name, damage, range)
    local self = Weapon.new(name, damage)
    setmetatable(self, Bow)
    self.range = range
    return self
end
function Bow:Describe()
    return Weapon.Describe(self) .. \`, range {self.range}\`
end

print(Bow.new("Longbow", 12, 80):Describe())`,
  steps:[
    [20, 'Build a Bow.'],
    [11, 'Let the <b>parent constructor</b> set up the fields every weapon has.', {self:'Weapon{ name = "Longbow", damage = 12 }'}],
    [12, 'It came back tagged as a Weapon. Re-tag it as a Bow so Bow\'s methods are found first.', {self:'Bow{ name = "Longbow", damage = 12 }'}],
    [13, 'Then add the Bow-only field.', {self:'Bow{ name = "Longbow", damage = 12, range = 80 }'}],
    [17, 'The override calls the <b>parent\'s</b> version explicitly with <code>Weapon.Describe(self)</code>…'],
    [6, '', null],
    [17, '…and adds to it.', {self:null}],
    [20, '', null, 'Longbow (12 dmg), range 80'],
  ]},
  body:`<p>There's no <code>super</code> keyword. You call the parent by name:</p>
<ul><li><b>Constructor</b>: call <code>Base.new(...)</code> to build the shared fields, then <code>setmetatable(self, Sub)</code> and add your own fields.</li>
<li><b>Methods</b>: <code>Base.Method(self, ...)</code> with a <b>dot</b>, passing <code>self</code> yourself. <code>self:Method()</code> would just call your own override again, forever.</li></ul>`,
  uses:[`<b>Extending behaviour</b>: a Boss's <code>TakeDamage</code> runs the normal one, then checks phase changes.`,
        `<b>Adding fields</b> on top of a base constructor.`],
  gotchas:[`If the base constructor does something that depends on the metatable (calling a method that the subclass overrides), it runs the <b>base</b> version, because the re-tag hasn't happened yet. Some codebases pass the class into <code>Base.new</code> to avoid this.`,
           `Hard-coding <code>Weapon</code> inside <code>Bow</code> means renaming or inserting a middle class needs edits. That's acceptable; just be aware.`]
});

T({
  id:'ih-template', title:'Template methods and hooks', short:'base defines the flow, subclasses fill gaps', sig:'function Base:Run() self:Before(); self:Do(); self:After() end',
  ex:{code:`
local Ability = {}
Ability.__index = Ability
function Ability:CanUse(user) return user.mana >= self.cost end
function Ability:Activate(user)
    if not self:CanUse(user) then return "not enough mana" end
    user.mana -= self.cost
    return self:Effect(user)
end
function Ability:Effect(_user) return "nothing happens" end

local Heal = setmetatable({ cost = 20 }, { __index = Ability })
Heal.__index = Heal
function Heal:Effect(user) user.hp += 30 return "healed to " .. user.hp end

local spell = setmetatable({}, Heal)
local player = { mana = 25, hp = 50 }
print(spell:Activate(player))
print(spell:Activate(player))`,
  steps:[
    [5, 'The base class owns the <b>flow</b>: check, pay, then run the effect. Subclasses don\'t repeat it.'],
    [9, 'A default <b>hook</b> that subclasses replace.'],
    [13, '<code>Heal</code> only supplies what\'s different: its cost and its effect.', {Heal:'{ cost = 20, __index, Effect } → Ability'}],
    [17, 'Calls the base <code>Activate</code>. <code>self:CanUse</code> is found on Ability, and <code>self.cost</code> on Heal.', {player:'{ mana = 25, hp = 50 }'}],
    [7, 'Mana is paid, then <code>self:Effect</code> finds Heal\'s override.', {player:'{ mana = 5, hp = 80 }'}],
    [17, '', null, 'healed to 80'],
    [18, 'Only 5 mana left, so the base flow stops early.', null, 'not enough mana'],
  ]},
  body:`<p>The <b>template method</b> pattern puts the fixed sequence of steps in the base class and leaves named <b>hooks</b> for subclasses to fill in. The rules (mana checks, cooldowns, logging) can't be skipped or copied wrongly, because subclasses never write that part.</p>`,
  uses:[`<b>Abilities and weapons</b>: shared cooldown and cost rules, custom effects.`,
        `<b>Game states</b>: Enter / Update / Exit hooks driven by one state machine.`,
        `<b>UI screens</b>: Open runs the animation and calls <code>OnOpen</code>.`],
  gotchas:[`Keep the hooks few and clearly named (<code>OnX</code>, <code>Effect</code>). Overriding the flow method itself defeats the purpose.`]
});

T({
  id:'ih-chain', title:'Three levels deep', short:'Entity → Enemy → Boss', sig:'Boss → Enemy → Entity',
  ex:{code:`
local Entity = {}
Entity.__index = Entity
function Entity:Describe() return "entity " .. self.id end

local Enemy = setmetatable({}, { __index = Entity })
Enemy.__index = Enemy
function Enemy:Attack() return "attacks for " .. self.damage end

local Boss = setmetatable({}, { __index = Enemy })
Boss.__index = Boss
function Boss:Attack() return Enemy.Attack(self) .. " twice" end

local dragon = setmetatable({ id = 7, damage = 40 }, Boss)
print(dragon:Attack())
print(dragon:Describe())
print(getmetatable(dragon) == Boss, getmetatable(Boss).__index == Enemy)`,
  steps:[
    [13, 'A Boss instance.', {dragon:'Boss{ id = 7, damage = 40 }'}],
    [14, '<code>Attack</code>: found on <b>Boss</b> (1 hop). It calls Enemy\'s version and adds to it.', null, 'attacks for 40 twice'],
    [15, '<code>Describe</code>: not on dragon, not on Boss, not on Enemy, found on <b>Entity</b> (3 hops).', null, 'entity 7'],
    [16, 'You can walk the chain yourself with <code>getmetatable</code>.', null, 'true true'],
  ]},
  body:`<p>Each level is one more table in the <code>__index</code> chain. Lookups for methods defined low down walk through every level above them.</p>
<p>Two or three levels are common and fine. Past that, hierarchies tend to get rigid. A change to the base ripples everywhere, and new kinds of thing don't fit the tree. That's when composition (next subject) usually wins.</p>`,
  uses:[`<b>Entity → Character → Player/NPC</b> style hierarchies in frameworks.`,
        `<b>UI</b>: Widget → Button → IconButton.`],
  gotchas:[`If you call a deep inherited method in a hot loop, cache it in a local (<code>local describe = Entity.Describe</code>), or flatten the class (next topics).`,
           `Debugging "where does this method come from?" gets harder with every level. Name overrides clearly.`]
});

T({
  id:'ih-isa', title:'IsA: checking the family', short:'walk the metatable chain', sig:'IsA(obj, Class) -> boolean',
  ex:{code:`
local function IsA(obj, class): boolean
    local mt = getmetatable(obj)
    while mt do
        if mt == class then return true end
        local parentMeta = getmetatable(mt)
        mt = parentMeta and parentMeta.__index
    end
    return false
end

local Item = {}; Item.__index = Item
local Tool = setmetatable({}, { __index = Item }); Tool.__index = Tool
local Food = setmetatable({}, { __index = Item }); Food.__index = Food

local hammer = setmetatable({}, Tool)
print(IsA(hammer, Tool), IsA(hammer, Item), IsA(hammer, Food))`,
  steps:[
    [16, 'Is the hammer a Tool?', {obj:'hammer', class:'Tool'}],
    [2, 'Its metatable is Tool.', {mt:'Tool'}],
    [4, 'Match: true.'],
    [16, 'Is it an Item? Start at Tool…', {class:'Item', mt:'Tool'}],
    [6, 'Tool\'s metatable is <code>{ __index = Item }</code>, so step up to Item.', {mt:'Item'}],
    [4, 'Match: true.'],
    [16, 'Is it Food? Tool → Item → Item has no metatable → stop.', {class:'Food', mt:'nil'}],
    [16, '', {obj:null, class:null, mt:null}, 'true true false'],
  ]},
  body:`<p>Roblox Instances have <code>:IsA("BasePart")</code>. Your own classes can have the same by walking up the chain of metatables until you find the class or run out.</p>
<p>Many codebases put this on the base class as <code>function Base:IsA(class)</code>, or give each class a <code>ClassName</code> string and check that.</p>`,
  uses:[`<b>Damage rules</b>: bonus against anything that IsA Undead.`,
        `<b>Validating arguments</b> in public APIs.`],
  gotchas:[`Lots of IsA checks spread through your code usually means behaviour is in the wrong place. Prefer a method each subclass overrides.`,
           `If a class's <code>__index</code> is a function (as in multiple inheritance), this walk can't follow it.`]
});

T({
  id:'ih-abstract', title:'Abstract base classes', short:'methods that must be overridden', sig:'function Base:Update() error("Update not implemented", 2) end',
  ex:{code:`
local State = {}
State.__index = State
function State:Enter() end
function State:Update(_dt) error(\`{self.name} must implement Update\`, 2) end

local Idle = setmetatable({ name = "Idle" }, { __index = State })
Idle.__index = Idle
function Idle:Update(dt) return "idling " .. dt end

local Broken = setmetatable({ name = "Broken" }, { __index = State })
Broken.__index = Broken

print(setmetatable({}, Idle):Update(0.5))
print(pcall(function() return setmetatable({}, Broken):Update(0.5) end))`,
  steps:[
    [3, '<code>Enter</code> has an empty default, so overriding it is optional.'],
    [4, '<code>Update</code> errors by default, so overriding it is <b>required</b>.'],
    [13, 'Idle implements it.', null, 'idling 0.5'],
    [14, 'Broken forgot. The base version runs and errors with a clear message, pointing at the caller (level 2).', null, 'false ServerScriptService.Script:14: Broken must implement Update'],
  ]},
  body:`<p>An <b>abstract</b> base class is never used directly. It exists to define what every subclass must provide. Luau has no keyword for this, so the convention is a base method that errors with a helpful message.</p>
<p>In <code>--!strict</code> code you can also describe the required methods as a <b>type</b> and have the checker enforce them. See the Types subject.</p>`,
  uses:[`<b>State machines</b>: every state must implement Update.`,
        `<b>Plugin-style systems</b>: every game mode must implement Start and End.`],
  gotchas:[`The error only fires when the method is called, which may be late. A startup check that every registered class overrides the method catches it earlier.`]
});

T({
  id:'ih-mixins', title:'Mixins: borrowing behaviour', short:'copy functions into a class', sig:'for name, fn in Mixin do Class[name] = fn end',
  ex:{code:`
local Damageable = {
    TakeDamage = function(self, n) self.hp = math.max(0, self.hp - n) end,
    IsDead = function(self) return self.hp == 0 end,
}
local Flammable = {
    Ignite = function(self) self.burning = true end,
}

local function Mix(class, ...)
    for _, mixin in { ... } do
        for name, fn in mixin do class[name] = fn end
    end
    return class
end

local Crate = Mix({}, Damageable, Flammable)
Crate.__index = Crate

local box = setmetatable({ hp = 10 }, Crate)
box:Ignite()
box:TakeDamage(15)
print(box.burning, box:IsDead())`,
  steps:[
    [1, 'Small bundles of related methods that aren\'t classes on their own.', {Damageable:'{ TakeDamage, IsDead }', Flammable:'{ Ignite }'}],
    [16, '<code>Mix</code> copies every function into the new class table.', {Crate:'{ TakeDamage, IsDead, Ignite }'}],
    [19, '', {box:'Crate{ hp = 10 }'}],
    [20, 'Found directly on Crate. There is no chain to walk.', {box:'Crate{ hp = 10, burning = true }'}],
    [21, '', {box:'Crate{ hp = 0, burning = true }'}],
    [22, '', null, 'true true'],
  ]},
  body:`<p>A <b>mixin</b> is a table of methods that gets <b>copied</b> into a class. A class can take several mixins, which single-chain inheritance can't do, and lookups are fast because everything ends up on one table.</p>
<p>It's a middle ground between inheritance and composition. Behaviour is shared, but the object is still one flat thing.</p>`,
  uses:[`<b>Cross-cutting abilities</b>: Damageable, Flammable, Interactable, Savable.`,
        `<b>Utility methods</b> shared by unrelated classes (a <code>Signal</code> mixin that adds Connect/Fire).`],
  gotchas:[`If two mixins define the same name, the last one wins, silently. Check for clashes in <code>Mix</code> if that matters.`,
           `Mixins share methods, not data. Each class must still set up the fields the mixin expects (<code>hp</code> here).`]
});

T({
  id:'ih-multi', title:'Multiple inheritance with __index functions', short:'search several parents', sig:'__index = function(t, k) for _, p in parents do ... end end',
  ex:{code:`
local function Inherit(...)
    local parents = { ... }
    local class = {}
    class.__index = class
    return setmetatable(class, {
        __index = function(_, key)
            for _, parent in parents do
                local value = parent[key]
                if value ~= nil then return value end
            end
            return nil
        end,
    })
end

local Swimmer = { Swim = function() return "swims" end }
local Flyer = { Fly = function() return "flies" end, Swim = function() return "dives" end }
local Duck = Inherit(Swimmer, Flyer)

local d = setmetatable({}, Duck)
print(d.Swim(), d.Fly())`,
  steps:[
    [18, 'Duck searches two parents, in order.', {Duck:'{ __index = Duck } → search(Swimmer, Flyer)'}],
    [21, '<code>Swim</code>: not on d, not on Duck. Duck\'s metatable function asks Swimmer first and finds it.', {key:'"Swim"', parent:'Swimmer'}],
    [21, '<code>Fly</code>: Swimmer doesn\'t have it; Flyer does.', {key:'"Fly"', parent:'Flyer'}],
    [21, 'Flyer\'s <code>Swim</code> is never seen, because the first parent wins.', {key:null, parent:null}, 'swims flies'],
  ]},
  body:`<p>When <code>__index</code> is a function, it can search any number of parents. That's <b>multiple inheritance</b>, and the order of the list decides who wins when two parents share a method.</p>
<p>It works, but every miss runs a Luau function and a loop, which is much slower than a table chain. Many implementations copy found methods into the class the first time (<code>rawset(class, key, value)</code>) to speed it up.</p>`,
  uses:[`<b>Rarely needed in games.</b> Mixins or composition usually say the same thing more clearly.`,
        `<b>Porting code</b> from languages that rely on it.`],
  gotchas:[`"Diamond" hierarchies (two parents sharing a grandparent) get confusing fast.`,
           `Your IsA walk must understand the parent list. A plain metatable walk can't follow function <code>__index</code>.`]
});

T({
  id:'ih-limits', title:'When inheritance goes wrong', short:'the rigid tree problem', sig:'is-a (inheritance) vs has-a (composition)',
  ex:{code:`
-- A tree that looked fine at first:
--   Enemy
--   ├── MeleeEnemy
--   └── RangedEnemy
--
-- Then design asks for an enemy that does both,
-- and a friendly NPC that shoots.

local Shooting = { Shoot = function(self) return self.name .. " shoots" end }
local Melee = { Swing = function(self) return self.name .. " swings" end }

local hybrid = { name = "Spellblade", parts = { Shooting, Melee } }
local guard = { name = "Guard", parts = { Shooting } }

local function Can(obj, action)
    for _, part in obj.parts do
        if part[action] then return part[action](obj) end
    end
    return obj.name .. " can't " .. action
end

print(Can(hybrid, "Shoot"), "|", Can(hybrid, "Swing"))
print(Can(guard, "Shoot"), "|", Can(guard, "Swing"))`,
  steps:[
    [1, 'Inheritance forces each thing into <b>one</b> branch of a tree.'],
    [6, 'Real game design rarely respects the tree. "Both" and "neither" show up quickly.'],
    [9, 'Instead, make behaviours separate pieces…', {Shooting:'{ Shoot }', Melee:'{ Swing }'}],
    [12, '…and give each object the pieces it needs. That\'s <b>composition</b>.', {hybrid:'{ name = "Spellblade", parts = { Shooting, Melee } }', guard:'{ name = "Guard", parts = { Shooting } }'}],
    [22, '', null, 'Spellblade shoots | Spellblade swings'],
    [23, 'A non-enemy can shoot without inheriting from Enemy.', null, "Guard shoots | Guard can't Swing"],
  ]},
  body:`<p>Inheritance says <b>"is a"</b>: a Boss <i>is an</i> Enemy. It works well when the categories are stable and every child really is a special case of its parent.</p>
<p>It breaks down when features cut across the tree (flying, burning, shooting), because each object can sit in only one branch. You end up copying code between branches, or piling everything into the base class.</p>
<p><b>Composition</b> says <b>"has a"</b>: this object <i>has</i> a Shooting part and a Health part. The next subject covers it in depth.</p>`,
  uses:[`<b>Deciding structure</b> before a system grows: draw the tree, then ask "what about one that does both?"`,
        `<b>Refactoring</b> a base class that has become a dumping ground.`],
  gotchas:[`"Prefer composition over inheritance" is a guideline, not a law. Shallow, stable hierarchies (State → specific states) are perfectly good.`]
});
})();
