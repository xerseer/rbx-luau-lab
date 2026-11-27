(function(){
"use strict";
const T = Lab.subject({
  id:'coro', title:'Coroutines', glyph:'coro',
  blurb:'Functions that can pause and resume: generators, pipelines, scripted sequences and a scheduler of your own.'
});

T({
  id:'co-basics', title:'Pause and resume', short:'create · resume · yield · status', sig:'coroutine.create(fn)  coroutine.resume(co, ...)  coroutine.yield(...)  coroutine.status(co)',
  ex:{code:`
local co = coroutine.create(function()
    print("step 1")
    coroutine.yield()
    print("step 2")
end)

print(coroutine.status(co))
coroutine.resume(co)
print(coroutine.status(co))
coroutine.resume(co)
print(coroutine.status(co))
print(coroutine.resume(co))`,
  steps:[
    [1, '<code>create</code> wraps the function in a <b>thread</b>, but doesn\'t start it.', {co:'thread  suspended (not started)'}],
    [7, '', null, 'suspended'],
    [8, '<code>resume</code> starts running the function body…'],
    [2, '', {co:'thread  running'}, 'step 1'],
    [3, '<code>yield</code> pauses the thread right here and hands control back to whoever resumed it.', {co:'thread  suspended at line 4'}],
    [9, 'Back in the main code. The function is frozen in the middle, with its locals intact.', null, 'suspended'],
    [10, 'Resume again: it continues from <b>just after</b> the yield.'],
    [4, '', {co:'thread  running'}, 'step 2'],
    [11, 'The function reached its end, so the thread is <b>dead</b>.', {co:'thread  dead'}, 'dead'],
    [12, 'A dead thread can\'t be resumed. <code>resume</code> returns false and a message.', null, 'false cannot resume dead coroutine'],
  ]},
  body:`<p>A <b>coroutine</b> is a function that can stop part-way (<code>coroutine.yield</code>) and later carry on from the same spot (<code>coroutine.resume</code>). Its local variables and position are kept while it's paused.</p>
<p>Only one coroutine runs at a time. Nothing happens in parallel. A coroutine runs until it yields or finishes, and then the code that resumed it carries on. That makes them easy to reason about.</p>
<p>Its <code>status</code> is one of <code>"suspended"</code>, <code>"running"</code>, <code>"normal"</code> (it resumed another coroutine and is waiting for it) or <code>"dead"</code>.</p>`,
  uses:[`<b>Long tasks spread across frames</b>: generate a map a chunk at a time.`,
        `<b>Sequences</b> written top to bottom: cutscenes, tutorials, boss phases.`,
        `<b>Everything in Roblox's scheduler</b>: <code>task.wait</code> is a yield to the engine.`],
  gotchas:[`<code>coroutine.resume</code> never throws. If the coroutine errors, resume returns <code>false, message</code>, so check it or the error disappears.`,
           `In Roblox, prefer <code>task.spawn</code> to start a thread the engine should manage. Use raw coroutines when <b>you</b> decide when it resumes.`]
});

T({
  id:'co-values', title:'Passing values both ways', short:'resume(co, x) ↔ yield(y)', sig:'local got = coroutine.yield(sent)   ·   local ok, sent = coroutine.resume(co, got)',
  ex:{code:`
local adder = coroutine.create(function(first)
    local total = first
    while true do
        local amount = coroutine.yield(total)
        total += amount
    end
end)

print(coroutine.resume(adder, 10))
print(coroutine.resume(adder, 5))
print(coroutine.resume(adder, 2))`,
  steps:[
    [9, 'The <b>first</b> resume passes its arguments in as the function\'s parameters.', {first:'10'}],
    [2, '', {total:'10'}],
    [4, '<code>yield(total)</code> pauses and sends 10 <b>out</b>. It becomes the result of <code>resume</code>.'],
    [9, 'resume returns <code>true</code> (no error) and then whatever was yielded.', null, 'true 10'],
    [10, 'The next resume sends 5 <b>in</b>…'],
    [4, '…and it comes back as the return value of the <code>yield</code> that was paused.', {amount:'5'}],
    [5, '', {total:'15'}],
    [4, 'Loop round and yield the new total out.', null],
    [10, '', null, 'true 15'],
    [11, 'Same again with 2.', {amount:'2', total:'17'}, 'true 17'],
  ]},
  body:`<p>Values travel both ways:</p>
<ul><li>The first <code>resume(co, a, b)</code> passes <code>a, b</code> as the function's parameters.</li>
<li><code>yield(x, y)</code> makes the waiting <code>resume</code> return <code>true, x, y</code>.</li>
<li>The next <code>resume(co, z)</code> makes the paused <code>yield</code> return <code>z</code>.</li>
<li>When the function returns, its return values come out of the last <code>resume</code>.</li></ul>
<p>So a coroutine is like a conversation. Each side speaks in turn and waits for the reply.</p>`,
  uses:[`<b>Running totals and accumulators</b> fed one value at a time.`,
        `<b>Dialogue trees</b>: yield a line, receive the player's choice.`,
        `<b>Parsers</b> fed with chunks of data as they arrive.`],
  gotchas:[`The value sent by the <b>first</b> resume goes to the parameters, not to a yield. Off-by-one confusion here is common.`,
           `Remember the leading <code>true</code>/<code>false</code> from <code>resume</code> when unpacking results.`]
});

T({
  id:'co-wrap', title:'Generators with coroutine.wrap', short:'for x in coroutine.wrap(fn) do', sig:'coroutine.wrap(fn) -> function',
  ex:{code:`
local function Range(from: number, to: number, step: number)
    return coroutine.wrap(function()
        for value = from, to, step do
            coroutine.yield(value)
        end
    end)
end

for wave in Range(5, 20, 5) do
    print("wave", wave)
end`,
  steps:[
    [9, '<code>Range</code> returns a <b>wrapped</b> coroutine: a plain function that resumes the thread each time it\'s called.', {iterator:'function (wrapped thread)'}],
    [3, 'The generic <code>for</code> calls the function. The thread starts and the loop inside begins.', {value:'5'}],
    [4, 'Yield 5. The outer <code>for</code> receives it as <code>wave</code>.'],
    [10, '', {wave:'5'}, 'wave 5'],
    [4, 'The next call resumes inside the inner loop.', {value:'10', wave:'10'}, 'wave 10'],
    [4, '', {value:'15', wave:'15'}, 'wave 15'],
    [4, '', {value:'20', wave:'20'}, 'wave 20'],
    [5, 'The inner loop ends and the function returns nothing, so the call returns nil and the outer <code>for</code> stops.', {value:null, wave:null}],
  ]},
  body:`<p><code>coroutine.wrap(fn)</code> returns a function. Each call resumes the thread and returns what it yields, with no <code>true</code> in front. If the thread errors, the call re-throws the error.</p>
<p>That's exactly the shape a generic <code>for</code> loop wants. So a <b>generator</b> is any wrapped function that yields values one at a time. You can write the logic as normal nested loops instead of tracking "where was I?" by hand.</p>`,
  uses:[`<b>Walking trees and grids</b>: yield each cell or node in a recursive search.`,
        `<b>Endless sequences</b>: spawn patterns, IDs, waves.`,
        `<b>Lazy processing</b>: only produce the next value when it's asked for.`],
  gotchas:[`Calling a wrapped function after it's finished errors (<code>cannot resume dead coroutine</code>).`,
           `A wrapped generator can't be restarted. Call the factory again to get a fresh one.`,
           `For simple ranges a numeric <code>for</code> is faster. Generators shine when the walking logic is complicated.`],
  code:`
-- Depth-first walk of a nested folder-like table, written as a generator.
type Node = { name: string, children: {Node}? }

local function Walk(root: Node)
    return coroutine.wrap(function()
        local function visit(node: Node, depth: number)
            coroutine.yield(node, depth)
            for _, child in node.children or {} do
                visit(child, depth + 1)
            end
        end
        visit(root, 0)
    end)
end

local tree: Node = { name = "Map", children = {
    { name = "Lobby" },
    { name = "Arena", children = { { name = "Spawns" }, { name = "Loot" } } },
} }

for node, depth in Walk(tree) do
    print(string.rep("  ", depth) .. node.name)
end`
});

T({
  id:'co-pipeline', title:'Pipelines: producer → filter → consumer', short:'chain generators', sig:'Consume(Filter(Produce()))',
  ex:{code:`
local function Produce(list)
    return coroutine.wrap(function()
        for _, item in list do coroutine.yield(item) end
    end)
end

local function Filter(source, keep)
    return coroutine.wrap(function()
        for item in source do
            if keep(item) then coroutine.yield(item) end
        end
    end)
end

local drops = Produce({ "common", "rare", "common", "epic" })
local good = Filter(drops, function(r) return r ~= "common" end)

for item in good do print(item) end`,
  steps:[
    [15, 'A producer that yields each drop in turn.', {drops:'generator → "common", "rare", …'}],
    [16, 'A filter that pulls from <code>drops</code> and passes on only some items.', {good:'generator (pulls from drops)'}],
    [18, 'The loop asks <code>good</code> for an item, <code>good</code> asks <code>drops</code>, and <code>drops</code> yields "common".', {item:'"common"'}],
    [10, '"common" fails the test, so the filter pulls again. "rare" passes and is yielded.', {item:'"rare"'}],
    [18, '', null, 'rare'],
    [10, '"common" is skipped, then "epic" passes.', {item:'"epic"'}],
    [18, '', null, 'epic'],
    [18, 'The producer runs out, so the filter\'s loop ends, so the outer loop ends.', {item:null}],
  ]},
  body:`<p>Generators can feed each other. Each stage pulls one value from the stage before it, does its work and yields the result. Nothing is processed until the final consumer asks for it, and no in-between lists are built.</p>
<p>This keeps each stage tiny and testable, and you can plug stages together in any order.</p>`,
  uses:[`<b>Loot and reward processing</b>: roll → filter by rarity → apply bonuses → grant.`,
        `<b>Log or chat processing</b>: split → filter spam → format.`,
        `<b>Streaming data</b> through several transforms without big temporary tables.`],
  gotchas:[`Every stage is a thread with its own stack. For small lists, a plain loop or <code>table</code> functions are cheaper.`,
           `If a stage errors, it surfaces at the consumer, which can make tracebacks confusing.`]
});

T({
  id:'co-sequence', title:'Scripted sequences', short:'a cutscene written top to bottom', sig:'each step yields, a driver resumes',
  ex:{code:`
local intro = coroutine.wrap(function()
    print("Guide: Welcome!")
    coroutine.yield("wait for click")
    print("Guide: Grab the sword.")
    local picked = coroutine.yield("wait for pickup")
    print(\`Guide: Nice {picked}!\`)
    return "done"
end)

print(intro())
print(intro())
print(intro("Iron Sword"))`,
  steps:[
    [10, 'The game starts the sequence.'],
    [2, '', null, 'Guide: Welcome!'],
    [3, 'It yields a request: "tell me when the player clicks". The game knows what to wait for.'],
    [10, '', null, 'wait for click'],
    [11, 'The click happened, so the game resumes it.'],
    [4, '', null, 'Guide: Grab the sword.'],
    [5, 'It yields again and waits for a pickup.'],
    [11, '', null, 'wait for pickup'],
    [12, 'The game resumes it with what was picked up.'],
    [6, '', {picked:'"Iron Sword"'}, 'Guide: Nice Iron Sword!'],
    [7, 'Returning ends the sequence.', null],
    [12, '', null, 'done'],
  ]},
  body:`<p>Tutorials, cutscenes and boss phases are naturally "do this, then wait for that, then do this". Written with callbacks they become a tangle. Written as a coroutine they read top to bottom.</p>
<p>The sequence <b>yields a description</b> of what it's waiting for. A small driver in the game listens for that event and resumes it. The sequence never needs to know about events or timers.</p>`,
  uses:[`<b>Tutorials</b> that wait for real player actions.`,
        `<b>NPC dialogue</b> with branching choices.`,
        `<b>Boss fights</b> with phases that wait for health thresholds.`],
  gotchas:[`If the driver forgets to resume, the sequence silently stops for good. Log what each yield is waiting for.`,
           `Keep sequences free of game state you can't restore if the player leaves mid-way.`]
});

T({
  id:'co-scheduler', title:'A tiny scheduler of your own', short:'resume threads when their time comes', sig:'queue of {thread, wakeAt}; each tick resume the ready ones',
  ex:{code:`
local queue = {}
local now = 0

local function Spawn(fn)
    table.insert(queue, { thread = coroutine.create(fn), wakeAt = 0 })
end
local function Sleep(seconds)
    coroutine.yield(now + seconds)
end
local function Step(dt)
    now += dt
    for i = #queue, 1, -1 do
        local job = queue[i]
        if job.wakeAt <= now then
            local _, wakeAt = coroutine.resume(job.thread)
            if coroutine.status(job.thread) == "dead" then table.remove(queue, i) else job.wakeAt = wakeAt end
        end
    end
end

Spawn(function() print("A start", now) Sleep(2) print("A end", now) end)
Spawn(function() print("B start", now) Sleep(1) print("B end", now) end)
Step(0) Step(1) Step(1)`,
  steps:[
    [21, 'Two jobs are queued. Neither has run yet.', {queue:'{ A(wake 0), B(wake 0) }', now:'0'}],
    [23, '<code>Step(0)</code>: both are due. The list is walked backwards, so B runs first.', null, ['B start 0', 'A start 0']],
    [8, 'Each job calls <code>Sleep</code>, which yields the time it wants to wake at. The scheduler stores it.', {queue:'{ A(wake 2), B(wake 1) }'}],
    [23, '<code>Step(1)</code>: now = 1. B is due and finishes. A isn\'t due yet.', {now:'1', queue:'{ A(wake 2) }'}, 'B end 1'],
    [23, '<code>Step(1)</code>: now = 2. A is due and finishes.', {now:'2', queue:'{ }'}, 'A end 2'],
  ]},
  body:`<p>Roblox's <code>task</code> library is a scheduler: it resumes threads when their wait is over. You can build the same thing for things <b>you</b> control: turn-based games, replays, a deterministic simulation or a paused-game clock.</p>
<p>The trick is that <code>Sleep</code> doesn't really wait. It yields "wake me at time X", and the scheduler decides when to resume.</p>`,
  uses:[`<b>Turn-based combat</b> where "wait 2 turns" means turns, not seconds.`,
        `<b>Pausable game logic</b>: just stop calling <code>Step</code>.`,
        `<b>Deterministic simulations and replays</b> driven by a fixed time step.`],
  gotchas:[`Jobs that never yield or finish block every other job. Coroutines aren't pre-emptive.`,
           `Check <code>resume</code>'s first value. The example ignores errors to stay short.`,
           `Don't mix this with <code>task.wait</code> inside the same job. That yields to Roblox, not to your scheduler.`]
});

T({
  id:'co-errors', title:'Errors, close and cleanup', short:'resume returns false · wrap rethrows', sig:'ok, err = coroutine.resume(co)   ·   coroutine.close(co)',
  ex:{code:`
local risky = coroutine.create(function()
    coroutine.yield("working")
    error("boom", 0)
end)

print(coroutine.resume(risky))
print(coroutine.resume(risky))
print(coroutine.status(risky))

local stuck = coroutine.create(function() coroutine.yield() end)
coroutine.resume(stuck)
print(coroutine.close(stuck), coroutine.status(stuck))`,
  steps:[
    [6, 'The first resume runs up to the yield. No problem.', {risky:'thread  suspended'}, 'true working'],
    [7, 'The second resume hits <code>error</code>. resume catches it and returns <code>false, message</code>.', {risky:'thread  dead'}, 'false boom'],
    [8, 'A thread that errored is dead.', null, 'dead'],
    [10, 'A thread paused forever, waiting for something that will never happen.', {stuck:'thread  suspended'}],
    [11, '', null],
    [12, '<code>coroutine.close</code> kills a suspended thread so it can be collected. It returns true if the thread had no error.', {stuck:'thread  dead'}, 'true dead'],
  ]},
  body:`<p>Errors inside a coroutine don't spread to the code that resumed it:</p>
<ul><li><code>coroutine.resume</code> returns <code>false, err</code>.</li><li>A <code>coroutine.wrap</code> function re-throws the error to its caller.</li></ul>
<p><code>coroutine.close(co)</code> ends a suspended coroutine for good. Use it for jobs that were cancelled and will never be resumed. In Roblox, <code>task.cancel(thread)</code> does the same for threads the engine is scheduling.</p>
<p>To get a full traceback from inside a coroutine, use <code>debug.traceback(co)</code> or <code>xpcall</code> inside the thread.</p>`,
  uses:[`<b>Cancelling</b> a cutscene or ability that was interrupted.`,
        `<b>Error reporting</b> from background jobs.`],
  gotchas:[`An ignored <code>false</code> from resume is an error you'll never see. Wrap your resumes in a helper that warns.`,
           `You can't close the running coroutine or one in <code>"normal"</code> status.`]
});

T({
  id:'co-task', title:'Coroutines vs the task library', short:'task.spawn / defer / wait / cancel', sig:'task.spawn(fn | thread, ...)  task.defer  task.delay  task.wait  task.cancel',
  ex:{code:`
print("1 main")

task.spawn(function()
    print("2 spawned runs now")
    task.wait()
    print("5 spawned after a frame")
end)

task.defer(function()
    print("4 deferred runs later this frame")
end)

print("3 main continues")`,
  steps:[
    [1, '', null, '1 main'],
    [3, '<code>task.spawn</code> runs the function <b>right now</b>, until it yields.'],
    [4, '', null, '2 spawned runs now'],
    [5, '<code>task.wait()</code> yields to Roblox\'s scheduler, which will resume it on a later frame.'],
    [9, 'Back in main. <code>task.defer</code> queues the function to run at the end of the current resumption cycle.'],
    [13, 'Main finishes first.', null, '3 main continues'],
    [10, 'Then the deferred function runs.', null, '4 deferred runs later this frame'],
    [6, 'Then, next frame, the waiting thread is resumed.', null, '5 spawned after a frame'],
  ]},
  body:`<p>Roblox runs its own scheduler on top of Luau coroutines. The <code>task</code> library is how you talk to it:</p>
<ul><li><code>task.spawn(fn)</code>: run now, until it yields.</li><li><code>task.defer(fn)</code>: run soon, after the current code finishes.</li><li><code>task.delay(t, fn)</code>: run after <i>t</i> seconds.</li><li><code>task.wait(t)</code>: yield this thread for <i>t</i> seconds.</li><li><code>task.cancel(thread)</code>: stop a scheduled thread.</li></ul>
<p>Use these when the <b>engine</b> should resume your code (time, events). Use raw <code>coroutine</code> functions when <b>your code</b> decides (generators, sequences, your own scheduler).</p>`,
  uses:[`<b>Fire-and-forget work</b> that must not block the caller.`,
        `<b>Countdowns and timers</b> with <code>task.wait</code> or <code>task.delay</code>.`],
  gotchas:[`Don't <code>coroutine.resume</code> a thread that's sleeping in <code>task.wait</code>. Roblox will also resume it, and the two will fight.`,
           `Prefer <code>task.wait</code> to the old global <code>wait</code>, and <code>task.spawn</code> to <code>spawn</code>.`,
           `Exact ordering between deferred threads and events depends on Roblox's signal behaviour. Don't build logic that relies on fine-grained ordering.`]
});
})();
