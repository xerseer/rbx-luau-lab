(function(){
"use strict";
const T = Lab.subject({
  id:'async', title:'Async & scheduling', glyph:'async', level:'Advanced',
  blurb:'Code that waits without blocking: promises, turning callbacks into yields, cancellation, debounce, timeouts, concurrency limits and async locks.'
});

T({
  id:'as-promise', title:'Promises from scratch', short:'a value that arrives later', sig:'promise:Then(onOk, onErr) · Resolve(v) · Reject(e)',
  ex:{code:`
local function Promise(executor)
    local p = { state = "pending", callbacks = {} }
    local function settle(state, value)
        if p.state ~= "pending" then return end
        p.state, p.value = state, value
        for _, cb in p.callbacks do cb() end
    end
    function p.Then(onOk, onErr)
        local function run()
            if p.state == "ok" then onOk(p.value) elseif onErr then onErr(p.value) end
        end
        if p.state == "pending" then table.insert(p.callbacks, run) else run() end
    end
    task.spawn(executor, function(v) settle("ok", v) end, function(e) settle("err", e) end)
    return p
end

local load = Promise(function(resolve, _reject)
    task.wait(0.1)
    resolve({ coins = 40 })
end)
load.Then(function(data) print("loaded", data.coins) end, warn)
print("state:", load.state)`,
  steps:[
    [18, 'Create a promise. The executor starts running in its own thread.', {load:'{ state = "pending" }'}],
    [19, 'It waits (pretend this is a DataStore call), which yields back to the main code.'],
    [22, '<code>Then</code> registers what to do when the value arrives. It\'s still pending, so the callback is stored.', {load:'{ state = "pending", callbacks = { fn } }'}],
    [23, 'The main code carries on straight away.', null, 'state: pending'],
    [20, '0.1 s later: resolve settles the promise and runs the stored callbacks.', {load:'{ state = "ok", value = { coins = 40 } }'}],
    [22, '', null, 'loaded 40'],
  ]},
  body:`<p>A <b>promise</b> is an object for a value that isn't ready yet. It's either pending, fulfilled or rejected, and it settles <b>once</b>. Code attaches <code>Then</code> handlers instead of blocking.</p>
<p>The community library <b>evaera's Promise</b> is a complete version: chaining, <code>Promise.all</code>, cancellation and timeouts. Building a small one shows what's underneath: a state, a value and a list of callbacks.</p>`,
  uses:[`<b>DataStore, HTTP and Marketplace</b> calls composed without callback pyramids.`,
        `<b>Waiting for several things</b> at once (<code>Promise.all</code>).`],
  gotchas:[`Settling twice is ignored, as it should be. Make sure exactly one path settles.`,
           `Errors inside handlers need catching too. Real libraries route them into the next promise.`]
});

T({
  id:'as-await', title:'Callbacks into yields', short:'pause until a callback fires', sig:'local thread = coroutine.running(); ... task.spawn(thread, result); coroutine.yield()',
  ex:{code:`
local function FakeRequest(name, callback)
    task.delay(0.2, function() callback("data for " .. name) end)
end

local function Await(name)
    local thread = coroutine.running()
    FakeRequest(name, function(result)
        task.spawn(thread, result)
    end)
    return coroutine.yield()
end

task.spawn(function()
    print("asking")
    local a = Await("Ana")
    print(a)
    local b = Await("Bo")
    print(b)
end)
print("main is free")`,
  steps:[
    [13, 'Start a worker thread.'],
    [14, '', null, 'asking'],
    [6, 'Remember <b>which thread</b> is waiting.', {thread:'worker'}],
    [7, 'Start the callback-style request…'],
    [10, '…then yield. The worker pauses here, and the main code runs on.', null],
    [20, '', null, 'main is free'],
    [8, '0.2 s later the callback fires and <b>resumes</b> the waiting thread with the result.', {result:'"data for Ana"'}],
    [16, '<code>Await</code> returned the value. The worker reads top to bottom.', {a:'"data for Ana"', result:null}, 'data for Ana'],
    [18, 'Same again for the second request.', {b:'"data for Bo"'}, 'data for Bo'],
  ]},
  body:`<p>Callback APIs ("call me when it's done") turn code inside out. You can wrap any of them into a function that <b>looks</b> blocking: record the current thread, start the operation, yield, and have the callback resume the thread with the result.</p>
<p>Roblox's own yielding functions (<code>WaitForChild</code>, <code>GetAsync</code>, <code>Event:Wait()</code>) work exactly like this.</p>`,
  uses:[`<b>Wrapping custom events</b>: "wait until the player presses E or 10 seconds pass".`,
        `<b>Readable sequences</b> made of async steps.`],
  gotchas:[`Use <code>task.spawn(thread, …)</code>, not <code>coroutine.resume</code>, to resume threads that the Roblox scheduler also knows about.`,
           `If the callback never fires, the thread waits forever. Add a timeout (later topic).`]
});

T({
  id:'as-cancel', title:'Cancellation tokens', short:'ask long jobs to stop', sig:'if token.cancelled then return end',
  ex:{code:`
local function NewToken() return { cancelled = false } end

local function Countdown(token, from)
    for n = from, 1, -1 do
        if token.cancelled then
            print("countdown stopped at " .. n)
            return
        end
        print(n)
        task.wait(1)
    end
    print("GO")
end

local token = NewToken()
task.spawn(Countdown, token, 5)
task.delay(2.5, function() token.cancelled = true end)`,
  steps:[
    [15, 'A token is a shared flag the job checks.', {token:'{ cancelled = false }'}],
    [16, 'Start the job.', {n:'5'}, '5'],
    [9, 'It ticks each second…', {n:'4'}, '4'],
    [9, '', {n:'3'}, '3'],
    [17, 'At 2.5 s something cancels it (the round ended, the player left).', {token:'{ cancelled = true }'}],
    [6, 'At its next check the job notices and stops cleanly, with no half-finished state.', {n:'2'}, 'countdown stopped at 2'],
  ]},
  body:`<p>Long-running async work (countdowns, cutscenes, loading, AI routines) often needs stopping part-way. <code>task.cancel(thread)</code> kills a thread immediately, which can leave things half done. A <b>cancellation token</b> lets the job stop itself at a safe point and clean up.</p>
<p>Pass one token to every part of a job, and cancelling it stops them all.</p>`,
  uses:[`<b>Round timers</b> that stop when the round ends early.`,
        `<b>Ability channels</b> interrupted by stuns.`,
        `<b>Player-scoped work</b> cancelled on PlayerRemoving.`],
  gotchas:[`The job only stops when it checks. Check after every yield.`,
           `Combine with a Trove so cancelling also cleans up what the job created.`]
});

T({
  id:'as-debounce', title:'Debounce with timers', short:'run once after things go quiet', sig:'cancel the pending timer and start a new one on each call',
  ex:{code:`
local function Debounce(seconds, fn)
    local pending
    return function(...)
        if pending then task.cancel(pending) end
        local args = table.pack(...)
        pending = task.delay(seconds, function()
            pending = nil
            fn(table.unpack(args, 1, args.n))
        end)
    end
end

local saveSettings = Debounce(0.5, function(volume) print("saved volume " .. volume) end)

saveSettings(0.2)
task.wait(0.1) saveSettings(0.4)
task.wait(0.1) saveSettings(0.7)
task.wait(1)
print("done")`,
  steps:[
    [13, 'Wrap the save so it only runs once the slider stops moving.', {saveSettings:'debounced fn'}],
    [15, 'First change: start a 0.5 s timer.', {pending:'timer → 0.2'}],
    [16, '0.1 s later another change cancels that timer and starts a new one.', {pending:'timer → 0.4'}],
    [17, 'Again.', {pending:'timer → 0.7'}],
    [8, 'Things go quiet for 0.5 s, so only the <b>last</b> value is saved.', {pending:'nil'}, 'saved volume 0.7'],
    [19, '', null, 'done'],
  ]},
  body:`<p><b>Debounce</b> waits until calls stop for a while, then runs once with the latest arguments. Each new call cancels the pending timer (<code>task.cancel</code> on the thread from <code>task.delay</code>) and starts again.</p>
<p>Compare with <b>throttle</b> (Closures › wrappers), which runs at most once per interval while calls keep coming.</p>`,
  uses:[`<b>Saving settings</b> while a slider is dragged.`,
        `<b>Search boxes</b> that query after typing pauses.`,
        `<b>Rebuilding</b> a navigation grid after a burst of building changes.`],
  gotchas:[`The last call wins. If every call matters, queue them instead.`]
});

T({
  id:'as-timeout', title:'Timeouts and races', short:'first of several outcomes wins', sig:'Race({ waitForEvent, timeout })',
  ex:{code:`
local function Race(starters)
    local thread = coroutine.running()
    local done = false
    for name, start in starters do
        start(function(value)
            if done then return end
            done = true
            task.spawn(thread, name, value)
        end)
    end
    return coroutine.yield()
end

task.spawn(function()
    local winner, value = Race({
        reply = function(finish) task.delay(3, finish, "accepted") end,
        timeout = function(finish) task.delay(1, finish, nil) end,
    })
    print(winner, value)
end)`,
  steps:[
    [14, 'Start a race: a trade reply that takes 3 s, and a 1-second timeout.'],
    [4, 'Each competitor gets a <code>finish</code> callback.'],
    [11, 'The waiting thread yields until one finishes.'],
    [6, 'At 1 s the timeout finishes first. It marks the race done and resumes the waiter.', {done:'true'}],
    [19, '', {winner:'"timeout"', value:'nil'}, 'timeout nil'],
    [6, 'At 3 s the reply arrives, sees <code>done</code> and is ignored. The waiter was not resumed twice.'],
  ]},
  body:`<p>Anything you wait for might never happen: the other player doesn't answer, a remote is never fired, a part is never added. A <b>race</b> waits for whichever of several outcomes comes first, and a timeout is just one competitor.</p>
<p>The <code>done</code> flag is essential. Resuming a thread twice would run code after it with the wrong values.</p>`,
  uses:[`<b>Trade and party invites</b> that expire.`,
        `<b>WaitForChild with a fallback</b>.`,
        `<b>Server requests</b> that must answer within a deadline.`],
  gotchas:[`The losers keep running (the 3-second timer still fires). Cancel them if they're expensive.`]
});

T({
  id:'as-pool', title:'Limiting concurrency', short:'at most N jobs at once', sig:'a queue + N worker threads',
  ex:{code:`
local MAX_WORKERS = 2
local queue = { "Ana", "Bo", "Cyd", "Dee", "Eve" }
local active, maxSeen = 0, 0

local function Worker(id)
    while #queue > 0 do
        local name = table.remove(queue, 1)
        active += 1
        maxSeen = math.max(maxSeen, active)
        print(\`worker {id} loads {name}\`)
        task.wait(0.5)
        active -= 1
    end
end

for id = 1, MAX_WORKERS do task.spawn(Worker, id) end
task.wait(2)
print("max at once:", maxSeen)`,
  steps:[
    [2, 'Five slow jobs to run.', {queue:'{ Ana, Bo, Cyd, Dee, Eve }'}],
    [16, 'Start only two workers.'],
    [10, 'Each takes the next job and works on it.', {queue:'{ Cyd, Dee, Eve }', active:'2'}, ['worker 1 loads Ana', 'worker 2 loads Bo']],
    [10, 'As each finishes, it takes the next. Never more than two at once.', {queue:'{ Eve }'}, ['worker 1 loads Cyd', 'worker 2 loads Dee']],
    [10, '', {queue:'{ }'}, 'worker 1 loads Eve'],
    [18, '', null, 'max at once: 2'],
  ]},
  body:`<p>Starting every async job at once can overwhelm a rate-limited service (DataStores, HTTP) or the server itself. A <b>worker pool</b> runs a fixed number of threads that each pull from a shared queue. Throughput stays steady and the limit is never exceeded.</p>
<p>Because Luau threads only switch at yields, <code>table.remove(queue, 1)</code> can't be interrupted, so two workers never take the same job.</p>`,
  uses:[`<b>Loading or saving many profiles</b> on server shutdown.`,
        `<b>Batch HTTP</b> to your own backend.`,
        `<b>Asset preloading</b> in chunks.`],
  gotchas:[`If a job errors, the worker thread dies and capacity drops. Wrap each job in pcall.`]
});

T({
  id:'as-mutex', title:'Async locks (mutex)', short:'one async section at a time per key', sig:'lock:Acquire(key) ... lock:Release(key)',
  ex:{code:`
local busy = {}
local waiting = {}

local function Acquire(key)
    while busy[key] do
        waiting[key] = waiting[key] or {}
        table.insert(waiting[key], coroutine.running())
        coroutine.yield()
    end
    busy[key] = true
end

local function Release(key)
    busy[key] = nil
    local q = waiting[key]
    if q and #q > 0 then task.spawn(table.remove(q, 1)) end
end

local coins = 100
local function Purchase(who, price)
    Acquire("Ana")
    local current = coins
    task.wait(0.1)                -- a yielding save
    coins = current - price
    print(who, "->", coins)
    Release("Ana")
end

task.spawn(Purchase, "click 1", 30)
task.spawn(Purchase, "click 2", 30)`,
  steps:[
    [29, 'Two purchases start almost at the same time (a double-click).'],
    [10, 'The first takes the lock.', {busy:'{ Ana = true }'}],
    [22, 'It reads 100 and yields on the save.', {current:'100'}],
    [7, 'The second finds the lock taken and queues itself. <b>Without the lock</b> it would also read 100, and both would write 70.', {waiting:'{ Ana = { click 2 } }'}],
    [25, '', {coins:'70'}, 'click 1 -> 70'],
    [14, 'Releasing wakes the next waiter…', {busy:'{ }'}],
    [25, '…which now reads the up-to-date 70.', {coins:'40', current:'70'}, 'click 2 -> 40'],
  ]},
  body:`<p>Luau never runs two threads at the same instant, but a thread can <b>yield in the middle</b> of a read-modify-write, and another thread can run in that gap. That's a race condition, and it's how double-click purchases give items twice or charge once.</p>
<p>An async <b>lock</b> per key (per player, per item) makes the second caller wait until the first has finished.</p>`,
  uses:[`<b>Purchases, trades, crafting</b>: anything that reads, yields, then writes.`],
  gotchas:[`Always release, even on error (use the pcall-cleanup pattern).`,
           `Locks taken in different orders by two jobs can deadlock. Lock one key at a time where possible.`]
});

T({
  id:'as-signal-wait', title:'Waiting on your own signals', short:'signal:Wait()', sig:'local value = signal:Wait()',
  ex:{code:`
local Signal = {}
Signal.__index = Signal
function Signal.new() return setmetatable({ waiting = {}, handlers = {} }, Signal) end
function Signal:Connect(fn) table.insert(self.handlers, fn) end
function Signal:Wait()
    table.insert(self.waiting, coroutine.running())
    return coroutine.yield()
end
function Signal:Fire(...)
    for _, fn in self.handlers do task.spawn(fn, ...) end
    local waiting = self.waiting
    self.waiting = {}
    for _, thread in waiting do task.spawn(thread, ...) end
end

local roundEnded = Signal.new()
task.spawn(function()
    local winner = roundEnded:Wait()
    print("results screen for " .. winner)
end)
print("round running")
roundEnded:Fire("Red")`,
  steps:[
    [16, 'A signal with both Connect and Wait.', {roundEnded:'Signal'}],
    [18, 'A thread waits for the round to end. It\'s parked in the signal\'s waiting list.', {roundEnded:'Signal{ waiting = { thread } }'}],
    [21, '', null, 'round running'],
    [22, '<code>Fire</code> resumes every waiting thread with the arguments, then clears the list.', {roundEnded:'Signal{ waiting = { } }'}],
    [19, '', {winner:'"Red"'}, 'results screen for Red'],
  ]},
  body:`<p>Roblox events have <code>:Wait()</code>. Your own signals can too: store waiting threads and resume them with the fired values. Swapping in a fresh list before resuming means a thread that immediately waits again lands in the <b>next</b> list, not the one being processed.</p>`,
  uses:[`<b>Round flow</b>: wait for "round ended", then show results.`,
        `<b>Tutorial steps</b>: wait for "item equipped".`],
  gotchas:[`<code>:Wait()</code> waits forever if the signal never fires. Race it with a timeout where that matters.`]
});
})();
