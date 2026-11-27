(function(){
"use strict";
const T = Lab.subject({
  id:'patterns', title:'Design patterns', glyph:'pattern',
  blurb:'Proven shapes for common problems: signals, state machines, command and undo, pools, registries, event buses, middleware and flyweights.'
});

T({
  id:'dp-signal', title:'Signals (observer)', short:'Connect · Fire · Disconnect', sig:'signal:Connect(fn) -> connection   ·   signal:Fire(...)',
  ex:{code:`
local Signal = {}
Signal.__index = Signal
function Signal.new() return setmetatable({ handlers = {} }, Signal) end
function Signal:Connect(fn)
    local handlers = self.handlers
    handlers[fn] = true
    return { Disconnect = function() handlers[fn] = nil end }
end
function Signal:Fire(...)
    for fn in table.clone(self.handlers) do fn(...) end
end

local levelUp = Signal.new()
local conn = levelUp:Connect(function(lvl) print("HUD shows level", lvl) end)
levelUp:Connect(function(lvl) if lvl % 5 == 0 then print("reward chest!") end end)

levelUp:Fire(4)
levelUp:Fire(5)
conn.Disconnect()
levelUp:Fire(6)`,
  steps:[
    [13, 'A signal is a list of listeners.', {levelUp:'Signal{ handlers = { } }'}],
    [14, '<code>Connect</code> adds one and returns a connection that can remove it.', {levelUp:'Signal{ handlers = { hud } }', conn:'{ Disconnect }'}],
    [15, '', {levelUp:'Signal{ handlers = { hud, chest } }'}],
    [17, '<code>Fire</code> calls every listener with the arguments.', null, 'HUD shows level 4'],
    [18, '', null, ['HUD shows level 5', 'reward chest!']],
    [19, 'The HUD stops listening.', {levelUp:'Signal{ handlers = { chest } }'}],
    [20, 'Only the chest listener is left, and 6 isn\'t a multiple of 5.'],
  ]},
  body:`<p>A <b>signal</b> lets one piece of code announce "this happened" without knowing who cares. Listeners connect and disconnect freely. It's the <b>observer</b> pattern, and Roblox events (<code>.Touched</code>, <code>.Changed</code>) are built-in signals.</p>
<p><code>Fire</code> loops over a <b>copy</b> so a listener can disconnect itself (or others) mid-fire without breaking the loop.</p>`,
  uses:[`<b>Gameplay events</b>: LevelUp, Died, ItemPicked, RoundEnded.`,
        `<b>Decoupling</b> UI from game logic.`],
  gotchas:[`Dictionary order means listeners run in no guaranteed order. Use an array if order matters.`,
           `A listener that errors stops the rest in this simple version. Production signals (like the community <b>GoodSignal</b>) run each listener in its own thread.`,
           `Forgetting to disconnect leaks. See Closures › leaks.`]
});

T({
  id:'dp-state', title:'State machines', short:'one state at a time, clear transitions', sig:'machine:Transition("Running")  ·  state.Enter / Update / Exit',
  ex:{code:`
local States = {
    Waiting = { Enter = function(m) m.timer = 3 end,
        Update = function(m, dt) m.timer -= dt if m.timer <= 0 then return "Playing" end end },
    Playing = { Enter = function(m) m.timer = 5 print("GO!") end,
        Update = function(m, dt) m.timer -= dt if m.timer <= 0 then return "Ended" end end },
    Ended = { Enter = function() print("round over") end, Update = function() end },
}

local machine = { state = nil }
local function Set(name)
    machine.state = name
    print("->", name)
    States[name].Enter(machine)
end

Set("Waiting")
for _ = 1, 5 do
    local nextState = States[machine.state].Update(machine, 2)
    if nextState then Set(nextState) end
end`,
  steps:[
    [1, 'Each state is a table of Enter and Update functions.'],
    [16, 'Start in Waiting. Enter sets a 3-second countdown.', {machine:'{ state = "Waiting", timer = 3 }'}, '-> Waiting'],
    [18, 'Tick 1 (2 s): timer 1. Still waiting.', {machine:'{ state = "Waiting", timer = 1 }'}],
    [19, 'Tick 2: the timer drops below 0, so Update returns the next state\'s name.', {machine:'{ state = "Playing", timer = 5 }'}, ['-> Playing', 'GO!']],
    [18, 'Ticks 3 and 4: timer 3, then 1.', {machine:'{ state = "Playing", timer = 1 }'}],
    [19, 'Tick 5: time\'s up.', {machine:'{ state = "Ended", timer = -1 }'}, ['-> Ended', 'round over']],
  ]},
  body:`<p>A <b>state machine</b> holds exactly one current state. Each state owns its own behaviour, and transitions happen in one place. That replaces piles of booleans (<code>isWaiting</code>, <code>isPlaying</code>, <code>hasEnded</code>) that can disagree with each other.</p>
<p>States usually have <b>Enter</b> (set up), <b>Update</b> (per tick, which may ask to switch) and <b>Exit</b> (clean up).</p>`,
  uses:[`<b>Round flow</b>: Intermission → Playing → Results.`,
        `<b>Enemy AI</b>: Idle → Chase → Attack → Flee.`,
        `<b>Characters</b>: grounded, jumping, swimming, stunned.`],
  gotchas:[`Add an <code>Exit</code> to clean up what <code>Enter</code> started (connections, animations).`,
           `Restrict which transitions are allowed if illegal ones would break things.`,
           `When states start to need sub-states, look at hierarchical state machines or behaviour trees.`]
});

T({
  id:'dp-command', title:'Commands and undo', short:'actions as objects', sig:'{ Do = fn, Undo = fn }  ·  history stack',
  ex:{code:`
local blocks = {}
local history = {}

local function Place(x)
    return {
        Do = function() blocks[x] = true end,
        Undo = function() blocks[x] = nil end,
        name = "place " .. x,
    }
end

local function Run(cmd) cmd.Do() table.insert(history, cmd) end
local function Undo()
    local cmd = table.remove(history)
    if cmd then cmd.Undo() print("undid " .. cmd.name) end
end

Run(Place(1))
Run(Place(2))
Undo()
print(blocks[1], blocks[2], #history)`,
  steps:[
    [4, 'A <b>command</b> is a table that knows how to do <b>and</b> undo one action.'],
    [18, 'Run it and remember it.', {blocks:'{ [1] = true }', history:'{ place 1 }'}],
    [19, '', {blocks:'{ [1] = true, [2] = true }', history:'{ place 1, place 2 }'}],
    [20, 'Undo pops the last command and reverses it.', {blocks:'{ [1] = true }', history:'{ place 1 }'}, 'undid place 2'],
    [21, '', null, 'true nil 1'],
  ]},
  body:`<p>Turning actions into objects (<b>commands</b>) means you can store them, undo them, replay them, send them over the network or queue them. Undo is just a stack of commands.</p>
<p>Add a second stack for <b>redo</b>: Undo moves a command onto it, and running a new command clears it.</p>`,
  uses:[`<b>Building games</b> and level editors with undo/redo.`,
        `<b>Input replays</b> and ghost runs.`,
        `<b>Networked actions</b>: the client sends commands, the server validates and runs them.`],
  gotchas:[`Undo must restore exactly what Do changed, including what was there before (placing over an existing block).`,
           `Cap the history length so it doesn't grow forever.`]
});

T({
  id:'dp-pool', title:'Object pools', short:'reuse instead of create/destroy', sig:'pool:Get() · pool:Release(obj)',
  ex:{code:`
local created = 0
local Pool = { free = {} }

function Pool.Get()
    local obj = table.remove(Pool.free)
    if not obj then
        created += 1
        obj = { id = created }
    end
    obj.active = true
    return obj
end

function Pool.Release(obj)
    obj.active = false
    table.insert(Pool.free, obj)
end

local a = Pool.Get()
local b = Pool.Get()
Pool.Release(a)
local c = Pool.Get()
print(created, c.id, c == a)`,
  steps:[
    [19, 'The pool is empty, so make a new object.', {created:'1', a:'{ id = 1, active = true }'}],
    [20, '', {created:'2', b:'{ id = 2, active = true }'}],
    [21, 'Done with <code>a</code>: it goes back on the free list instead of being thrown away.', {a:'{ id = 1, active = false }', 'Pool.free':'{ a }'}],
    [22, 'The next Get reuses it. Nothing new is created.', {c:'{ id = 1, active = true }', 'Pool.free':'{ }'}],
    [23, '', null, '2 1 true'],
  ]},
  body:`<p>Creating and destroying things constantly (bullets, effects, damage numbers) costs time and causes garbage-collection spikes, and for Instances it's especially slow. A <b>pool</b> keeps released objects and hands them out again.</p>
<p>Every Get must fully reset the object. Leftover state from its last life is the classic pool bug.</p>`,
  uses:[`<b>Projectiles, hit effects, floating text</b>.`,
        `<b>Parts</b> for trails or debris: move them away and hide them instead of <code>:Destroy()</code>.`],
  gotchas:[`Releasing the same object twice puts it in the free list twice, so two users share it. Guard with the <code>active</code> flag.`,
           `Don't pool things that are rare or cheap. It adds complexity for nothing.`]
});

T({
  id:'dp-registry', title:'Registries and factories', short:'look things up by name', sig:'Registry.Register("Fireball", Fireball)  ·  Registry.Create("Fireball")',
  ex:{code:`
local Registry = {}
local classes = {}

function Registry.Register(name: string, class)
    assert(not classes[name], "duplicate: " .. name)
    classes[name] = class
end

function Registry.Create(name: string, ...)
    local class = classes[name]
    if not class then return nil, "unknown ability " .. name end
    return class.new(...)
end

Registry.Register("Dash", { new = function(power) return { kind = "Dash", power = power } end })
Registry.Register("Heal", { new = function(power) return { kind = "Heal", power = power } end })

print(Registry.Create("Heal", 30).kind)
print(Registry.Create("Teleport"))`,
  steps:[
    [2, 'A private map from name to class.', {classes:'{ }'}],
    [15, 'Each ability registers itself once.', {classes:'{ Dash = class }'}],
    [16, '', {classes:'{ Dash = class, Heal = class }'}],
    [18, 'The <b>factory</b> creates by name. Data (a save file, a remote, a config) can say "Heal" without the code needing an if/elseif chain.', null, 'Heal'],
    [19, 'Unknown names return a clear error instead of crashing.', null, 'nil unknown ability Teleport'],
  ]},
  body:`<p>A <b>registry</b> maps names (or IDs) to classes or definitions. A <b>factory</b> creates objects from those names. Together they turn plain data, like <code>"Heal"</code> in a save file, into live objects, and adding a new type is just one <code>Register</code> call.</p>`,
  uses:[`<b>Loading saved items</b> by ID.`,
        `<b>Abilities, game modes, NPC types</b> picked from data.`,
        `<b>Plugin systems</b>: each module in a folder registers itself.`],
  gotchas:[`Never create objects from client-sent names on the server without checking the player is allowed that type.`,
           `Register everything at startup, before anything calls Create.`]
});

T({
  id:'dp-bus', title:'Event bus and queued events', short:'publish now, handle later', sig:'Bus.Publish(topic, data)  ·  Bus.Flush()',
  ex:{code:`
local Bus = { subs = {}, queue = {} }

function Bus.Subscribe(topic, fn)
    Bus.subs[topic] = Bus.subs[topic] or {}
    table.insert(Bus.subs[topic], fn)
end
function Bus.Publish(topic, data)
    table.insert(Bus.queue, { topic = topic, data = data })
end
function Bus.Flush()
    local batch = Bus.queue
    Bus.queue = {}
    for _, event in batch do
        for _, fn in Bus.subs[event.topic] or {} do fn(event.data) end
    end
end

Bus.Subscribe("kill", function(d) print(d.by .. " scored") end)
Bus.Subscribe("kill", function(d) print("feed: " .. d.by .. " > " .. d.victim) end)
Bus.Publish("kill", { by = "Ana", victim = "Bo" })
print("end of combat step")
Bus.Flush()`,
  steps:[
    [18, 'Listeners subscribe to a <b>topic</b>, not to a specific object.', {'Bus.subs':'{ kill = { score } }'}],
    [19, '', {'Bus.subs':'{ kill = { score, feed } }'}],
    [20, '<code>Publish</code> doesn\'t call anyone yet. It just queues the event.', {'Bus.queue':'{ kill(Ana → Bo) }'}],
    [21, 'Combat finishes its work undisturbed.', null, 'end of combat step'],
    [22, 'At a safe point, <code>Flush</code> delivers everything queued.', {'Bus.queue':'{ }'}, ['Ana scored', 'feed: Ana > Bo']],
  ]},
  body:`<p>An <b>event bus</b> is a central signal hub keyed by topic. Publishers and subscribers only share the topic name and the data shape, never references to each other.</p>
<p><b>Queueing</b> events and delivering them at a known point (end of frame, end of step) avoids surprises. A listener can't change the world in the middle of the code that published the event.</p>`,
  uses:[`<b>Kill feeds, achievements, analytics</b> all reacting to the same gameplay events.`,
        `<b>Cross-system messages</b> where direct requires would create cycles.`],
  gotchas:[`Topic strings are typo-prone. Keep them in a frozen constants table.`,
           `A global bus can become "spooky action at a distance". Log published events while debugging.`]
});

T({
  id:'dp-middleware', title:'Middleware chains', short:'each step can pass on or stop', sig:'Use(function(req, next) ... next() end)',
  ex:{code:`
local chain = {}
local function Use(fn) table.insert(chain, fn) end

local function Handle(request)
    local i = 0
    local function nextStep()
        i += 1
        local step = chain[i]
        if step then return step(request, nextStep) end
    end
    return nextStep()
end

Use(function(req, nxt) if req.rate > 5 then return "rate limited" end return nxt() end)
Use(function(req, nxt) if type(req.item) ~= "string" then return "bad item" end return nxt() end)
Use(function(req) return "bought " .. req.item end)

print(Handle({ rate = 1, item = "sword" }))
print(Handle({ rate = 1, item = 42 }))
print(Handle({ rate = 9, item = "sword" }))`,
  steps:[
    [14, 'Step 1: a rate limiter.', {chain:'{ rate }'}],
    [15, 'Step 2: input validation.', {chain:'{ rate, validate }'}],
    [16, 'Step 3: the real work.', {chain:'{ rate, validate, buy }'}],
    [18, 'A good request passes every step, each calling <code>next</code>.', null, 'bought sword'],
    [19, 'A bad item stops at step 2. The purchase never runs.', null, 'bad item'],
    [20, 'Spam stops at step 1.', null, 'rate limited'],
  ]},
  body:`<p><b>Middleware</b> is a chain of functions that each get the request and a <code>next</code> function. Each one can reject, change the request, or pass it on. Cross-cutting checks are written once and applied to every handler in the same order.</p>`,
  uses:[`<b>Remote handlers</b>: rate limit → validate types → check permissions → run.`,
        `<b>Chat commands</b>: parse → admin check → execute.`,
        `<b>Damage pipelines</b>: shields → armor → resistances → apply.`],
  gotchas:[`Forgetting <code>return next()</code> silently drops the request.`,
           `Order matters. Cheap checks (rate limits) go first.`]
});

T({
  id:'dp-flyweight', title:'Flyweights: shared data', short:'big shared part + small per-object part', sig:'{ def = Defs.Sword, durability = 40 }',
  ex:{code:`
local Defs = table.freeze({
    sword = table.freeze({ name = "Iron Sword", damage = 12, icon = "rbxassetid://1", lore = "..." }),
})

local function NewItem(defId)
    return { def = Defs[defId], durability = 100 }
end

local inventory = {}
for i = 1, 3 do inventory[i] = NewItem("sword") end
inventory[2].durability = 55

print(inventory[1].def == inventory[3].def, inventory[2].def.damage, inventory[2].durability)`,
  steps:[
    [1, 'Everything that\'s the same for every Iron Sword lives in <b>one</b> frozen definition.', {Defs:'{ sword = { name, damage, icon, lore } }  frozen'}],
    [10, 'Each item only stores what differs: its durability, plus a <b>reference</b> to the shared definition.', {inventory:'{ {def→sword, 100}, {def→sword, 100}, {def→sword, 100} }'}],
    [11, '', {inventory:'{ {def→sword, 100}, {def→sword, 55}, {def→sword, 100} }'}],
    [13, 'All three point at the same definition table, so nothing was copied.', null, 'true 12 55'],
  ]},
  body:`<p>The <b>flyweight</b> pattern splits an object into <b>intrinsic</b> data shared by all copies (name, stats, icon) and <b>extrinsic</b> data that's per-object (durability, owner). Thousands of items then cost little more than thousands of small tables.</p>
<p>Freezing the shared definition stops one item's code from editing every item at once.</p>`,
  uses:[`<b>Inventories</b> with many copies of the same item.`,
        `<b>Tiles, trees, projectiles</b> sharing type data.`,
        `<b>Saving</b>: only the per-item part plus a def ID needs saving.`],
  gotchas:[`Upgrades that change "damage" for one item belong in the per-item part (<code>bonusDamage</code>), never in the shared def.`]
});
})();
