(function(){
"use strict";
const T = Lab.subject({
  id:'closure', title:'Closures & upvalues', glyph:'closure',
  blurb:'Functions that remember the variables around them: factories, private state, memoising, binding and the leaks they can cause.'
});

T({
  id:'cl-capture', title:'A function that remembers', short:'function inside a function', sig:'local function make() local n = 0; return function() n += 1; return n end end',
  ex:{code:`
local function MakeCounter()
    local count = 0
    return function()
        count += 1
        return count
    end
end

local nextId = MakeCounter()
print(nextId())
print(nextId())

local other = MakeCounter()
print(other())`,
  steps:[
    [9, 'Call the factory.'],
    [2, 'A fresh <code>count</code> local is made for this call.', {count:'0'}],
    [3, 'The inner function uses <code>count</code>, so it keeps a link to it. That linked variable is an <b>upvalue</b>, and the function plus its upvalues is a <b>closure</b>.'],
    [9, '<code>MakeCounter</code> has returned, but its <code>count</code> lives on inside the closure.', {nextId:'function  (count = 0)', count:null}],
    [10, 'Each call changes the same captured <code>count</code>.', {nextId:'function  (count = 1)'}, '1'],
    [11, '', {nextId:'function  (count = 2)'}, '2'],
    [13, 'Calling the factory again makes a brand-new <code>count</code>.', {other:'function  (count = 0)'}],
    [14, '<code>other</code> has its own counter. The two never share.', {other:'function  (count = 1)'}, '1'],
  ]},
  body:`<p>A function can use local variables from the code around it. When it does, it <b>captures</b> them. They stay alive as long as the function does, even after the outer function has returned.</p>
<p>Each call to the outer function makes new locals, so each closure it returns gets its own private copy. That's a <b>factory</b>: one function that stamps out many independent little machines.</p>`,
  uses:[`<b>ID generators</b>, counters and timers with their own state.`,
        `<b>Callbacks</b> that need to know which player or button they belong to.`,
        `<b>Configuration</b>: build a damage function once with fixed multipliers baked in.`],
  gotchas:[`Captured variables are shared by reference, not copied. If the outer code changes the variable later, the closure sees the change.`,
           `Each closure is a separate allocation. Making thousands per frame shows up in memory profiles.`]
});

T({
  id:'cl-shared', title:'Two closures, one variable', short:'shared upvalues', sig:'getter and setter capture the same local',
  ex:{code:`
local function MakeWallet(start: number)
    local coins = start
    local function Get() return coins end
    local function Spend(amount: number)
        if amount > coins then return false end
        coins -= amount
        return true
    end
    return Get, Spend
end

local get, spend = MakeWallet(50)
print(spend(30), get())
print(spend(30), get())`,
  steps:[
    [12, 'Make a wallet with 50 coins.'],
    [2, 'One local, <code>coins</code>.', {coins:'50'}],
    [3, '<code>Get</code> captures <code>coins</code>.'],
    [4, '<code>Spend</code> captures the <b>same</b> <code>coins</code>, not a copy.'],
    [12, 'Both functions come back. Nothing outside can reach <code>coins</code> except through them.', {get:'function → coins', spend:'function → coins', coins:null}],
    [13, '<code>Spend(30)</code> lowers the shared variable to 20, then <code>Get</code> reads that same variable.', {'(coins)':'20'}, 'true 20'],
    [14, '30 is more than 20, so the spend is refused and nothing changes.', null, 'false 20'],
  ]},
  body:`<p>Every closure made in the same call shares the same upvalues. A setter and a getter made side by side really do read and write one variable.</p>
<p>That gives you <b>true privacy</b>. No other code can touch <code>coins</code>, because there's no table field to reach. The only way in is through the functions you returned.</p>`,
  uses:[`<b>Encapsulated state</b> for small systems without making a class.`,
        `<b>Rules enforced in one place</b>: the wallet can never go negative because only <code>Spend</code> changes it.`,
        `<b>Event handlers</b> that share a "busy" flag.`],
  gotchas:[`You can't inspect closure state in the debugger as easily as a table field. For data that's saved or sent over the network, use a table.`,
           `Returning many functions gets awkward. Past three or four, a table of functions (or a class) reads better.`]
});

T({
  id:'cl-loop', title:'Closures in loops', short:'each iteration gets its own variable', sig:'for i = 1, n do callbacks[i] = function() print(i) end end',
  ex:[{name:'for loop', code:`
local callbacks = {}
for i = 1, 3 do
    callbacks[i] = function() return i end
end

print(callbacks[1](), callbacks[3]())`,
  steps:[
    [1, 'A list to hold three functions.', {callbacks:'{ }'}],
    [2, 'First iteration. A <b>new</b> <code>i</code> is made for each pass of the loop.', {i:'1'}],
    [3, 'This closure captures this pass\'s <code>i</code>.', {callbacks:'{ fn(i=1) }'}],
    [3, 'The next pass gets a new <code>i</code>, which the next closure captures.', {i:'2', callbacks:'{ fn(i=1), fn(i=2) }'}],
    [3, '', {i:'3', callbacks:'{ fn(i=1), fn(i=2), fn(i=3) }'}],
    [6, 'Each closure kept its own <code>i</code>.', {i:null}, '1 3'],
  ]},
  {name:'shared outer variable', code:`
local callbacks = {}
local i = 1
while i <= 3 do
    callbacks[i] = function() return i end
    i += 1
end

print(callbacks[1](), callbacks[3]())`,
  steps:[
    [2, 'This time <code>i</code> is declared <b>once</b>, outside the loop.', {i:'1', callbacks:'{ }'}],
    [4, 'The closure captures that one <code>i</code>…', {callbacks:'{ fn(→i) }'}],
    [5, '…which keeps changing after the closure is made.', {i:'2'}],
    [5, 'All three closures point at the same variable.', {i:'4', callbacks:'{ fn(→i), fn(→i), fn(→i) }'}],
    [8, 'They all see its final value.', null, '4 4'],
  ]}],
  body:`<p>In Luau, a numeric or generic <code>for</code> loop makes a <b>fresh</b> loop variable on every pass. A closure made inside the loop captures that pass's value. That's the behaviour you almost always want.</p>
<p>The trap is a variable declared <b>outside</b> the loop: a <code>while</code> counter, or an accumulator. Every closure shares it and sees whatever it ends up as. The fix is a local copy inside the loop: <code>local index = i</code>.</p>`,
  uses:[`<b>Hooking up a row of buttons</b>, each knowing its own slot number.`,
        `<b>Scheduling</b> several delayed actions in a loop with <code>task.delay</code>.`],
  gotchas:[`Making a closure per item inside a loop that runs every frame creates a lot of garbage. Make them once.`,
           `Coming from JavaScript? Luau <code>for</code> variables already behave like <code>let</code>, not <code>var</code>.`]
});

T({
  id:'cl-private', title:'Private module state', short:'locals above the returned table', sig:'local secret = ... ; return { Use = function() ... secret ... end }',
  ex:{code:`
local Cooldowns = {}
local lastUsed = {}

function Cooldowns.Try(key: string, now: number, seconds: number): boolean
    local last = lastUsed[key]
    if last and now - last < seconds then
        return false
    end
    lastUsed[key] = now
    return true
end

print(Cooldowns.Try("dash", 10, 2))
print(Cooldowns.Try("dash", 11, 2))
print(Cooldowns.Try("dash", 12.5, 2))`,
  steps:[
    [1, 'The table other scripts will get from <code>require</code>.', {Cooldowns:'{ }'}],
    [2, '<code>lastUsed</code> is a local, <b>not</b> a field. Only functions in this file can see it.', {lastUsed:'{ }'}],
    [4, '<code>Try</code> is public, and it captures <code>lastUsed</code>.', {Cooldowns:'{ Try }'}],
    [13, 'First dash at time 10: no record, so it\'s allowed and recorded.', {lastUsed:'{ dash = 10 }'}, 'true'],
    [14, 'One second later: 11 − 10 = 1, which is less than 2, so it\'s refused.', null, 'false'],
    [15, '2.5 seconds later: allowed, and the time is updated.', {lastUsed:'{ dash = 12.5 }'}, 'true'],
  ]},
  body:`<p>A ModuleScript is just a function that runs once. Locals declared at the top of the file are upvalues for every function in it, but they aren't on the table you return. That makes them <b>private</b> to the module.</p>
<p>Use this for state other scripts must not touch directly. They can only go through the functions you expose, and those functions keep the rules.</p>`,
  uses:[`<b>Cooldown, rate-limit and session tables</b> inside a service module.`,
        `<b>Caches</b> that only the module should fill and clear.`,
        `<b>Constants and helpers</b> you don't want to show up in autocomplete.`],
  gotchas:[`Module state is shared by every script that requires it on the same side (server or client). It's one copy, not one per caller.`,
           `Private state is invisible to tests. Expose a <code>_reset()</code> for tests if you need one.`]
});

T({
  id:'cl-memo', title:'Memoising a function', short:'cache results by argument', sig:'Memoize(fn) -> fn',
  ex:{code:`
local function Memoize(fn)
    local cache = {}
    return function(n)
        local hit = cache[n]
        if hit ~= nil then return hit end
        local result = fn(n)
        cache[n] = result
        return result
    end
end

local work = 0
local slowXp = Memoize(function(level)
    work += 1
    return math.floor(100 * level ^ 1.5)
end)

print(slowXp(10), slowXp(10), slowXp(4))
print(work)`,
  steps:[
    [12, 'Counts how many times the slow function really runs.', {work:'0'}],
    [13, 'Wrap the XP formula. <code>Memoize</code> returns a new function that captures <code>fn</code> and a private <code>cache</code>.', {slowXp:'function  (cache = { })'}],
    [18, 'First call with 10: not cached, so the real function runs: 100 × 10^1.5 ≈ 3162.', {work:'1', slowXp:'function  (cache = { [10] = 3162 })'}],
    [18, 'Second call with 10: found in the cache, so it returns at once. <code>work</code> doesn\'t change.'],
    [18, '4 is new, so it\'s computed and cached.', {work:'2', slowXp:'function  (cache = { [10] = 3162, [4] = 800 })'}, '3162 3162 800'],
    [19, 'Three calls, only two real computations.', null, '2'],
  ]},
  body:`<p>A <b>higher-order function</b> takes a function and returns a new one. <code>Memoize</code> wraps any one-argument function with a private cache, so each input is only worked out once.</p>
<p>Check <code>~= nil</code>, not just "truthy". Otherwise a cached <code>false</code> would be computed again every time.</p>`,
  uses:[`<b>Level curves, price formulas, path lookups</b>: pure functions called with the same inputs again and again.`,
        `<b>Expensive string building</b> such as formatting item tooltips.`],
  gotchas:[`Only memoise <b>pure</b> functions, whose result depends only on their inputs. Caching something that reads the clock or random numbers gives stale answers.`,
           `The cache grows forever. Use a size limit (see <b>LRU cache</b> in Data structures) or weak values for big or unbounded inputs.`,
           `Table arguments are cached by identity, not by contents.`]
});

T({
  id:'cl-once', title:'Wrappers: once, debounce, throttle', short:'functions that guard functions', sig:'Once(fn)  ·  Throttle(fn, seconds)',
  ex:{code:`
local function Once(fn)
    local done = false
    return function(...)
        if done then return end
        done = true
        return fn(...)
    end
end

local function Throttle(fn, gap: number)
    local last = -math.huge
    return function(now: number, ...)
        if now - last < gap then return end
        last = now
        return fn(...)
    end
end

local giveStarter = Once(function(name) print("starter kit for", name) end)
giveStarter("Ana")
giveStarter("Ana")

local shoot = Throttle(function() print("bang") end, 0.5)
shoot(0) shoot(0.2) shoot(0.6)`,
  steps:[
    [19, '<code>Once</code> wraps the function with a captured <code>done</code> flag.', {giveStarter:'function  (done = false)'}],
    [20, 'First call: the flag is false, so it\'s set and the real function runs.', {giveStarter:'function  (done = true)'}, 'starter kit for Ana'],
    [21, 'Second call returns early. Nothing happens.'],
    [23, '<code>Throttle</code> captures <code>last</code>, the time of the last call it let through.', {shoot:'function  (last = -inf)'}],
    [24, 'At time 0 it fires. At 0.2 it\'s blocked (only 0.2 s since the last shot). At 0.6 it fires again.', {shoot:'function  (last = 0.6)'}, ['bang', 'bang']],
  ]},
  body:`<p>Lots of game rules have the shape "run this, but only if…". Rather than scattering flags and timestamps around your code, write the rule once as a <b>wrapper</b> that captures its own state and returns a guarded function.</p>
<ul><li><b>Once</b>: run the first time only.</li><li><b>Throttle</b>: at most once every <i>n</i> seconds; extra calls are dropped.</li><li><b>Debounce</b>: wait until calls stop for <i>n</i> seconds, then run once (needs <code>task.delay</code>; see Async).</li></ul>`,
  uses:[`<b>Touched events</b> that should only count once per hit.`,
        `<b>Fire rate</b> limits on weapons and abilities.`,
        `<b>One-time rewards</b> and tutorial steps.`],
  gotchas:[`The guard is per wrapper, not per player. For per-player throttles, key the state by player (a table inside the closure).`,
           `On the server, never trust a client's timestamp. Use <code>os.clock()</code> or <code>workspace:GetServerTimeNow()</code> on the server.`]
});

T({
  id:'cl-bind', title:'Binding arguments and self', short:'partial application', sig:'Bind(fn, a) -> function(...) return fn(a, ...) end',
  ex:{code:`
local function Bind(fn, ...)
    local bound = table.pack(...)
    return function(...)
        local args = table.pack(...)
        local all = table.move(args, 1, args.n, bound.n + 1, table.clone(bound))
        return fn(table.unpack(all, 1, bound.n + args.n))
    end
end

local function Damage(multiplier, target, amount)
    return \`{target} takes {amount * multiplier}\`
end

local critical = Bind(Damage, 2)
print(critical("Goblin", 15))

local Turret = { name = "T1" }
function Turret:Fire(at) return \`{self.name} fires at {at}\` end
local fire = Bind(Turret.Fire, Turret)
print(fire("Ana"))`,
  steps:[
    [14, '<code>Bind</code> saves the first arguments now and takes the rest later.', {critical:'function  (bound = { 2 })'}],
    [15, 'The wrapper adds the saved 2 before "Goblin" and 15, then calls <code>Damage(2, "Goblin", 15)</code>.', null, 'Goblin takes 30'],
    [17, 'An object with a method.', {Turret:'{ name = "T1", Fire }'}],
    [19, 'Methods are just functions whose first argument is <code>self</code>. Binding <code>Turret</code> as that argument gives a plain function you can hand to an event.', {fire:'function  (bound = { Turret })'}],
    [20, '', null, 'T1 fires at Ana'],
  ]},
  body:`<p><b>Partial application</b> fixes some of a function's arguments now and leaves the rest for later. The result is a closure that remembers the fixed ones.</p>
<p>Its most common job in Roblox is binding <code>self</code>. <code>event:Connect(obj.Method)</code> loses the object. <code>event:Connect(function(...) obj:Method(...) end)</code>, or a bound function, keeps it.</p>
<p><code>table.pack</code> records how many arguments there were in <code>.n</code>, so <code>nil</code> arguments survive the trip.</p>`,
  uses:[`<b>Connecting methods</b> to events and signals.`,
        `<b>Configured callbacks</b>: one handler function bound to different button IDs.`],
  gotchas:[`<code>Connect(obj.Method)</code> passes the event's arguments as <code>self</code>. It's a classic bug.`,
           `For one or two arguments a small inline closure is clearer than a general <code>Bind</code>.`]
});

T({
  id:'cl-leak', title:'Closures that leak memory', short:'what a closure keeps alive', sig:'connection captures obj → obj can never be collected',
  ex:{code:`
local listeners = {}
local function OnTick(fn) table.insert(listeners, fn) return #listeners end
local function Off(id) listeners[id] = nil end

local function SpawnEnemy(name)
    local enemy = { name = name, path = table.create(10000, 0) }
    local id = OnTick(function() enemy.age = (enemy.age or 0) + 1 end)
    enemy.Destroy = function() Off(id) end
    return enemy
end

local goblin = SpawnEnemy("Goblin")
goblin = nil
print(#listeners)

local orc = SpawnEnemy("Orc")
orc.Destroy()
orc = nil
print(listeners[2])`,
  steps:[
    [1, 'A global-ish list of tick callbacks, like a RunService connection list.', {listeners:'{ }'}],
    [12, 'Spawning makes a big enemy table and registers a closure that <b>captures</b> <code>enemy</code>.', {goblin:'{ name = "Goblin", path = {10000} }', listeners:'{ fn(→goblin) }'}],
    [13, 'You drop your reference… but <code>listeners[1]</code> still captures the enemy. It can never be collected. That\'s a <b>leak</b>.', {goblin:'nil'}],
    [14, '', null, '1'],
    [16, 'Second enemy, second listener.', {orc:'{ name = "Orc", … }', listeners:'{ fn(→goblin), fn(→orc) }'}],
    [17, '<code>Destroy</code> removes its own listener, so nothing refers to the orc any more.', {listeners:'{ fn(→goblin), nil }'}],
    [18, '', {orc:'nil'}],
    [19, 'The orc\'s closure is gone, so the orc can be collected.', null, 'nil'],
  ]},
  body:`<p>A closure keeps alive <b>everything it captures</b>. Something long-lived (an event connection, a global list, a module cache) holding a closure keeps that closure's captured objects alive too, however big they are.</p>
<p>The rule: <b>whatever registers a callback must also unregister it</b>. In Roblox that means keeping the <code>RBXScriptConnection</code> and calling <code>:Disconnect()</code> in your object's <code>Destroy</code>, or using a cleanup helper (see <b>Trove / Maid</b> in Composition).</p>`,
  uses:[`<b>Enemies, projectiles, UI panels</b>: anything spawned and destroyed many times.`,
        `<b>Player-scoped data</b> that must be released on <code>PlayerRemoving</code>.`],
  gotchas:[`Instance <code>:Destroy()</code> disconnects that instance's own events, but not connections to <i>other</i> objects' events (RunService, Players, a module's signal) that your closure captured.`,
           `Capturing <code>self</code> in a closure stored on <code>self</code> is fine. The cycle is collected once nothing outside refers to it.`,
           `Use the Developer Console's memory tab, or weak-table tricks, to confirm objects really go away.`]
});
})();
