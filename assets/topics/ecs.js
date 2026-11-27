(function(){
"use strict";
const T = Lab.subject({
  id:'ecs', title:'Entity component systems', glyph:'ecs', level:'Advanced',
  blurb:'Data-oriented design: entities as IDs, components as plain data, systems as loops over queries, tags, one-frame events, system order and storage layouts.'
});

const WORLD = `
local nextId = 0
local components = {}            -- components[Name][entity] = data

local function Spawn(parts)
    nextId += 1
    for name, data in parts do
        components[name] = components[name] or {}
        components[name][nextId] = data
    end
    return nextId
end
`;

T({
  id:'ec-idea', title:'Entities, components, systems', short:'IDs · data · loops', sig:'entity = number · component = data table · system = function(world, dt)',
  ex:{code:WORLD + `
local function MovementSystem(dt)
    for e, vel in components.Velocity do
        local pos = components.Position[e]
        if pos then pos.x += vel.x * dt end
    end
end

local player = Spawn({ Position = { x = 0 }, Velocity = { x = 4 } })
local tree = Spawn({ Position = { x = 10 } })

MovementSystem(0.5)
print(components.Position[player].x, components.Position[tree].x)`,
  steps:[
    [1, 'An <b>entity</b> is just a number.', {nextId:'0'}],
    [2, '<b>Components</b> are plain data, stored per component type and keyed by entity.', {components:'{ }'}],
    [20, 'The player has Position and Velocity.', {nextId:'1', components:'{ Position = { [1] = {x=0} }, Velocity = { [1] = {x=4} } }'}],
    [21, 'A tree has only Position. No class needed.', {nextId:'2', components:'{ Position = { [1], [2] = {x=10} }, Velocity = { [1] } }'}],
    [14, 'A <b>system</b> is a loop over entities that have the components it needs. Only entities with Velocity are visited, so the tree is never touched.'],
    [23, '', {components:'{ Position = { [1] = {x=2}, [2] = {x=10} }, … }'}],
    [24, '', null, '2 10'],
  ]},
  body:`<p>An <b>ECS</b> splits objects into three things:</p>
<ul><li><b>Entities</b>: IDs. No data, no behaviour.</li><li><b>Components</b>: plain data (Position, Health, Burning), attached to entities.</li><li><b>Systems</b>: functions that run every frame over all entities with a certain set of components.</li></ul>
<p>Behaviour comes from which components an entity has, not from a class. Adding <code>Burning</code> to anything makes it burn, because the burning system will now find it. Community libraries such as <b>Matter</b> and <b>jecs</b> are full ECS implementations for Roblox.</p>`,
  uses:[`<b>Games with many similar things</b>: hundreds of NPCs, projectiles, crops, units.`,
        `<b>Systemic gameplay</b> where features combine freely (wet + electric, burning + wooden).`],
  gotchas:[`ECS is a big shift. For small games, classes and composition are simpler.`,
           `Entities aren't Instances. Keep a mapping (a <code>Model</code> component) for the visible part.`]
});

T({
  id:'ec-query', title:'Queries over several components', short:'Query("Health", "Burning")', sig:'for e, a, b in Query("A", "B") do ... end',
  ex:{code:WORLD + `
local function Query(first, ...)
    local others = { ... }
    return coroutine.wrap(function()
        for e, a in components[first] or {} do
            local row = { a }
            local ok = true
            for _, name in others do
                local c = components[name] and components[name][e]
                if c == nil then ok = false break end
                table.insert(row, c)
            end
            if ok then coroutine.yield(e, table.unpack(row)) end
        end
    end)
end

Spawn({ Health = { hp = 50 }, Burning = { dps = 5 } })
Spawn({ Health = { hp = 80 } })
Spawn({ Burning = { dps = 9 } })

for e, health, burning in Query("Health", "Burning") do
    health.hp -= burning.dps
    print("entity", e, "hp", health.hp)
end`,
  steps:[
    [29, 'Entity 1 has Health and Burning.', {components:'{ Health = { [1] }, Burning = { [1] } }'}],
    [30, 'Entity 2 has only Health.', {components:'{ Health = { [1], [2] }, Burning = { [1] } }'}],
    [31, 'Entity 3 (a fire on the floor?) has only Burning.', {components:'{ Health = { [1], [2] }, Burning = { [1], [3] } }'}],
    [33, 'A query walks the first component\'s entities and keeps those that have <b>all</b> the others.'],
    [35, 'Only entity 1 matches.', null, 'entity 1 hp 45'],
  ]},
  body:`<p>Systems ask for entities by component set: "everything with Health <b>and</b> Burning". The query returns the matching entities along with their component data, ready to use.</p>
<p>Real ECS libraries make queries much faster than this demo by caching matches, iterating the smallest component set first, or grouping entities by their exact component set (archetypes).</p>`,
  uses:[`<b>Damage over time</b>, regeneration, AI targeting, rendering sync: every system is one query.`],
  gotchas:[`Changing components (adding or removing) while iterating a query can skip or repeat entities. Defer structural changes to the end of the system.`]
});

T({
  id:'ec-tags', title:'Tags and changing composition', short:'add/remove components at runtime', sig:'Add(e, "Stunned", {}) · Remove(e, "Stunned")',
  ex:{code:WORLD + `
local function Add(e, name, data)
    components[name] = components[name] or {}
    components[name][e] = data
end
local function Remove(e, name)
    if components[name] then components[name][e] = nil end
end

local function AISystem()
    for e in components.Brain do
        if components.Stunned and components.Stunned[e] then
            print(e, "is stunned")
        else
            print(e, "chases")
        end
    end
end

local orc = Spawn({ Brain = {} })
AISystem()
Add(orc, "Stunned", true)
AISystem()
Remove(orc, "Stunned")
AISystem()`,
  steps:[
    [31, '', {components:'{ Brain = { [1] } }'}],
    [32, '', null, '1 chases'],
    [33, 'A <b>tag</b> is a component with no real data. Its presence is the information.', {components:'{ Brain = { [1] }, Stunned = { [1] = true } }'}],
    [34, '', null, '1 is stunned'],
    [35, 'Removing it changes behaviour back with no flags on the entity and no special cases elsewhere.', {components:'{ Brain = { [1] }, Stunned = { } }'}],
    [36, '', null, '1 chases'],
  ]},
  body:`<p>An entity's components aren't fixed. Adding and removing them at runtime is how state changes are expressed: <code>Stunned</code>, <code>OnFire</code>, <code>InWater</code>, <code>Dead</code>. Systems react by including or excluding these tags in their queries.</p>
<p>This replaces piles of booleans on objects, and new states never need edits to existing classes.</p>`,
  uses:[`<b>Status effects</b>, team membership, "selected", "dirty" (needs syncing).`],
  gotchas:[`Frequently adding and removing components is cheap here but expensive in archetype-based ECS libraries, which move the entity between tables. For rapidly toggling values, use a field instead.`]
});

T({
  id:'ec-events', title:'One-frame event components', short:'components that live for one tick', sig:'Add(e, "Hit", {...}) → systems react → cleared at frame end',
  ex:{code:WORLD + `
local function DamageSystem()
    for e, hit in components.Hit or {} do
        local h = components.Health[e]
        h.hp -= hit.amount
        print(e, "took", hit.amount, "now", h.hp)
    end
end

local function SoundSystem()
    for e in components.Hit or {} do print(e, "plays hurt sound") end
end

local function EndFrame() components.Hit = {} end

local target = Spawn({ Health = { hp = 30 } })
components.Hit = { [target] = { amount = 12 } }
DamageSystem()
SoundSystem()
EndFrame()
DamageSystem()`,
  steps:[
    [27, '', {components:'{ Health = { [1] = {hp=30} } }'}],
    [28, 'Something hit the target this frame. Instead of calling functions, it <b>adds a Hit component</b>.', {components:'{ Health = {…}, Hit = { [1] = {amount=12} } }'}],
    [29, 'Every interested system sees it…', {components:'{ Health = { [1] = {hp=18} }, Hit = {…} }'}, '1 took 12 now 18'],
    [30, '', null, '1 plays hurt sound'],
    [31, '…and at the end of the frame, event components are wiped.', {components:'{ Health = {…}, Hit = { } }'}],
    [32, 'Next frame, nothing happens. The event was consumed exactly once.'],
  ]},
  body:`<p>In an ECS, systems shouldn't call each other. To say "something happened", add a short-lived <b>event component</b> that any system can read this frame, and clear them all at the end of the frame.</p>
<p>Many systems can react to the same event, and the order is decided by system order (next topic), not by who called whom.</p>`,
  uses:[`<b>Hits, deaths, pickups, collisions</b>.`,
        `<b>Input commands</b> from the network.`],
  gotchas:[`An event added <b>after</b> a reacting system already ran this frame is cleared before that system sees it. Order matters.`]
});

T({
  id:'ec-order', title:'System order and scheduling', short:'input → simulate → react → render', sig:'for _, system in SYSTEMS do system(dt) end',
  ex:{code:`
local log = {}
local SYSTEMS = {
    { name = "Input", run = function() table.insert(log, "read input") end },
    { name = "Movement", run = function() table.insert(log, "move") end },
    { name = "Collision", run = function() table.insert(log, "resolve hits") end },
    { name = "Damage", run = function() table.insert(log, "apply damage") end },
    { name = "Render", run = function() table.insert(log, "sync models") end },
}

local function Frame(dt)
    for _, system in SYSTEMS do system.run(dt) end
end

Frame(1 / 60)
print(table.concat(log, " > "))`,
  steps:[
    [2, 'Systems run in a fixed, deliberate list.', {SYSTEMS:'Input, Movement, Collision, Damage, Render'}],
    [11, 'Each frame runs the list top to bottom.'],
    [15, 'Data flows forward through the frame: input decides movement, movement causes collisions, collisions cause damage, and everything is drawn last.', null, 'read input > move > resolve hits > apply damage > sync models'],
  ]},
  body:`<p>Because systems communicate only through components, their <b>order</b> is the program's control flow. A fixed list (or phases, like Matter's) makes each frame predictable: anything a system writes is visible to every system after it in the same frame.</p>
<p>Put systems in their natural pipeline order and you'll rarely need to think about timing bugs.</p>`,
  uses:[`<b>The main game loop</b>, bound to RunService.Heartbeat (server) or RenderStepped (client).`],
  gotchas:[`Reordering systems changes behaviour. Treat the list as important code and document why each is where it is.`,
           `Wrap each system in pcall so one broken system doesn't stop the frame.`]
});

T({
  id:'ec-storage', title:'Storage layouts', short:'map-of-maps · sparse sets · archetypes', sig:'how components are stored decides how fast queries are',
  ex:{code:`
-- Archetype storage: entities with the SAME set of components share one table,
-- stored as parallel arrays (structure of arrays).
local movers = { -- archetype { Position, Velocity }
    entity = { 1, 4, 7 },
    px = { 0, 10, 5 },
    vx = { 1, -2, 3 },
}

local dt = 1
for i = 1, #movers.entity do
    movers.px[i] += movers.vx[i] * dt
end
print(table.concat(movers.px, ", "))`,
  steps:[
    [3, 'Every entity in this table has exactly Position and Velocity.', {movers:'{ entity = {1,4,7}, px = {0,10,5}, vx = {1,-2,3} }'}],
    [10, 'A system loops over plain arrays. No lookups, no checking "does it have Velocity?". The table guarantees it.'],
    [11, '', {movers:'{ px = { 1, 8, 8 }, … }'}],
    [13, '', null, '1, 8, 8'],
  ]},
  body:`<p>How components are stored decides how fast systems run:</p>
<ul><li><b>Map of maps</b> (<code>components[Name][entity]</code>): simple, as in the earlier topics. Queries need a lookup per component per entity.</li>
<li><b>Sparse sets</b> per component (see Data structures): packed arrays plus an index. Fast iteration and fast add/remove.</li>
<li><b>Archetypes</b>: one table per exact component set, stored as parallel arrays. Queries are just loops over matching tables. Adding or removing a component moves the entity between tables.</li></ul>`,
  uses:[`<b>Choosing an ECS library</b>: jecs uses archetypes, Matter uses archetype-like storage with a friendly API.`,
        `<b>Hand-rolled hot paths</b>, such as thousands of bullets as parallel arrays.`],
  gotchas:[`Structure-of-arrays is fastest but least convenient. Use it for the few systems that are actually hot.`]
});

T({
  id:'ec-sync', title:'Syncing ECS to Instances', short:'components → Models each frame', sig:'Render system: for e, model, pos in Query("Model", "Position") do model:PivotTo(...) end',
  ex:{code:WORLD + `
local fakeModels = {}
local function MakeModel(name)
    local m = { name = name, pivot = 0 }
    table.insert(fakeModels, m)
    return m
end

local function RenderSystem()
    for e, pos in components.Position do
        local m = components.Model and components.Model[e]
        if m and m.pivot ~= pos.x then
            m.pivot = pos.x   -- real code: model:PivotTo(CFrame.new(pos.x, pos.y, pos.z))
            print(\`moved {m.name} to {pos.x}\`)
        end
    end
end

local coin = Spawn({ Position = { x = 3 }, Model = MakeModel("Coin") })
RenderSystem()
RenderSystem()
components.Position[coin].x = 6
RenderSystem()`,
  steps:[
    [30, 'The entity has a Model component pointing at its visible Instance.', {components:'{ Position = { [1] = {x=3} }, Model = { [1] = Coin } }'}],
    [31, 'The render system pushes data <b>out</b> to Instances.', null, 'moved Coin to 3'],
    [32, 'Nothing changed, so nothing is written. Instance writes are the expensive part.'],
    [33, 'Game logic only ever changes components…', {components:'{ Position = { [1] = {x=6} }, … }'}],
    [34, '…and the render system mirrors them.', null, 'moved Coin to 6'],
  ]},
  body:`<p>Instances are the <b>view</b>; components are the <b>truth</b>. Game systems only read and write components, and one late system syncs changed data to Instances (and, on the server, to clients).</p>
<p>Writing to Instances is slow compared with tables, so only write what changed, and batch where possible (<code>workspace:BulkMoveTo</code> for many parts).</p>`,
  uses:[`<b>Any ECS in Roblox</b>: the last system each frame.`,
        `<b>Client-side interpolation</b> between server snapshots.`],
  gotchas:[`Read-back is the hard part. Physics moves Instances too, so decide per component which side owns it.`]
});
})();
