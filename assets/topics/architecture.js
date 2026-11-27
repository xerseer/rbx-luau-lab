(function(){
"use strict";
const T = Lab.subject({
  id:'arch', title:'Game architecture', glyph:'arch',
  blurb:'How a whole codebase hangs together: modules, layers, dependency direction, cycles, two-phase startup, services, one-way data flow and thin network edges.'
});

T({
  id:'ga-modules', title:'One module, one job', short:'require returns a table', sig:'local Inventory = require(path.Inventory)',
  ex:{code:`
-- Each ModuleScript runs once and returns a value.
-- Here, three "modules" are faked as functions so it runs in one script.
local loaded = {}
local sources = {
    Config = function() print("loading Config") return { MaxSlots = 20 } end,
    Inventory = function(require)
        print("loading Inventory")
        local Config = require("Config")
        return { Capacity = function() return Config.MaxSlots end }
    end,
}

local function Require(name)
    if loaded[name] == nil then loaded[name] = sources[name](Require) end
    return loaded[name]
end

local Inventory = Require("Inventory")
local again = Require("Inventory")
print(Inventory.Capacity(), Inventory == again)`,
  steps:[
    [13, 'A tiny copy of how <code>require</code> works: run the module once, cache what it returns.'],
    [18, 'First require of Inventory runs its body…', null, 'loading Inventory'],
    [8, '…which requires Config, which runs once too.', {loaded:'{ Config = { MaxSlots = 20 } }'}, 'loading Config'],
    [18, '', {loaded:'{ Config, Inventory }', Inventory:'{ Capacity }'}],
    [19, 'The second require returns the <b>cached</b> table. The body doesn\'t run again.', {again:'same table as Inventory'}],
    [20, 'Every script that requires a module shares one instance of it.', null, '20 true'],
  ]},
  body:`<p>Large Roblox games are built from <b>ModuleScripts</b>. A module runs the first time it's required, and every later <code>require</code> (on the same side, server or client) gets the <b>same returned value</b>. That makes a module a natural home for one system: Inventory, Combat, Shop.</p>
<p>Good modules do one job, say what they need at the top (their requires), and expose a small table of functions.</p>`,
  uses:[`<b>Services</b> (server systems), <b>controllers</b> (client systems), <b>shared utilities</b> and <b>config</b>.`,
        `<b>Avoiding <code>_G</code> and <code>shared</code></b>: requires make dependencies explicit and typed.`],
  gotchas:[`If a module errors while loading, every script requiring it gets the error. Keep module bodies light: define things, don't do heavy work at load time.`,
           `Server and client each have their own copy of a shared module's state.`]
});

T({
  id:'ga-layers', title:'Layers and dependency direction', short:'depend downward only', sig:'Controllers/Services → Systems → Shared utilities',
  ex:{code:`
local layer = { Util = 1, Data = 2, Combat = 3, Round = 4 }
local deps = {
    Round = { "Combat", "Data" },
    Combat = { "Data", "Util" },
    Data = { "Util" },
    Util = {},
}

for module, uses in deps do
    for _, dep in uses do
        if layer[dep] >= layer[module] then
            print(\`bad: {module} (layer {layer[module]}) uses {dep} (layer {layer[dep]})\`)
        end
    end
end
print("checked")

deps.Util = { "Round" }
for _, dep in deps.Util do
    if layer[dep] >= layer.Util then print("bad: Util uses " .. dep) end
end`,
  steps:[
    [1, 'Give every module a layer. Low layers are general, high layers are game-specific.', {layer:'{ Util = 1, Data = 2, Combat = 3, Round = 4 }'}],
    [2, 'Who requires whom.', {deps:'Round→Combat,Data · Combat→Data,Util · Data→Util'}],
    [9, 'The rule: a module may only depend on layers <b>below</b> it.'],
    [16, 'Every arrow points down. The structure is a clean stack.', null, 'checked'],
    [18, 'Now someone makes the generic Util module require Round…', {deps:'… · Util→Round'}],
    [20, '…which points <b>up</b>. Util can no longer be reused without dragging in the whole round system, and a cycle is now possible.', null, 'bad: Util uses Round'],
  ]},
  body:`<p>Healthy codebases have a <b>direction</b>. General code at the bottom (math, tables, signals), data and core systems in the middle, game rules and UI at the top. Dependencies only point <b>down</b>.</p>
<p>The payoff: low layers can be tested and reused on their own, changes to game rules never break utilities, and require cycles can't form.</p>
<p>When a low layer needs to notify a high one, it doesn't require it. It exposes a <b>signal</b> or takes a <b>callback</b>, and the high layer subscribes.</p>`,
  uses:[`<b>Planning a new system</b>: decide its layer first.`,
        `<b>Code review</b>: "why does this utility require the Shop?"`],
  gotchas:[`The layer rule is easy to break with one convenient require. Some teams check it automatically with a script like the one on the left.`]
});

T({
  id:'ga-cycles', title:'Require cycles and how to break them', short:'A needs B needs A', sig:'Requested module was required recursively',
  ex:{code:`
local loading, loaded = {}, {}
local sources = {}
local function Require(name)
    if loaded[name] then return loaded[name] end
    if loading[name] then error("cycle: " .. name .. " required while loading", 0) end
    loading[name] = true
    loaded[name] = sources[name]()
    loading[name] = nil
    return loaded[name]
end

sources.Shop = function() local Wallet = Require("Wallet") return { Buy = function() end } end
sources.Wallet = function() local Shop = Require("Shop") return { Spend = function() end } end
print(pcall(Require, "Shop"))

-- Fix: Wallet doesn't need Shop at load time. It fires a signal instead.
loading, loaded = {}, {}
sources.Wallet = function() return { Spend = function() end, OnSpent = {} } end
print(pcall(Require, "Shop"))`,
  steps:[
    [12, 'Shop requires Wallet…'],
    [13, '…and Wallet requires Shop back.'],
    [14, 'Loading Shop starts, then Wallet starts, then Wallet asks for Shop, which is still loading.', {loading:'{ Shop, Wallet }'}],
    [5, 'There\'s no finished Shop table to hand back, so it\'s a <b>cycle</b>. Roblox reports "Requested module was required recursively".', null, 'false cycle: Shop required while loading'],
    [18, 'Fix: Wallet stops requiring Shop. If Shop needs to hear about spending, it listens to Wallet\'s signal.', {loading:'{ }', loaded:'{ }'}],
    [19, 'Now the dependency goes one way only: Shop → Wallet.', {loaded:'{ Wallet, Shop }'}, 'true table: 0x…'],
  ]},
  body:`<p>Two modules that require each other can't both finish loading first. Roblox stops this with an error. Cycles nearly always mean the two modules aren't really separate, or the dependency is pointing the wrong way.</p>
<p>Fixes, best first:</p>
<ol><li><b>Reverse one arrow</b> with a signal or callback (as on the left).</li>
<li><b>Extract</b> the shared part into a third, lower module both can require.</li>
<li><b>Inject</b> the dependency at startup (<code>Wallet.Init({ shop = Shop })</code>; see the next topic).</li>
<li>As a last resort, require lazily inside a function instead of at the top.</li></ol>`,
  uses:[`<b>Untangling</b> big systems that grew together.`],
  gotchas:[`A lazy require inside a function hides the dependency from readers. Comment it.`]
});

T({
  id:'ga-lifecycle', title:'Two-phase startup: Init then Start', short:'wire everything, then run everything', sig:'for each: Init()  ·  then for each: Start()',
  ex:{code:`
local Data = { Init = function(self) self.ready = true print("Data init") end,
    Start = function() print("Data start: begin autosave") end }
local Combat = { Init = function(self, services) self.data = services.Data print("Combat init") end,
    Start = function(self) print("Combat start, data ready = " .. tostring(self.data.ready)) end }

local services = { Data = Data, Combat = Combat }
local order = { "Combat", "Data" }

for _, name in order do services[name]:Init(services) end
for _, name in order do
    task.spawn(function() services[name]:Start() end)
end`,
  steps:[
    [6, 'All services are collected first.', {services:'{ Data, Combat }'}],
    [7, 'Load order is deliberately "wrong", with Combat before Data, to show why the phases matter.', {order:'{ "Combat", "Data" }'}],
    [9, '<b>Init phase</b>: each service only stores references and sets up its own state. Nobody calls anyone else yet.', null, ['Combat init', 'Data init']],
    [10, '<b>Start phase</b>: by now every service has been initialised, so it\'s safe to use each other. Starts may yield, so each runs in its own thread.'],
    [11, '', null, ['Combat start, data ready = true', 'Data start: begin autosave']],
  ]},
  body:`<p>When services depend on each other, "who starts first?" becomes a puzzle. Two phases remove it:</p>
<ol><li><b>Init</b>: everyone grabs references and prepares their own state. No cross-service calls, no yielding.</li>
<li><b>Start</b>: everyone begins running (connect events, start loops, load data), knowing everything else is initialised.</li></ol>
<p>Frameworks like Knit made this popular. You can write it in a few lines yourself, as above.</p>`,
  uses:[`<b>Server bootstrap</b>: one Script requires every service module, Inits them, then Starts them.`,
        `<b>Client bootstrap</b> with controllers.`],
  gotchas:[`A yield inside Init (a DataStore call, <code>WaitForChild</code>) stalls everyone. Keep Init synchronous.`,
           `Starting each service in its own thread means one crashing Start doesn't stop the others. Wrap it with <code>xpcall</code> to log errors.`]
});

T({
  id:'ga-entry', title:'A single entry point', short:'one Script boots everything', sig:'Server.server.lua → requires all services',
  ex:{code:`
-- In a real place: for _, module in ServerScriptService.Services:GetChildren() do
local found = {
    { Name = "RoundService", module = { Priority = 2 } },
    { Name = "DataService", module = { Priority = 1 } },
    { Name = "Helpers", module = nil },
}

local services = {}
for _, child in found do
    if child.Name:match("Service$") then
        table.insert(services, { name = child.Name, mod = child.module })
    end
end
table.sort(services, function(a, b) return a.mod.Priority < b.mod.Priority end)

for _, s in services do print("boot " .. s.name) end`,
  steps:[
    [2, 'Pretend these are the ModuleScripts in a Services folder.', {found:'{ RoundService, DataService, Helpers }'}],
    [10, 'Convention: only modules named <code>…Service</code> are booted. Helpers are left for others to require.', {services:'{ RoundService }'}],
    [11, '', {services:'{ RoundService, DataService }'}],
    [14, 'An optional <code>Priority</code> gives a deterministic order.', {services:'{ DataService, RoundService }'}],
    [16, '', null, ['boot DataService', 'boot RoundService']],
  ]},
  body:`<p>Instead of dozens of Scripts each running whenever Roblox gets to them, many games use <b>one Script per side</b> (one on the server, one LocalScript on the client) that requires and starts every system. The rest of the code lives in ModuleScripts.</p>
<p>Benefits: a known startup order, a single place to catch errors, no race conditions between Scripts, and all state reachable through requires.</p>`,
  uses:[`<b>Any project past a handful of scripts.</b>`,
        `<b>Rojo projects</b>, where <code>init.server.luau</code> is the single entry point.`],
  gotchas:[`Instances that need their own behaviour (a hundred doors) are better handled by one service using CollectionService tags than by a Script in each door.`]
});

T({
  id:'ga-flow', title:'One-way data flow', short:'one owner changes state, everyone else listens', sig:'action → owner updates state → signal → views redraw',
  ex:{code:`
local Store = { state = { coins = 0 }, listeners = {} }

function Store.Dispatch(action)
    local s = Store.state
    if action.type == "earn" then
        Store.state = { coins = s.coins + action.amount }
    elseif action.type == "spend" and s.coins >= action.amount then
        Store.state = { coins = s.coins - action.amount }
    end
    for _, fn in Store.listeners do fn(Store.state) end
end

table.insert(Store.listeners, function(s) print("HUD: " .. s.coins) end)

Store.Dispatch({ type = "earn", amount = 50 })
Store.Dispatch({ type = "spend", amount = 80 })
Store.Dispatch({ type = "spend", amount = 30 })`,
  steps:[
    [1, 'One owner of the coin state. Nothing else is allowed to write it.', {'Store.state':'{ coins = 0 }'}],
    [13, 'Views only <b>listen</b>.'],
    [15, 'Changes arrive as plain <b>actions</b> describing what happened.', {'Store.state':'{ coins = 50 }'}, 'HUD: 50'],
    [16, 'The owner applies the rules. Not enough coins, so the state is unchanged. Listeners still get told (they could skip unchanged state).', null, 'HUD: 50'],
    [17, '', {'Store.state':'{ coins = 20 }'}, 'HUD: 20'],
  ]},
  body:`<p>When many scripts can change the same data, bugs come from "who changed this, and when?". <b>One-way data flow</b> answers it: there's a single owner, changes are requested as actions, the owner applies the rules and produces new state, and everything else just reacts.</p>
<p>This is the idea behind Rodux (Redux for Roblox) and many UI libraries. Replacing the state table instead of editing it makes "did it change?" a cheap <code>old ~= new</code> check.</p>`,
  uses:[`<b>Player data</b> on the server: one DataService owns it.`,
        `<b>Client UI state</b>: menus, settings, shop carts.`,
        `<b>Replication</b>: the server's state owner sends the actions on to clients.`],
  gotchas:[`It's more ceremony than direct writes. Use it for shared state that many systems touch, not for every local variable.`]
});

T({
  id:'ga-edges', title:'Thin network edges', short:'remotes validate, services decide', sig:'Remote handler → validate → Service:Method()',
  ex:{code:`
local ShopService = {}
local prices = { sword = 100, shield = 60 }
function ShopService.Buy(player, itemId)
    if player.coins < prices[itemId] then return false, "too poor" end
    player.coins -= prices[itemId]
    return true
end

local function OnBuyRemote(player, itemId)
    if type(itemId) ~= "string" or prices[itemId] == nil then
        return false, "bad request"
    end
    return ShopService.Buy(player, itemId)
end

local ana = { coins = 120 }
print(OnBuyRemote(ana, "sword"))
print(OnBuyRemote(ana, { exploit = true }))
print(OnBuyRemote(ana, "shield"))`,
  steps:[
    [1, 'The <b>service</b> holds the real rules. It assumes clean input and doesn\'t know about remotes.'],
    [9, 'The <b>remote handler</b> is the edge: it checks the types and existence of everything the client sent, then calls the service.'],
    [17, 'A normal request.', {ana:'{ coins = 20 }'}, 'true'],
    [18, 'An exploiter sends a table instead of a string. Rejected at the edge, before any game logic sees it.', null, 'false bad request'],
    [19, 'Valid input, but the service says no.', null, 'false too poor'],
  ]},
  body:`<p>Treat everything arriving over a RemoteEvent or RemoteFunction as hostile. Keep handlers <b>thin</b>: check types, ranges and permissions, then hand over to a service method that holds the actual logic.</p>
<p>The service can then be called from anywhere (admin commands, tests, NPCs), and all the security checks live in one obvious layer.</p>`,
  uses:[`<b>Every remote</b> in the game.`,
        `<b>Testing</b> services directly without fake remotes.`],
  gotchas:[`Validation includes NaN and infinity for numbers (<code>n ~= n</code> is NaN), string length, and rate limits.`,
           `Never let the client tell the server prices, damage or results. Only intentions ("I want to buy sword").`]
});

T({
  id:'ga-config', title:'Config and constants modules', short:'tunable numbers in one place', sig:'return table.freeze({ ... })',
  ex:{code:`
local Config = table.freeze({
    Round = table.freeze({ Length = 180, Intermission = 15 }),
    Combat = table.freeze({ BaseDamage = 10, CritMultiplier = 2 }),
})

local function DamageFor(isCrit: boolean)
    local c = Config.Combat
    return c.BaseDamage * (if isCrit then c.CritMultiplier else 1)
end

print(DamageFor(false), DamageFor(true))
print(pcall(function() Config.Combat.BaseDamage = 999 end))`,
  steps:[
    [1, 'Every tunable number lives in one frozen module, grouped by system.', {Config:'{ Round = {…}, Combat = {…} }  frozen'}],
    [6, 'Gameplay code reads from config instead of hard-coding 10 and 2.'],
    [11, '', null, '10 20'],
    [12, 'Nothing can change config at runtime by accident.', null, 'false ServerScriptService.Script:12: attempt to modify a readonly table'],
  ]},
  body:`<p>Magic numbers scattered through code are hard to find and balance. Put tunables in <b>config modules</b>, grouped by system and frozen so they can't be edited by mistake.</p>
<p>Keep config <b>data only</b>. No requires, no logic. Then any module, on either side, can require it without dependency worries.</p>`,
  uses:[`<b>Balancing</b>: designers change one file.`,
        `<b>Feature flags</b>: <code>Config.Features.NewShop = false</code>.`,
        `<b>Shared constants</b> between client and server (in ReplicatedStorage).`],
  gotchas:[`Anything in ReplicatedStorage is visible to exploiters. Keep secrets and server-only tuning in ServerStorage.`]
});

T({
  id:'ga-layout', title:'Project layout', short:'server / client / shared', sig:'src/server · src/client · src/shared',
  ex:{code:`
local layout = {
    "src/server/init.server.luau        -- entry point",
    "src/server/Services/DataService.luau",
    "src/server/Services/RoundService.luau",
    "src/client/init.client.luau        -- entry point",
    "src/client/Controllers/HudController.luau",
    "src/shared/Config.luau",
    "src/shared/Types.luau",
    "src/shared/Util/Signal.luau",
}

local count = { server = 0, client = 0, shared = 0 }
for _, path in layout do
    local side = path:match("^src/(%a+)/")
    count[side] += 1
end
print(count.server, count.client, count.shared)`,
  steps:[
    [1, 'A common Rojo-style layout. <code>server</code> maps to ServerScriptService, <code>client</code> to StarterPlayerScripts, <code>shared</code> to ReplicatedStorage.'],
    [2, '<b>Server</b>: one entry script plus services. Never sent to clients.'],
    [5, '<b>Client</b>: one entry LocalScript plus controllers.'],
    [7, '<b>Shared</b>: config, types and utilities both sides require. No side-specific logic here.'],
    [17, '', {count:'{ server = 3, client = 2, shared = 3 }'}, '3 2 3'],
  ]},
  body:`<p>A predictable layout answers "where does this go?" before anyone has to ask. The split that matters most is <b>who runs the code</b>:</p>
<ul><li><b>Server</b>: authority, data, anti-cheat. Lives where clients can't read it.</li>
<li><b>Client</b>: input, camera, UI, effects.</li>
<li><b>Shared</b>: types, config, pure helpers, remote definitions.</li></ul>
<p>Inside each, group by <b>feature</b> (Combat, Shop) once the project is big enough, rather than by file kind.</p>`,
  uses:[`<b>Starting a project</b> with Rojo, Wally and a CI linter.`,
        `<b>Onboarding</b> new collaborators.`],
  gotchas:[`Shared modules that check <code>RunService:IsServer()</code> everywhere are a smell. Split them into a server and a client half.`]
});
})();
