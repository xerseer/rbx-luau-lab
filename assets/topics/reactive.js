(function(){
"use strict";
const T = Lab.subject({
  id:'reactive', title:'Reactive state', glyph:'reactive', level:'Advanced',
  blurb:'State that updates everything that depends on it: observable values, computed values with automatic dependency tracking, effects, batching, stores and keyed list diffing.'
});

T({
  id:'rx-value', title:'Observable values', short:'Value:get() · Value:set() · onChange', sig:'local coins = Value(0); coins:Observe(fn); coins:set(10)',
  ex:{code:`
local function Value(initial)
    local self = { _value = initial, _listeners = {} }
    function self:get() return self._value end
    function self:set(new)
        if new == self._value then return end
        self._value = new
        for _, fn in self._listeners do fn(new) end
    end
    function self:Observe(fn) table.insert(self._listeners, fn) end
    return self
end

local coins = Value(0)
coins:Observe(function(v) print("label shows " .. v) end)
coins:set(25)
coins:set(25)
coins:set(40)`,
  steps:[
    ['local coins = Value(0)', 'A <b>value object</b>: it holds one piece of state and knows who depends on it.', {coins:'Value(0)'}],
    ['coins:Observe', 'The UI subscribes once. It never polls.', {coins:'Value(0)  listeners: 1'}],
    ['coins:set(25)', 'Setting a new value notifies every observer.', {coins:'Value(25)  listeners: 1'}, 'label shows 25'],
    ['if new == self._value', 'Setting the same value again does nothing. No wasted UI updates.'],
    ['coins:set(40)', '', {coins:'Value(40)  listeners: 1'}, 'label shows 40'],
  ]},
  body:`<p>Instead of remembering to update the coin label every place coins change, make coins an <b>observable value</b>. Anything that displays it subscribes once, and every change reaches it automatically.</p>
<p>This is the building block of reactive UI libraries like <b>Fusion</b> (whose <code>Value</code> works very much like this) and of state libraries in general.</p>`,
  uses:[`<b>HUD values</b>: coins, health, timer, ammo.`,
        `<b>Settings</b> that several systems react to.`],
  gotchas:[`Observers must be disconnected when their UI is destroyed, or they leak (and update destroyed labels).`,
           `Setting a table to the same table never notifies, even if its contents changed. Replace tables instead of mutating them.`]
});

T({
  id:'rx-computed', title:'Computed values and dependency tracking', short:'Computed(function() return a:get() * b:get() end)', sig:'Computed values re-run when anything they read changes',
  ex:{code:`
local current = nil  -- the computed that is currently running

local function Value(v)
    local self = { v = v, dependents = {} }
    function self:get()
        if current then self.dependents[current] = true end
        return self.v
    end
    function self:set(new)
        self.v = new
        for dep in self.dependents do dep:update() end
    end
    return self
end

local function Computed(fn)
    local self = { dependents = {} }
    function self:update()
        current = self
        self.v = fn()
        current = nil
        for dep in self.dependents do dep:update() end
    end
    self.get = function(s) if current then s.dependents[current] = true end return s.v end
    self:update()
    return self
end

local price, qty = Value(15), Value(2)
local total = Computed(function() return price:get() * qty:get() end)
print(total:get())
qty:set(5)
print(total:get())`,
  steps:[
    ['local price, qty', 'Two plain values.', {price:'15', qty:'2'}],
    ['local total = Computed', 'Create a computed value. It runs its function right away…'],
    ['current = self', '…with itself marked as "currently computing".'],
    ['if current then self.dependents', 'Every <code>:get()</code> during that run records the computed as a dependent. Nobody listed the dependencies by hand.', {price:'15  → total', qty:'2  → total'}],
    ['print(total:get())', '', {total:'30'}, '30'],
    ['qty:set(5)', 'Changing a dependency re-runs the computed automatically.', {qty:'5  → total', total:'75'}],
    ['print(total:get())', '', null, '75'],
  ]},
  body:`<p>A <b>computed</b> value is defined by a function of other values. The trick is <b>automatic dependency tracking</b>: while the function runs, a global "current" marker lets every <code>:get()</code> it calls register the computed as a dependent. When any of those values change later, the computed re-runs.</p>
<p>You write <code>price * qty</code> once, and it stays correct forever. No manual wiring, and no forgotten updates when a new dependency is added.</p>`,
  uses:[`<b>Derived UI</b>: totals, "can afford" flags, formatted text, colours by state.`,
        `<b>Game rules</b>: effective speed = base × buffs × terrain.`],
  gotchas:[`Dependencies read inside an <code>if</code> may be missed until that branch runs. Real libraries re-track dependencies on every run.`,
           `A computed that sets a value it reads loops forever.`,
           `This simplified version doesn't clean up old dependencies. Fusion and similar libraries do.`]
});

T({
  id:'rx-effects', title:'Effects: reacting with side effects', short:'Observer / effect runs when inputs change', sig:'Effect(function() label.Text = name:get() end)',
  ex:{code:`
local current
local function Value(v)
    local s = { v = v, subs = {} }
    function s:get() if current then s.subs[current] = true end return s.v end
    function s:set(n) if n == s.v then return end s.v = n for e in s.subs do e() end end
    return s
end
local function Effect(fn)
    local function run()
        local prev = current
        current = run
        fn()
        current = prev
    end
    run()
end

local name, hp = Value("Ana"), Value(100)
Effect(function() print(\`[nameplate] {name:get()} {hp:get()} hp\`) end)
hp:set(80)
name:set("Ana (AFK)")`,
  steps:[
    ['local name, hp', '', {name:'"Ana"', hp:'100'}],
    ['Effect(function()', 'An <b>effect</b> runs once immediately, tracking what it reads…', null, '[nameplate] Ana 100 hp'],
    ['hp:set(80)', '…then re-runs whenever any of those values change. The nameplate is never out of date.', {hp:'80'}, '[nameplate] Ana 80 hp'],
    ['name:set', '', {name:'"Ana (AFK)"'}, '[nameplate] Ana (AFK) 80 hp'],
  ]},
  body:`<p>Values and computeds hold state; <b>effects</b> push it out to the world: setting Instance properties, playing sounds, sending to the server. An effect is a function that reads values and does something. It re-runs when anything it read changes.</p>
<p>Keep effects at the edges, and keep all the logic in computeds. Then the logic stays pure and easy to test.</p>`,
  uses:[`<b>Binding UI</b> to state: text, visibility, colour, size.`,
        `<b>Syncing</b> a client's state to Instances.`],
  gotchas:[`Effects that run for every tiny change can be expensive. Batch changes (next topic).`,
           `Effects must be cleaned up with the UI they control.`]
});

T({
  id:'rx-batch', title:'Batching updates', short:'many changes, one update', sig:'Batch(function() a:set(1); b:set(2) end)',
  ex:{code:`
local pending, batching = {}, false
local renders = 0

local function Render() renders += 1 print("render #" .. renders) end
local function Schedule(fn)
    if batching then pending[fn] = true else fn() end
end
local function Batch(work)
    batching = true
    work()
    batching = false
    for fn in pending do fn() end
    table.clear(pending)
end

Schedule(Render)
Schedule(Render)
Batch(function()
    Schedule(Render)
    Schedule(Render)
    Schedule(Render)
end)`,
  steps:[
    [16, 'Outside a batch, each change renders immediately.', {renders:'1'}, 'render #1'],
    [17, '', {renders:'2'}, 'render #2'],
    [18, 'Inside a batch, scheduled updates are <b>collected</b>. A set keyed by function de-duplicates them.', {pending:'{ }'}],
    [21, 'Three changes, one entry in the pending set.', {pending:'{ Render }'}],
    [12, 'When the batch ends, each pending update runs once.', {renders:'3', pending:'{ }'}, 'render #3'],
  ]},
  body:`<p>Changing ten related values one after another would re-run every dependent effect ten times, showing in-between states nobody should see. <b>Batching</b> defers updates until a group of changes is finished, then runs each affected update once.</p>
<p>Many libraries batch automatically until the end of the frame (deferring to <code>task.defer</code> or a RunService step).</p>`,
  uses:[`<b>Loading a profile</b>: set fifty values, render once.`,
        `<b>Server snapshots</b> applied in one go on the client.`],
  gotchas:[`Code reading values inside a batch sees the new values, but the effects haven't run yet.`]
});

T({
  id:'rx-store', title:'Stores, reducers and selectors', short:'dispatch(action) → reducer → new state', sig:'state = Reducer(state, action)',
  ex:{code:`
local function Reducer(state, action)
    if action.type == "AddItem" then
        local items = table.clone(state.items)
        table.insert(items, action.item)
        return { items = items, gold = state.gold }
    elseif action.type == "Spend" then
        return { items = state.items, gold = state.gold - action.amount }
    end
    return state
end

local state = { items = {}, gold = 100 }
local lastItems = state.items

local function Dispatch(action)
    state = Reducer(state, action)
    if state.items ~= lastItems then
        lastItems = state.items
        print("inventory UI redraws: " .. #state.items .. " items")
    end
end

Dispatch({ type = "Spend", amount = 30 })
Dispatch({ type = "AddItem", item = "Bow" })
print(state.gold)`,
  steps:[
    ['local state =', 'The whole state in one table.', {state:'{ items = {}, gold = 100 }'}],
    ['Dispatch({ type = "Spend"', 'The reducer returns a <b>new</b> state, but reuses the same <code>items</code> table because items didn\'t change.', {state:'{ items = (same), gold = 70 }'}],
    ['if state.items ~= lastItems', 'The inventory UI compares one reference and sees nothing changed, so it skips redrawing.'],
    ['Dispatch({ type = "AddItem"', 'Adding an item makes a new items table.', {state:'{ items = { "Bow" }, gold = 70 }'}],
    ['print("inventory UI redraws', 'Different reference, so redraw.', null, 'inventory UI redraws: 1 items'],
    ['print(state.gold)', '', null, '70'],
  ]},
  body:`<p>A <b>store</b> holds the app's whole state. Changes are <b>actions</b> (plain tables describing what happened), and a pure <b>reducer</b> turns (state, action) into the next state, copying only what changed.</p>
<p>Because unchanged parts keep their identity, each piece of UI can check "did <i>my</i> slice change?" with a single <code>~=</code>. This is the Rodux/Redux model, and it pairs with immutable updates (Functional programming).</p>`,
  uses:[`<b>Complex client UI</b> state: menus, shop, inventory, settings.`,
        `<b>Replays and debugging</b>: log every action and you can rebuild any moment.`],
  gotchas:[`Mutating state inside a reducer breaks change detection. Every change must produce a new table along its path.`]
});

T({
  id:'rx-list', title:'Keyed list diffing', short:'reuse rows by key', sig:'ForKeys(list, create, update, remove)',
  ex:{code:`
local rows = {}  -- key -> row (pretend these are Frames)

local function Sync(players)
    local seen = {}
    for _, p in players do
        seen[p.id] = true
        local row = rows[p.id]
        if not row then
            row = { name = p.name }
            rows[p.id] = row
            print("create row " .. p.name)
        elseif row.name ~= p.name then
            row.name = p.name
            print("update row " .. p.name)
        end
    end
    for id, row in rows do
        if not seen[id] then
            rows[id] = nil
            print("destroy row " .. row.name)
        end
    end
end

Sync({ { id = 1, name = "Ana" }, { id = 2, name = "Bo" } })
Sync({ { id = 2, name = "Bo" }, { id = 3, name = "Cyd" } })`,
  steps:[
    ['Sync({ { id = 1', 'First sync: nothing exists, so both rows are created.', {rows:'{ [1] = Ana, [2] = Bo }'}, ['create row Ana', 'create row Bo']],
    ['Sync({ { id = 2', 'Second sync: Bo is matched <b>by key</b> and left alone, with no destroy and recreate.'],
    ['print("create row', 'Cyd is new, so one row is created.', {rows:'{ [1] = Ana, [2] = Bo, [3] = Cyd }'}, 'create row Cyd'],
    ['print("destroy row', 'Ana is gone, so only her row is destroyed.', {rows:'{ [2] = Bo, [3] = Cyd }'}, 'destroy row Ana'],
  ]},
  body:`<p>When a list changes, rebuilding every UI row is slow and causes flicker (and loses scroll positions and animations). <b>Keyed diffing</b> matches old and new items by a stable key (UserId, item GUID): create what's new, update what changed, destroy what left, and leave everything else alone.</p>
<p>Fusion's <code>ForPairs</code>/<code>ForKeys</code> and React-style libraries do this for you.</p>`,
  uses:[`<b>Player lists</b>, inventories, quest logs, chat.`],
  gotchas:[`Keys must be stable and unique. Using the array index as the key breaks as soon as items are inserted or removed.`]
});

T({
  id:'rx-cleanup', title:'Scopes and cleanup', short:'everything a component made dies with it', sig:'local scope = Scope(); scope:Add(...); scope:Destroy()',
  ex:{code:`
local function Scope()
    local items = {}
    return {
        Add = function(_, fn) table.insert(items, fn) end,
        Destroy = function()
            for i = #items, 1, -1 do items[i]() end
            table.clear(items)
        end,
    }
end

local listeners = 0
local function Subscribe(scope)
    listeners += 1
    scope:Add(function() listeners -= 1 end)
end

local shopScope = Scope()
Subscribe(shopScope)
Subscribe(shopScope)
print("open shop, listeners:", listeners)
shopScope:Destroy()
print("closed shop, listeners:", listeners)`,
  steps:[
    ['local shopScope = Scope()', 'A <b>scope</b> belongs to one piece of UI (the shop window).', {shopScope:'Scope{ }'}],
    ['Subscribe(shopScope)', 'Every subscription the shop makes registers its own undo in the scope.', {listeners:'2', shopScope:'Scope{ 2 cleanups }'}],
    ['print("open shop', '', null, 'open shop, listeners: 2'],
    ['shopScope:Destroy()', 'Closing the shop destroys its scope, and every subscription goes with it.', {listeners:'0', shopScope:'Scope{ }'}],
    ['print("closed shop', '', null, 'closed shop, listeners: 0'],
  ]},
  body:`<p>Reactive systems create lots of hidden connections: effects subscribed to values, computeds subscribed to computeds. If a UI component goes away without disconnecting them, the values keep updating a dead component forever.</p>
<p><b>Scopes</b> solve it the same way a Trove does. Every reactive object created for a component is added to its scope, and destroying the scope tears them all down. Fusion 0.3 is built around exactly this.</p>`,
  uses:[`<b>Windows, menus and pop-ups</b> that open and close repeatedly.`],
  gotchas:[`Passing the wrong scope (a long-lived one) to a short-lived component is a slow leak that's hard to spot.`]
});

T({
  id:'rx-tween', title:'Animated state', short:'a value that moves toward its goal', sig:'displayed = Spring(goal) / Tween(goal)',
  ex:{code:`
local function Follow(goal, speed)
    local shown = goal
    return function(newGoal, dt)
        goal = newGoal or goal
        shown += (goal - shown) * math.min(1, speed * dt)
        return math.floor(shown + 0.5)
    end
end

local coinsDisplay = Follow(0, 10)
for frame = 1, 4 do
    print(coinsDisplay(if frame == 1 then 100 else nil, 1 / 30))
end`,
  steps:[
    ['local coinsDisplay', 'The <b>displayed</b> value is separate from the real value.', {shown:'0', goal:'0'}],
    ['print(coinsDisplay', 'The goal jumps to 100. Each frame the display moves a third of the remaining gap.', {goal:'100', shown:'33.3'}, '33'],
    ['print(coinsDisplay', '', {shown:'55.6'}, '56'],
    ['print(coinsDisplay', '', {shown:'70.4'}, '70'],
    ['print(coinsDisplay', 'It eases toward the real value. Game logic still sees the exact 100 at once.', {shown:'80.2'}, '80'],
  ]},
  body:`<p>Reactive UI often wants the <b>display</b> to animate even though the <b>state</b> changes instantly: a coin counter rolling up, a health bar draining. Keep them separate. The real value is a plain Value, and an animated value follows it every frame.</p>
<p>Fusion's <code>Spring</code> and <code>Tween</code> are animated computeds. You can hand-roll the simple ease above with a per-frame update.</p>`,
  uses:[`<b>Counters, bars, gauges</b>, camera zoom.`],
  gotchas:[`Never use the displayed value for logic. "Can I afford it?" must read the real value.`]
});
})();
