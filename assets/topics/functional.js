(function(){
"use strict";
const T = Lab.subject({
  id:'func', title:'Functional programming', glyph:'closure', level:'Advanced',
  blurb:'Code built from small pure functions: map, filter and reduce, pipelines, currying, immutable updates, grouping, recursion over trees and lazy values.'
});

T({
  id:'fp-pure', title:'Pure functions', short:'same input, same output, no side effects', sig:'local function F(state, input) return newState end',
  ex:[{name:'impure', code:`
local bonus = 2
local log = {}

local function Score(kills)
    table.insert(log, kills)
    return kills * 10 * bonus
end

print(Score(3))
bonus = 3
print(Score(3), #log)`,
  steps:[
    [4, 'This function reads a global (<code>bonus</code>) and changes a global (<code>log</code>).'],
    [9, '', {bonus:'2', log:'{ 3 }'}, '60'],
    [10, 'Someone elsewhere changes <code>bonus</code>…', {bonus:'3'}],
    [11, '…and the <b>same call</b> now gives a different answer, plus <code>log</code> grew. It\'s hard to test and hard to reason about.', {log:'{ 3, 3 }'}, '90 2'],
  ]},
  {name:'pure', code:`
local function Score(kills: number, bonus: number): number
    return kills * 10 * bonus
end

print(Score(3, 2), Score(3, 2), Score(3, 3))`,
  steps:[
    [1, 'Everything it needs comes in as arguments. All it does is return a value.'],
    [5, 'The same inputs always give the same output. You can test it with one line and cache it safely.', null, '60 60 90'],
  ]}],
  body:`<p>A <b>pure function</b> depends only on its arguments and has no side effects: no global writes, no Instance changes, no printing, no randomness. That makes it:</p>
<ul><li><b>Testable</b>: call it and check the answer.</li><li><b>Cacheable</b>: memoise freely.</li><li><b>Safe to move</b>: run it on the client for prediction and on the server for authority and get the same result.</li></ul>
<p>Games can't be entirely pure. Aim for a <b>pure core</b> (rules, formulas, state updates) with a thin impure shell (events, Instances, DataStores) around it.</p>`,
  uses:[`<b>Damage, price and XP formulas</b>.`,
        `<b>State reducers</b> in one-way data flow (Architecture).`,
        `<b>Shared client/server logic</b> for prediction.`],
  gotchas:[`<code>math.random</code> and <code>os.clock</code> make a function impure. Pass a Random object or the time in as an argument.`]
});

T({
  id:'fp-mfr', title:'Map, filter, reduce', short:'transform · select · combine', sig:'Reduce(Map(Filter(list, keep), f), add, 0)',
  ex:{code:`
local function Map(list, f) local out = {} for i, v in list do out[i] = f(v) end return out end
local function Filter(list, keep) local out = {} for _, v in list do if keep(v) then table.insert(out, v) end end return out end
local function Reduce(list, f, acc) for _, v in list do acc = f(acc, v) end return acc end

local hits = { { dmg = 12, crit = false }, { dmg = 8, crit = true }, { dmg = 30, crit = true } }

local crits = Filter(hits, function(h) return h.crit end)
local doubled = Map(crits, function(h) return h.dmg * 2 end)
local total = Reduce(doubled, function(a, b) return a + b end, 0)
print(#crits, doubled[1], doubled[2], total)`,
  steps:[
    [5, 'Raw data: three hits.', {hits:'{ {12, no crit}, {8, crit}, {30, crit} }'}],
    [7, '<b>Filter</b> keeps the items that pass a test.', {crits:'{ {8, crit}, {30, crit} }'}],
    [8, '<b>Map</b> turns each item into something else.', {doubled:'{ 16, 60 }'}],
    [9, '<b>Reduce</b> folds the list into one value.', {total:'76'}],
    [10, 'None of the steps changed <code>hits</code>.', null, '2 16 60 76'],
  ]},
  body:`<p>Most loops do one of three things. Naming them makes intent obvious:</p>
<ul><li><b>Map</b>: transform every item.</li><li><b>Filter</b>: keep some items.</li><li><b>Reduce</b> (fold): combine all items into one result.</li></ul>
<p>Each returns a new table and leaves the input alone. Chained together they read like a description of the result rather than instructions for building it.</p>`,
  uses:[`<b>Leaderboards</b>: filter active players, map to scores, sort.`,
        `<b>Inventory totals</b>: reduce item weights.`,
        `<b>UI lists</b> built from data.`],
  gotchas:[`Each step allocates a new table. In hot per-frame code, a single hand-written loop is cheaper.`,
           `Map over a list with holes (<code>nil</code> in the middle) keeps the holes, which breaks <code>#</code> and <code>ipairs</code>.`]
});

T({
  id:'fp-pipe', title:'Composing and piping', short:'Pipe(f, g, h)(x) = h(g(f(x)))', sig:'local process = Pipe(Trim, Lower, StripSymbols)',
  ex:{code:`
local function Pipe(...)
    local steps = { ... }
    return function(value)
        for _, step in steps do value = step(value) end
        return value
    end
end

local trim = function(s) return (s:gsub("^%s+", ""):gsub("%s+$", "")) end
local lower = string.lower
local noSymbols = function(s) return (s:gsub("[^%w ]", "")) end

local cleanName = Pipe(trim, lower, noSymbols)
print("[" .. cleanName("   Dragon_Slayer!! ") .. "]")`,
  steps:[
    [9, 'Three tiny functions, each doing one thing to a string.'],
    [13, '<code>Pipe</code> builds a <b>new function</b> that runs them in order.', {cleanName:'trim → lower → noSymbols'}],
    [14, '"   Dragon_Slayer!! " → trim → "Dragon_Slayer!!" → lower → "dragon_slayer!!" → noSymbols → "dragonslayer".', null, '[dragonslayer]'],
  ]},
  body:`<p><b>Composition</b> builds bigger functions out of smaller ones. <code>Pipe(f, g, h)</code> gives a function that feeds its input through f, then g, then h. Each step stays tiny and testable, and the pipeline itself reads like a list of what happens.</p>
<p>Wrapping <code>gsub</code> in brackets keeps only its first return value. <code>gsub</code> also returns a replacement count, which would otherwise be passed along as an extra argument.</p>`,
  uses:[`<b>Text cleaning</b> for names, codes and chat commands.`,
        `<b>Damage modifiers</b>: <code>Pipe(ApplyArmor, ApplyResist, ApplyCrit)</code>.`,
        `<b>Data migrations</b>: a pipeline of version upgrades (see Save data).`],
  gotchas:[`Debugging a long pipeline is harder. Add a <code>Tap(print)</code> step that prints and passes the value through.`]
});

T({
  id:'fp-curry', title:'Currying', short:'f(a)(b) instead of f(a, b)', sig:'local function Scale(k) return function(x) return x * k end end',
  ex:{code:`
local function Multiply(factor)
    return function(value) return value * factor end
end

local function Clamp(min, max)
    return function(value) return math.clamp(value, min, max) end
end

local double = Multiply(2)
local percent = Clamp(0, 100)

local values = { 10, 45, 80 }
for i, v in values do values[i] = percent(double(v)) end
print(values[1], values[2], values[3])`,
  steps:[
    [9, 'Give some arguments now and get back a function waiting for the rest. That\'s <b>currying</b>.', {double:'fn (factor = 2)'}],
    [10, '', {percent:'fn (min = 0, max = 100)'}],
    [13, 'Small configured functions slot straight into loops, maps and pipes.', {values:'{ 20, 90, 100 }'}],
    [14, '', null, '20 90 100'],
  ]},
  body:`<p>A <b>curried</b> function takes its arguments one group at a time, returning a new function after each. It's a structured use of closures: configure once, apply many times.</p>
<p>It pairs naturally with Map and Pipe, which want one-argument functions.</p>`,
  uses:[`<b>Configured transforms</b>: <code>Map(list, Multiply(1.5))</code>.`,
        `<b>Rule builders</b>: <code>MinLevel(10)</code>, <code>HasItem("key")</code> combined into requirement lists.`],
  gotchas:[`Luau doesn't curry automatically. You write the nested functions by hand, so only curry where it reads better.`]
});

T({
  id:'fp-immutable', title:'Immutable updates', short:'copy what changes, share the rest', sig:'local new = table.clone(old); new.field = v',
  ex:{code:`
local function Set(tbl, key, value)
    local copy = table.clone(tbl)
    copy[key] = value
    return copy
end

local stateA = table.freeze({ coins = 10, inventory = table.freeze({ "sword" }) })
local stateB = Set(stateA, "coins", 25)

print(stateA.coins, stateB.coins)
print(stateA == stateB, stateA.inventory == stateB.inventory)`,
  steps:[
    [7, 'A frozen state: nobody can change it in place.', {stateA:'{ coins = 10, inventory = {"sword"} }  frozen'}],
    [8, '<code>Set</code> returns a <b>new</b> table with one field changed. The old one is untouched.', {stateB:'{ coins = 25, inventory = {"sword"} }'}],
    [10, '', null, '10 25'],
    [11, 'Different top-level tables, so "did it change?" is just <code>~=</code>. The unchanged <code>inventory</code> is <b>shared</b>, not copied.', null, 'false true'],
  ]},
  body:`<p>Instead of changing data in place, <b>immutable</b> code makes a new version with the change applied. Only the path that changed gets copied; everything else is shared between old and new (<b>structural sharing</b>).</p>
<p>The payoffs: undo is "keep the old version", change detection is a cheap identity check, and nobody can change state behind your back.</p>`,
  uses:[`<b>Rodux / one-way data flow</b> stores.`,
        `<b>Undo history</b> and replays: keep a list of states.`,
        `<b>UI diffing</b>: redraw only what's not <code>==</code> to last frame.`],
  gotchas:[`Deep updates need a copy at <b>every</b> level on the path: <code>Set(state, "inv", Set(state.inv, 1, "bow"))</code>.`,
           `Allocation-heavy. Fine for UI and game state, not for per-frame physics data.`]
});

T({
  id:'fp-group', title:'Grouping and partitioning', short:'GroupBy · Partition · CountBy', sig:'GroupBy(list, keyFn) -> { [key]: { items } }',
  ex:{code:`
local function GroupBy(list, keyOf)
    local groups = {}
    for _, item in list do
        local key = keyOf(item)
        groups[key] = groups[key] or {}
        table.insert(groups[key], item)
    end
    return groups
end

local players = {
    { name = "Ana", team = "Red" }, { name = "Bo", team = "Blue" },
    { name = "Cyd", team = "Red" }, { name = "Dee", team = "Blue" },
}
local byTeam = GroupBy(players, function(p) return p.team end)
print(#byTeam.Red, byTeam.Red[2].name, #byTeam.Blue)`,
  steps:[
    [11, '', {players:'{ Ana/Red, Bo/Blue, Cyd/Red, Dee/Blue }'}],
    [15, 'Each item goes into a bucket chosen by <code>keyOf</code>. Buckets are created the first time they\'re needed.', {byTeam:'{ Red = { Ana, Cyd }, Blue = { Bo, Dee } }'}],
    [16, '', null, '2 Cyd 2'],
  ]},
  body:`<p><b>GroupBy</b> turns a flat list into a dictionary of lists, keyed by whatever function you pass in. Its cousins: <b>Partition</b> (split into passing and failing lists) and <b>CountBy</b> (count per key, without keeping the items).</p>
<p>These replace a lot of hand-written "make a table if missing, then insert" code.</p>`,
  uses:[`<b>Teams, rarity tiers, item categories</b> for UI tabs.`,
        `<b>Analytics</b>: kills per weapon.`],
  gotchas:[`Groups follow the input order inside each bucket. The order of the buckets themselves isn't guaranteed.`]
});

T({
  id:'fp-recursion', title:'Recursion over trees', short:'a function that calls itself on children', sig:'local function Sum(node) ... Sum(child) ... end',
  ex:{code:`
local skillTree = {
    name = "Combat", cost = 1, children = {
        { name = "Sword", cost = 2, children = { { name = "Parry", cost = 3 } } },
        { name = "Bow", cost = 2 },
    },
}

local function TotalCost(node, depth)
    print(string.rep("  ", depth) .. node.name)
    local total = node.cost
    for _, child in node.children or {} do
        total += TotalCost(child, depth + 1)
    end
    return total
end

print(TotalCost(skillTree, 0))`,
  steps:[
    [1, 'Nested data: a skill tree.', {skillTree:'Combat → { Sword → { Parry }, Bow }'}],
    [17, 'Start at the root.'],
    [9, '', {node:'Combat', depth:'0'}, 'Combat'],
    [12, 'For each child, call the <b>same function</b>. It handles the whole subtree and returns its total.', {node:'Sword', depth:'1'}, '  Sword'],
    [12, 'Deeper still. Parry has no children, so it just returns 3.', {node:'Parry', depth:'2'}, '    Parry'],
    [12, 'Back up: Sword\'s subtree = 2 + 3 = 5. Then Bow = 2.', {node:'Bow', depth:'1'}, '  Bow'],
    [17, 'Combat = 1 + 5 + 2.', {node:null, depth:null}, '8'],
  ]},
  body:`<p>Data shaped like a tree (skill trees, folder hierarchies, UI layouts, dialogue, ASTs) is most naturally processed by a <b>recursive</b> function: handle this node, then call yourself for each child, and combine the answers.</p>
<p>Every recursive function needs a <b>base case</b> that stops the recursion. Here it's "no children", so the loop runs zero times.</p>`,
  uses:[`<b>Skill trees, tech trees</b>: total cost, check prerequisites.`,
        `<b>Instance trees</b>: deep-copy or search descendants with custom rules.`,
        `<b>Deep freeze / deep clone</b> of nested config.`],
  gotchas:[`Very deep recursion (thousands of levels) can overflow the stack. Use an explicit stack table for unbounded depth.`,
           `Trees with cycles (a node that's its own descendant) recurse forever. Track visited nodes if that's possible.`]
});

T({
  id:'fp-lazy', title:'Lazy values', short:'compute only when first needed', sig:'local get = Lazy(function() return Expensive() end)',
  ex:{code:`
local function Lazy(compute)
    local done, value = false, nil
    return function()
        if not done then
            value = compute()
            done = true
        end
        return value
    end
end

local builds = 0
local navGraph = Lazy(function()
    builds += 1
    return { nodes = 500 }
end)

print("server started")
print(navGraph().nodes, navGraph().nodes, builds)`,
  steps:[
    [13, 'Wrap an expensive computation. Nothing runs yet.', {navGraph:'lazy (not computed)', builds:'0'}],
    [18, 'Startup isn\'t slowed down.', null, 'server started'],
    [19, 'The first call computes and caches. Later calls return the cached value.', {navGraph:'lazy → { nodes = 500 }', builds:'1'}, '500 500 1'],
  ]},
  body:`<p>A <b>lazy</b> value (or <b>thunk</b>) delays a computation until the first time someone asks for it, then remembers the answer. It's memoisation for a function with no arguments.</p>
<p>It keeps startup fast and avoids paying for things a server never ends up using: a map's navigation graph, a large lookup table, a rarely opened UI.</p>`,
  uses:[`<b>Expensive lookup tables</b> and precomputed data.`,
        `<b>Optional systems</b> that most servers never touch.`],
  gotchas:[`The first caller pays the full cost. If that's mid-game, it may hitch, so warm critical ones up during loading.`,
           `If <code>compute</code> yields, two callers can both start computing. Guard with a "computing" state if that matters.`]
});
})();
